import { BONUS_PER_CREDIT, FREE_PER_DAY, checkChatQuota } from '@/lib/chat-quota';
import { getCurrentUser } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI, type GenerationConfig } from '@google/generative-ai';
import { generateTracked } from '@/lib/ai-usage';
import { getTemplate } from '@/engine/templates';
import { buildDoc } from '@/engine/build';
import { validateDoc } from '@/engine/validate';
import { todayKst } from '@/engine/format';
import { EXTRA_KEY, OVERRIDE_KEY, editable, extrasOf, outlineOf, overridesOf } from '@/engine/custom';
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
  const base = `- ${f.id} (${f.label}, ${f.type}${opts}${f.required ? ', 필수' : ''})`;
  if (f.type === 'items' && f.columns) return `${base}: 배열. 각 원소 키 ${f.columns.map((c) => `${c.id}(${c.label}, ${c.type})`).join(', ')}`;
  return base;
}

const plainValues = (v: Values) => Object.fromEntries(Object.entries(v).filter(([k]) => !k.startsWith('__')));

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { templateId?: string; values?: Values; messages?: Msg[]; lang?: string };
    const replyLang = body.lang === 'en' ? '영어' : body.lang === 'ja' ? '일본어' : '한국어';

    const user = await getCurrentUser().catch(() => null);
    const quota = await checkChatQuota(req.headers, user?.id ?? null);
    if (!quota.ok) {
      const L = body.lang === 'en' ? 'en' : body.lang === 'ja' ? 'ja' : 'ko';
      const msg = {
        hourly: { ko: '잠깐 너무 많이 보냈어요. 조금 뒤에 다시 보내 주세요', en: 'Too many messages in a short time. Please try again shortly', ja: '短時間に送信が多すぎます。少し時間をおいてお試しください' },
        free: { ko: `오늘 무료 대화 ${FREE_PER_DAY}회를 다 썼어요. 로그인하고 이용권을 사면 장당 ${BONUS_PER_CREDIT}회가 더 열려요`, en: `You have used today's ${FREE_PER_DAY} free messages. Buying credits unlocks ${BONUS_PER_CREDIT} more per credit`, ja: `本日の無料${FREE_PER_DAY}回を使い切りました。利用券を購入すると1枚につき${BONUS_PER_CREDIT}回追加されます` },
        bonus: { ko: `대화 횟수를 다 썼어요. 이용권을 더 사면 장당 ${BONUS_PER_CREDIT}회가 열리고, 내일 무료 ${FREE_PER_DAY}회가 다시 생겨요`, en: `You are out of messages. More credits unlock ${BONUS_PER_CREDIT} each, and ${FREE_PER_DAY} free ones return tomorrow`, ja: `対話回数を使い切りました。利用券1枚ごとに${BONUS_PER_CREDIT}回追加され、明日また無料${FREE_PER_DAY}回が使えます` },
      }[quota.reason][L];
      return NextResponse.json({ error: msg, code: 'CHAT_LIMIT' }, { status: 429, headers: quota.retryAfter ? { 'Retry-After': String(quota.retryAfter) } : undefined });
    }
    const tpl = getTemplate(body.templateId);
    const history = (Array.isArray(body.messages) ? body.messages : [])
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && String(m.text ?? '').trim())
      .slice(-8)
      // 지난 답은 짧게, 사용자 말은 붙여 넣은 메모까지 살린다
      .map((m) => ({
        role: m.role,
        text: String(m.text).slice(0, m.role === 'user' ? 2000 : 400) + (m.role === 'assistant' && m.undone ? ' (사용자가 이 변경을 되돌림)' : ''),
      }));
    const last = history[history.length - 1];
    if (!tpl || !last || last.role !== 'user') return NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400 });

    const values: Values = body.values && typeof body.values === 'object' ? body.values : {};
    const doc = buildDoc(tpl, values);
    const missing = validateDoc(tpl, values)
      .filter((i) => i.level === 'error' && i.field)
      .map((i) => tpl.fields.find((f) => f.id === i.field)?.label)
      .filter(Boolean);
    const extras = extrasOf(values);

    const prompt = [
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
      '- 사용자가 말한 사실(이름, 회사, 금액, 날짜, 수량)만 칸에 넣는다. 사실 정보를 지어내지 않는다. 모르면 물어본다.',
      '- 긴 글 칸(목적, 성과, 의견, 배경 등)은 사용자가 써 달라거나 다듬어 달라고 하면 문서에 맞는 격식체로 초안을 쓴다. 이때도 없는 수치는 만들지 않는다.',
      '- "오늘, 내일, 다음 주 월요일"은 오늘 기준 날짜로 바꾼다.',
      '- 필수 칸이 비어 있으면 reply 끝에 한두 개만 자연스럽게 물어본다. 한꺼번에 여러 개를 묻지 않는다.',
      '- reply는 한두 문장. 무엇을 바꿨는지 짧게 말한다. 한국어라면 모든 문장을 "~요"로 끝내지 말고 섞는다. 가운뎃점(·)은 쓰지 않는다.',
      '- 바꿀 게 없는 질문에는 set을 비우고 reply로만 답한다.',
      '',
      '입력 칸:',
      ...tpl.fields.map(describeField),
      '',
      `현재 칸 값: ${JSON.stringify(plainValues(values)).slice(0, 5000)}`,
      `비어 있는 필수 칸: ${missing.length ? missing.join(', ') : '없음'}`,
      `현재 추가 섹션: ${extras.length ? JSON.stringify(extras) : '없음'}`,
      '',
      '현재 문서 개요([블록id] 종류 글). 이게 지금 실제 상태다. 대화 기록과 다르면 이걸 믿고, 이미 했다고 넘기지 말고 다시 반영한다:',
      outlineOf(doc.blocks),
      '',
      '대화:',
      ...history.map((m) => `${m.role === 'user' ? '사용자' : '너'}: ${m.text}`),
      '',
      '응답 형식(JSON만): {"reply": "...", "set": {}, "clear": [], "extras": null, "overrides": null}',
    ].join('\n');

    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash',
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.3,
        maxOutputTokens: 4096,
        // 초안 작성이 섞여서 짧게만 생각하게 둔다
        thinkingConfig: { thinkingBudget: 512 },
      } as GenerationConfig,
    });
    const result = await generateTracked(model, { route: 'chat', action: quota.bonus ? `bonus:${tpl.id}` : tpl.id, guestId: req.headers.get('x-guest-id'), userId: user?.id ?? null }, prompt);
    let parsed: { reply?: string; set?: Record<string, unknown>; clear?: unknown; extras?: unknown; overrides?: unknown } = {};
    try {
      parsed = JSON.parse(result.response.text().replace(/```json\n?|```/g, '').trim());
    } catch {
      return NextResponse.json({ error: 'AI 응답을 읽지 못했어요. 다시 보내 주세요' }, { status: 502 });
    }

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
