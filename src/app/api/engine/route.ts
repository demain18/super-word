import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getTemplate } from '@/engine/templates';
import { buildDoc } from '@/engine/build';
import { renderHtml } from '@/engine/render-html';
import { renderDocxBuffer } from '@/engine/render-docx';
import type { Values } from '@/engine/types';
import type { StyleArg } from '@/engine/style';
import { saveReport } from '@/lib/reports';

/**
 * 엔진 문서를 한 버전으로 저장한다. Gemini를 쓰지 않는다.
 * 입력값은 ai_content jsonb에 { engine, templateId, values, style }로 넣어(스키마 변경 없음) 다시 열 때 복원한다.
 */

const MAX_BODY = 200_000;

function cleanValues(raw: unknown): Values {
  if (!raw || typeof raw !== 'object') return {};
  const out: Values = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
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

export async function POST(req: NextRequest) {
  try {
    const guestId = req.headers.get('x-guest-id');
    if (!guestId) return NextResponse.json({ error: 'MISSING_GUEST' }, { status: 400 });

    const text = await req.text();
    if (text.length > MAX_BODY) return NextResponse.json({ error: 'TOO_LARGE' }, { status: 413 });
    const body = JSON.parse(text) as Record<string, unknown>;

    const tpl = getTemplate(String(body.templateId ?? ''));
    if (!tpl) return NextResponse.json({ error: 'UNKNOWN_TEMPLATE' }, { status: 400 });

    const values = cleanValues(body.values);
    const style = cleanStyle(body.style);
    const sid = typeof body.sessionId === 'string' && body.sessionId ? body.sessionId : randomUUID();
    const nextVersion = (Number(body.version) || 0) + 1;
    const label = typeof body.label === 'string' && body.label ? body.label.slice(0, 40) : '내용 작성';

    const doc = buildDoc(tpl, values);
    const buffer = await renderDocxBuffer(doc, { style });
    const previewHtml = renderHtml(doc, { style });
    const aiContent = { engine: 1, templateId: tpl.id, values, style };

    const row = await saveReport({
      guestId,
      sessionId: sid,
      version: nextVersion,
      reportType: tpl.id,
      style: typeof style === 'string' ? style : null,
      label,
      title: tpl.name,
      previewHtml,
      aiContent,
      buffer,
      filename: `${tpl.name.replace(/[\\/:*?"<>|()]/g, '')}_v${nextVersion}.docx`,
    });

    return NextResponse.json({ sessionId: sid, reportId: row.id, version: nextVersion, label });
  } catch (error) {
    console.error('Engine API error:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 });
  }
}
