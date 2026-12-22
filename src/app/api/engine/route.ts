import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getTemplate } from '@/engine/templates';
import { BRAND_KEY, okImage } from '@/engine/company';
import type { Values } from '@/engine/types';
import type { StyleArg } from '@/engine/style';
import { isVersionLocked, saveReport, updateDraft } from '@/lib/reports';

/**
 * 엔진 문서 저장. Gemini를 쓰지 않는다.
 * 입력값은 ai_content jsonb에 { engine, templateId, values, style }로 넣어(스키마 변경 없음) 다시 열 때 복원한다.
 * 워드 파일은 여기서 만들지 않는다. 받을 때(/api/download) 그 순간의 입력값으로 만든다.
 *
 * POST  새 버전을 만든다(처음 내용 작성에 들어올 때, 받은 버전을 고친 뒤)
 * PATCH 아직 받지 않은 버전의 입력값만 덮어쓴다(자동 저장). 받은 버전은 409 LOCKED
 */

// 회사 로고와 직인(각 200KB 이하)이 값에 같이 오므로 넉넉히 둔다
const MAX_BODY = 700_000;

function cleanValues(raw: unknown): Values {
  if (!raw || typeof raw !== 'object') return {};
  const out: Values = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (k === BRAND_KEY) {
      // 로고, 직인은 형식이 맞는 그림만 받는다
      const row = Array.isArray(v) && v[0] && typeof v[0] === 'object' ? (v[0] as Record<string, unknown>) : {};
      const r: Record<string, string> = { company: String(row.company ?? '').slice(0, 60) };
      if (okImage(row.logo)) r.logo = row.logo;
      if (okImage(row.seal)) r.seal = row.seal;
      if (r.logo || r.seal) out[k] = [r];
      continue;
    }
    if (typeof v === 'string') out[k] = v.slice(0, 5000);
    else if (Array.isArray(v)) {
      out[k] = v.slice(0, 200).map((row) => {
        const r: Record<string, string> = {};
        if (row && typeof row === 'object') {
          // 추가 섹션과 문구 수정(__extra, __override)은 긴 글이라 한도를 넉넉히 둔다
          const cap = k.startsWith('__') ? 4000 : 1000;
          for (const [ck, cv] of Object.entries(row as Record<string, unknown>)) r[ck] = String(cv ?? '').slice(0, cap);
        }
        return r;
      });
    }
  }
  return out;
}

function cleanStyle(raw: unknown): StyleArg {
  if (raw === 'corporate' || raw === 'global-startup' || raw === 'government') return raw;
  if (raw && typeof raw === 'object') return raw as StyleArg;
  return null;
}

async function readBody(req: NextRequest): Promise<Record<string, unknown> | NextResponse> {
  const text = await req.text();
  if (text.length > MAX_BODY) return NextResponse.json({ error: 'TOO_LARGE' }, { status: 413 });
  try {
    const body = JSON.parse(text);
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const guestId = req.headers.get('x-guest-id');
    if (!guestId) return NextResponse.json({ error: 'MISSING_GUEST' }, { status: 400 });
    const body = await readBody(req);
    if (body instanceof NextResponse) return body;

    const tpl = getTemplate(String(body.templateId ?? ''));
    if (!tpl) return NextResponse.json({ error: 'UNKNOWN_TEMPLATE' }, { status: 400 });

    const values = cleanValues(body.values);
    const style = cleanStyle(body.style);
    const sid = typeof body.sessionId === 'string' && body.sessionId ? body.sessionId : randomUUID();
    const nextVersion = Math.max(0, Math.floor(Number(body.version) || 0)) + 1;
    const label = typeof body.label === 'string' && body.label ? body.label.slice(0, 40) : '내용 작성';

    // 이미 받은 버전은 덮어쓰지 않는다(받은 파일을 고쳐 다시 받는 것을 막는다)
    if (await isVersionLocked(guestId, sid, nextVersion)) return NextResponse.json({ error: 'LOCKED' }, { status: 409 });

    const row = await saveReport({
      guestId,
      sessionId: sid,
      version: nextVersion,
      reportType: tpl.id,
      style: typeof style === 'string' ? style : null,
      label,
      title: tpl.name,
      aiContent: { engine: 1, templateId: tpl.id, values, style },
      filename: `${tpl.name.replace(/[\\/:*?"<>|()]/g, '')}_v${nextVersion}.docx`,
    });

    return NextResponse.json({ sessionId: sid, reportId: row.id, version: nextVersion, label });
  } catch (error) {
    console.error('Engine API error:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const guestId = req.headers.get('x-guest-id');
    if (!guestId) return NextResponse.json({ error: 'MISSING_GUEST' }, { status: 400 });
    const body = await readBody(req);
    if (body instanceof NextResponse) return body;

    const tpl = getTemplate(String(body.templateId ?? ''));
    const sid = typeof body.sessionId === 'string' ? body.sessionId : '';
    const version = Math.floor(Number(body.version) || 0);
    if (!tpl || !sid || version < 1) return NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400 });

    const values = cleanValues(body.values);
    const style = cleanStyle(body.style);
    const id = await updateDraft(guestId, sid, version, {
      style: typeof style === 'string' ? style : null,
      aiContent: { engine: 1, templateId: tpl.id, values, style },
    });
    if (!id) return NextResponse.json({ error: 'LOCKED' }, { status: 409 });
    return NextResponse.json({ reportId: id, version });
  } catch (error) {
    console.error('Engine autosave error:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 });
  }
}
