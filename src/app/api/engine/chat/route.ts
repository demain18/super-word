import { checkChatQuota, quotaMessage } from '@/lib/chat-quota';
import { CHAT_PERSONA } from '@/lib/persona';
import { getCurrentUser } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI, type GenerationConfig } from '@google/generative-ai';
import { generateTracked } from '@/lib/ai-usage';
import { getTemplate } from '@/engine/templates';
import { buildDoc } from '@/engine/build';
import { validateDoc } from '@/engine/validate';
import { todayKst } from '@/engine/format';
import { EXTRA_KEY, OVERRIDE_KEY, editable, extrasOf, outlineOf, overridesOf } from '@/engine/custom';
import { cleanSelection, limitTo, locate, replaceAt } from '@/engine/selection';
import type { FieldDef, ItemRow, Values } from '@/engine/types';
import { usState } from '@/engine/regions';

/**
 * 대화식 작성. 대화와 현재 문서를 보고 바꿀 것만 돌려준다.
 * 칸 값은 폼에 그대로 반영되고, 양식에 없는 내용은 추가 섹션(__extra), 고정 문구 수정은 __override로 저장한다.
 * 계산과 형식은 엔진이 하므로 AI는 값과 글만 다룬다.
 */

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

type Msg = { role: 'user' | 'assistant'; text: string; undone?: boolean };

function describeField(f: FieldDef): string {
  const opts = f.options ? `: ${f.options.map((o) => `${o.value}(${o.label})`).join('|')}` : '';
  const base = `- ${f.id} (${f.label}, ${f.type}${opts}${f.required ? ', 주요' : ''})`;
  if (f.type === 'items' && f.columns) return `${base}: 배열. 각 원소 키 ${f.columns.map((c) => `${c.id}(${c.label}, ${c.type})`).join(', ')}`;
  return base;
}

const plainValues = (v: Values) => Object.fromEntries(Object.entries(v).filter(([k]) => !k.startsWith('__')));

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { templateId?: string; values?: Values; messages?: Msg[]; lang?: string; selection?: unknown };
    const replyLang = body.lang === 'en' ? '영어' : body.lang === 'ja' ? '일본어' : '한국어';

    const user = await getCurrentUser().catch(() => null);
    const quota = await checkChatQuota(req.headers, user?.id ?? null);
    if (!quota.ok) {
      return NextResponse.json({ error: quotaMessage(quota.reason, body.lang), code: 'CHAT_LIMIT' }, { status: 429, headers: quota.retryAfter ? { 'Retry-After': String(quota.retryAfter) } : undefined });
    }
    const tpl = getTemplate(body.templateId);
    const history = (Array.isArray(body.messages) ? body.messages : [])
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && String(m.text ?? '').trim())
      .slice(-8)
      // 지난 답은 짧게, 사용자 말은 붙여 넣은 메모까지 살린다
      .map((m) => ({
        role: m.role,
        text: String(m.text).slice(0, m.role === 'user' ? 2000 : 1000) + (m.role === 'assistant' && m.undone ? ' (사용자가 이 변경을 되돌림)' : ''),
      }));
    const last = history[history.length - 1];
    if (!tpl || !last || last.role !== 'user') return NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400 });

    const values: Values = body.values && typeof body.values === 'object' ? body.values : {};
    const doc = buildDoc(tpl, values);
    const missing = validateDoc(tpl, values)
      .filter((i) => (i.level === 'error' || i.level === 'empty') && i.field)
      .map((i) => tpl.fields.find((f) => f.id === i.field)?.label)
      .filter(Boolean);
    const extras = extrasOf(values);
    // 문서에서 고른 부분만 고치기: 한 곳으로 정해지면(spot) 그 글자만 갈아 끼운다
    const sel = cleanSelection(body.selection, tpl, doc);
    const spot = sel ? locate(sel, tpl, doc, values) : null;
    const emptyAreas = tpl.fields.filter((f) => f.type === 'textarea' && !String(values[f.id] ?? '').trim());

    const prompt = [
      CHAT_PERSONA[tpl.locale === 'en' ? 'en' : tpl.locale === 'ja' ? 'ja' : 'ko'],
      '',
      tpl.locale === 'en'
        ? `너는 미국에서 쓰는 영문 업무 문서 "${tpl.name}"를 사용자와 대화하며 함께 작성한다. 오늘은 ${todayKst()}이다. 칸 값과 문서 글은 자연스러운 미국 비즈니스 영어로 쓰고, 날짜와 숫자 형식 규칙은 아래와 같다.${usState(String(values.__region ?? '')) ? ` 문서 기준 주는 ${usState(String(values.__region))!.name}이다.` : ''}`
        : tpl.locale === 'ja'
          ? `너는 일본에서 쓰는 일본어 업무 문서 "${tpl.name}"를 사용자와 대화하며 함께 작성한다. 오늘은 ${todayKst()}이다. 칸 값과 문서 글은 자연스러운 일본 비즈니스 일본어(です・ます체가 아닌 문서체 포함, 양식 관행에 맞게)로 쓴다.`
          : `너는 한국어 업무 문서 "${tpl.name}"를 사용자와 대화하며 함께 작성한다. 오늘은 ${todayKst()}이다.`,
      `reply는 ${replyLang}로 쓴다. 사용자가 다른 언어로 말해도 reply 언어는 바꾸지 않는다.`,
      '문서는 입력 칸 값으로 만들어지고, 화면 왼쪽 폼과 오른쪽 미리보기에 바로 반영된다. 금액 합계, 날짜 표기, 조항 번호는 엔진이 계산하니 너는 값과 글만 정한다.',
      '',
      '할 수 있는 일:',
      '1. set: 입력 칸 값을 정한다. 날짜는 YYYY-MM-DD, 금액과 수량은 숫자만, select는 주어진 값 중 하나. items는 고친 뒤의 배열 전체.',
      '2. clear: 비울 칸 id 목록.',
      '3. extras: 양식에 없는 내용(추가 조항, 별도 섹션)을 넣을 때만. 기존 추가 섹션을 포함한 전체 목록 [{"heading","body","after"}]. after는 그 뒤에 넣을 블록 id(없으면 서명 앞). 바꿀 게 없으면 null.',
      '4. overrides: 양식의 고정 문구를 사용자가 바꿔 달라고 할 때만 {"블록id": "새 글"}. 목록 블록은 줄바꿈으로 항목을 나눈다. 결재란(approval) 블록은 칸 이름을 쉼표로 나눠 전체를 다시 적는다(예: \"담당자, 팀장\"). 결재란 칸 이름을 바꾸거나 칸을 더하고 빼는 요청은 이걸로 처리한다. \"A -> B\", \"A를 B로\"는 A를 B로 바꾸라는 뜻이다. 순서를 바꾸라는 말이 없으면 나머지 칸 이름과 순서는 그대로 둔다(예: \"보고자, 팀장\"에서 \"팀장 -> 담당자\"면 \"보고자, 담당자\"). 원래 문구로 되돌리려면 값에 null. 칸 값으로 바꿀 수 있는 내용은 칸으로 바꾼다. 표와 정보표는 칸 값으로만 고친다.',
      '',
      '원칙:',
      '- 사용자가 말한 사실(이름, 회사, 금액, 날짜, 수량)만 칸에 넣는다. 사실 정보를 지어내지 않는다. 모르는 사실은 비워 둔다.',
      '- 되묻기 전에 먼저 반영한다. 긴 글 칸(목적, 개요, 문제, 해결 방법, 성과, 의견, 배경 등)은 지금까지 나온 내용만으로 실무에 바로 쓸 수준의 초안을 바로 쓴다. 요청과 관련된 칸이 여럿이면 함께 채운다. 정보가 적어도 "내용을 말씀해 주세요"로 미루지 않는다.',
      '- 사용자가 약하다, 고쳐 달라, 더 좋게 해 달라고 하면 단어만 바꾸지 말고 논리와 구성까지 눈에 띄게 개선한다.',
      '- 초안에도 사용자가 말하지 않은 수치, 비율, 실적, 고객 사례, 인용은 넣지 않는다. 효과는 수치 없이 구체적인 말로 쓴다.',
      '- 계약 조건, 권리와 의무처럼 법적 효과가 있는 내용은 사용자가 요청한 것만 바꾼다. 임의로 더하고 싶은 조항은 reply에서 제안만 한다.',
      '- "오늘, 내일, 다음 주 월요일"은 오늘 기준 날짜로 바꾼다.',
      '- 모든 칸은 비워 둔 채로도 받을 수 있고, 빈 칸은 손으로 쓸 빈칸으로 나온다. 빈 주요 칸을 답마다 묻지 않는다. 사용자가 물어봐 달라고 하거나, 다 됐는지 묻거나, 그 값 없이는 요청을 처리할 수 없을 때만 한두 개 묻는다.',
      '- reply는 함께 일하는 전문가처럼 쓴다. 무엇을 어떻게 바꿨고 왜 그렇게 했는지 설명하고, 도움이 될 때만 다음에 손볼 점을 하나 제안한다. 보통 2~4문장이고, 단순한 값 입력이면 더 짧게, 설명이 필요하면 더 길게 쓴다. 문서 글을 reply에 그대로 옮기지 않는다. 실제로 set, extras, overrides에 넣은 것만 바꿨다고 말한다. 한국어라면 모든 문장을 "~요"로 끝내지 말고 섞는다. 가운뎃점(·)은 쓰지 않는다.',
      '- 바꿀 게 없는 질문에는 set을 비우고 reply로만 답한다.',
      '',
      '입력 칸:',
      ...tpl.fields.map(describeField),
      '',
      `현재 칸 값: ${JSON.stringify(plainValues(values)).slice(0, 5000)}`,
      `비어 있거나 고칠 주요 칸: ${missing.length ? missing.join(', ') : '없음'}`,
      `비어 있는 긴 글 칸: ${emptyAreas.length ? emptyAreas.map((f) => `${f.id}(${f.label})`).join(', ') : '없음'}`,
      `현재 추가 섹션: ${extras.length ? JSON.stringify(extras) : '없음'}`,
      '',
      '현재 문서 개요([블록id] 종류 글). 이게 지금 실제 상태다. 대화 기록과 다르면 이걸 믿고, 이미 했다고 넘기지 말고 다시 반영한다:',
      outlineOf(doc.blocks),
      '',
      '대화:',
      ...history.map((m) => `${m.role === 'user' ? '사용자' : '너'}: ${m.text}`),
      '',
      '보내기 전에 확인:',
      '- 마지막 말이 물어봐 달라는 요청이면 set을 비우고 현재 칸 값에 아직 없는 칸 중 가장 중요한 것 한두 개만 묻는다. 이미 값이 있는 칸은 묻지 않는다. 초안을 채우지 않는다.',
      '- 마지막 말이 작성이나 초안(draft, write, 作成 등) 부탁이면 관련된 긴 글 칸(textarea)을 초안으로 채운다. 문서 전체 초안이면 위 "비어 있는 긴 글 칸"에 적힌 id를 전부 set에 넣는다. 이 글은 문서 주제로 쓰는 초안이라 근거가 따로 없어도 된다. 이름, 날짜, 금액을 몰라도 미루지 않는다.',
      '- 마지막 말이 특정 값만 바꾸라는 요청이면 그것만 바꾸고 짧게 답한다. 다른 빈 칸을 채우거나 달라고 하지 않는다.',
      '- 슈퍼워드(Superword)와 네 역할은 문서에 쓰지 않는다. 작성자, 회사, 담당자를 모르면 그 칸은 set에서 뺀다.',
      '- reply에는 이번 set에 실제로 넣은 칸만 채웠다고 쓴다.',
      '- set에 넣은 이름, 금액, 날짜, 수량, 목표 수치, 경력이 대화나 현재 칸 값에 없으면 뺀다. 숫자와 날짜 칸, 사람 정보, 배열 항목은 근거가 있을 때만 채운다.',
      '',
      ...(sel
        ? [
            '사용자가 문서에서 한 부분을 골랐다. 마지막 말의 "이거, 여기, 이 부분"은 고른 글을 뜻한다. 고른 부분만 고치고 다른 곳은 건드리지 않는다. 위 규칙 중 관련된 칸을 함께 채우라는 규칙은 적용하지 않는다.',
            `고른 글: ${JSON.stringify(sel.text)}`,
            ...(spot
              ? [
                  '고칠 내용은 replace에 고른 글을 대신할 새 글만 적는다. 앞뒤 문장은 적지 않는다. set, clear, extras, overrides는 쓰지 않는다. 지워 달라면 replace를 ""로, null이면 문서를 그대로 둔다. 덧붙여 달라면 고른 글에 새 내용을 이어 적는다. 앞뒤 글과 말투가 이어지게 쓴다.',
                  '먼저 마지막 말이 질문인지(뜻, 이유, 괜찮은지, "~야?", "~해?") 고쳐 달라는 말인지 가린다. 질문이면 replace는 반드시 null이고 reply에서 답만 한다. 묻기만 했는데 글을 바꾸면 잘못된 답이다.',
                ]
              : [
                  `바꿀 수 있는 칸: ${sel.fields.join(', ') || '없음'} / 바꿀 수 있는 블록: ${sel.blocks.join(', ') || '없음'}. 이 밖의 변경은 버려진다. 배열 칸은 고른 글이 있는 원소만 고치고 나머지는 그대로 돌려준다. 계산된 값이나 고정된 표 글자라 바꿀 수 없으면 reply에서 이유와 바꿀 방법을 알려 준다.`,
                ]),
            '',
          ]
        : []),
      `응답 형식(JSON만): {"reply": "...", ${spot ? '"replace": null' : '"set": {}, "clear": [], "extras": null, "overrides": null'}}`,
    ].join('\n');

    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash',
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.4,
        maxOutputTokens: 6144,
        // AI 양식 채팅(api/generate)과 같은 설정
        thinkingConfig: { thinkingBudget: 1024 },
      } as GenerationConfig,
    });
    const result = await generateTracked(model, { route: 'chat', action: quota.bonus ? `bonus:${tpl.id}` : tpl.id, guestId: req.headers.get('x-guest-id'), userId: user?.id ?? null }, prompt);
    let parsed: { reply?: string; set?: Record<string, unknown>; clear?: unknown; extras?: unknown; overrides?: unknown; replace?: unknown } = {};
    try {
      parsed = JSON.parse(result.response.text().replace(/```json\n?|```/g, '').trim());
    } catch {
      return NextResponse.json({ error: 'AI 응답을 읽지 못했어요. 다시 보내 주세요' }, { status: 502 });
    }

    if (sel && spot) {
      const patch = typeof parsed.replace === 'string' ? replaceAt(spot, parsed.replace.slice(0, 4000), doc, values) : {};
      const hit = Object.keys(patch).some((k) => JSON.stringify(patch[k]) !== JSON.stringify(values[k]));
      const label = spot.kind === 'field' || spot.kind === 'cell' ? tpl.fields.find((f) => f.id === spot.id)?.label : null;
      const changed = hit ? [label ?? '문구 수정 1곳'] : [];
      return NextResponse.json({
        reply: String(parsed.reply ?? '').trim() || (hit ? '고른 부분을 바꿨습니다.' : '바꾼 내용은 없어요.'),
        values: hit ? patch : {},
        changed,
      });
    }
    if (sel) parsed = limitTo(sel, parsed, values);

    /* ── 정리: 정의된 칸과 문서에 있는 블록만 통과 ── */
    const byId = new Map(tpl.fields.map((f) => [f.id, f]));
    const patch: Values = {};
    const changed: string[] = [];

    for (const [k, v] of Object.entries(parsed.set ?? {})) {
      const f = byId.get(k);
      if (!f) continue;
      if (f.type === 'items') {
        if (!Array.isArray(v)) continue;
        const cols = new Set((f.columns ?? []).map((c) => c.id));
        patch[k] = v.slice(0, 100).map((row) => {
          const r: ItemRow = {};
          if (row && typeof row === 'object') for (const [ck, cv] of Object.entries(row)) if (cols.has(ck)) r[ck] = String(cv ?? '');
          return r;
        });
      } else if (v !== null && v !== undefined && typeof v !== 'object') {
        if (f.type === 'select' && f.options && !f.options.some((o) => o.value === String(v))) continue;
        patch[k] = String(v);
      } else continue;
      changed.push(f.label);
    }
    if (Array.isArray(parsed.clear)) {
      for (const k of parsed.clear) {
        const f = byId.get(String(k));
        if (!f || k in patch) continue;
        patch[f.id] = f.type === 'items' ? [] : '';
        changed.push(`${f.label} 비움`);
      }
    }

    const blockIds = new Set(doc.blocks.map((b) => b.id));
    if (Array.isArray(parsed.extras)) {
      const list: ItemRow[] = parsed.extras.slice(0, 20).flatMap((x): ItemRow[] => {
        if (!x || typeof x !== 'object') return [];
        const o = x as Record<string, unknown>;
        const heading = String(o.heading ?? '').trim().slice(0, 200);
        const text = String(o.body ?? '').trim().slice(0, 4000);
        const after = String(o.after ?? '').trim();
        if (!heading && !text) return [];
        return [{ heading, body: text, ...(after && blockIds.has(after) && !after.startsWith('x-') ? { after } : {}) }];
      });
      if (JSON.stringify(list) !== JSON.stringify(values[EXTRA_KEY] ?? [])) {
        patch[EXTRA_KEY] = list;
        changed.push(list.length >= extras.length ? '추가 섹션' : '추가 섹션 정리');
      }
    }

    if (parsed.overrides && typeof parsed.overrides === 'object' && !Array.isArray(parsed.overrides)) {
      const editableIds = new Set(doc.blocks.filter((b) => editable(b) && !b.id.startsWith('x-')).map((b) => b.id));
      const ov = overridesOf(values);
      let touched = 0;
      for (const [id, text] of Object.entries(parsed.overrides as Record<string, unknown>)) {
        if (!editableIds.has(id)) continue;
        if (text === null || text === undefined || String(text).trim() === '') ov.delete(id);
        else ov.set(id, String(text).slice(0, 4000));
        touched++;
      }
      if (touched) {
        patch[OVERRIDE_KEY] = [...ov].map(([id, text]) => ({ id, text }));
        changed.push(`문구 수정 ${touched}곳`);
      }
    }

    return NextResponse.json({
      reply: String(parsed.reply ?? '').trim() || (changed.length ? `${changed.join(', ')}을(를) 바꿨습니다.` : '바꾼 내용은 없어요.'),
      values: patch,
      changed,
    });
  } catch (error) {
    console.error('Chat API error:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 });
  }
}
