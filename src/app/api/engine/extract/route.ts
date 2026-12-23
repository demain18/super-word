import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI, type GenerationConfig } from '@google/generative-ai';
import { generateTracked } from '@/lib/ai-usage';
import { getTemplate } from '@/engine/templates';
import type { FieldDef } from '@/engine/types';
import { todayKst } from '@/engine/format';

/**
 * 자유 문장 → 양식 칸 값. Gemini는 값 뽑기만 하고, 계산과 형식은 엔진이 한다.
 * 출력은 짧은 JSON이라 토큰이 적게 든다.
 */

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

function describeField(f: FieldDef): string {
  const base = `- ${f.id} (${f.label}, ${f.type}${f.options ? `: ${f.options.map((o) => o.value).join('|')}` : ''})`;
  if (f.type === 'items' && f.columns) {
    return `${base}: 배열. 각 원소 키 ${f.columns.map((c) => `${c.id}(${c.label}, ${c.type})`).join(', ')}`;
  }
  return base;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { templateId?: string; text?: string; values?: Record<string, unknown> };
    const tpl = getTemplate(body.templateId);
    const text = String(body.text ?? '').trim().slice(0, 4000);
    if (!tpl || !text) return NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400 });

    // 직인, 브랜드 색 같은 숨은 값(__)은 Google에 보내지 않는다(개인정보처리방침 5항)
    const plain = Object.fromEntries(Object.entries(body.values ?? {}).filter(([k]) => !k.startsWith('__')));
    const prompt = [
      `한국어 업무 문서 "${tpl.name}"의 입력 칸을 채운다. 오늘은 ${todayKst()}이다.`,
      '사용자 문장에 나온 정보만 뽑아 JSON 객체로 답한다. 문장에 없는 칸은 넣지 않는다. 추측하지 않는다.',
      '날짜는 YYYY-MM-DD, 금액과 수량은 숫자만, select는 주어진 값 중 하나로 적는다.',
      '"오늘, 내일, 다음 주 월요일" 같은 말은 오늘 날짜 기준으로 바꾼다. 연도 없는 날짜는 오늘 이후 가장 가까운 그 날짜로 본다.',
      '시각이 있으면 일시 칸에 "YYYY-MM-DD HH:MM"으로 적는다.',
      '사용자 문장에 없는 단어(층수, 직함, 금액 등)를 덧붙이지 않는다. 확정, 결정 같은 말은 결정 사항 칸에 적는다.',
      'items 배열은 사용자 문장에 나온 행 전체를 적는다(기존 행을 고치는 요청이면 고친 전체 배열).',
      '칸 목록:',
      ...tpl.fields.map(describeField),
      `현재 값: ${JSON.stringify(plain).slice(0, 3000)}`,
      `사용자 문장: ${text}`,
      '응답 형식: {"values": {...}, "message": "무엇을 채웠는지 한 문장"}',
    ].join('\n');

    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash',
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1,
        maxOutputTokens: 2048,
        // 칸 값 뽑기는 단순 작업이라 사고를 끈다(사고 토큰도 출력 단가로 청구됨). 끈 상태로 품질 확인함
        thinkingConfig: { thinkingBudget: 0 },
      } as GenerationConfig,
    });
    const result = await generateTracked(model, { route: 'extract', action: tpl.id, guestId: req.headers.get('x-guest-id') }, prompt);
    const raw = result.response.text();
    let parsed: { values?: Record<string, unknown>; message?: string } = {};
    try {
      parsed = JSON.parse(raw.replace(/```json\n?|```/g, '').trim());
    } catch {
      return NextResponse.json({ error: 'AI 응답을 읽지 못했어요. 다시 시도해 주세요' }, { status: 502 });
    }

    // 정의된 칸만 통과
    const allowed = new Map(tpl.fields.map((f) => [f.id, f]));
    const values: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(parsed.values ?? {})) {
      const f = allowed.get(k);
      if (!f) continue;
      if (f.type === 'items') {
        if (!Array.isArray(v)) continue;
        const cols = new Set((f.columns ?? []).map((c) => c.id));
        values[k] = v.slice(0, 100).map((row) => {
          const r: Record<string, string> = {};
          if (row && typeof row === 'object') for (const [ck, cv] of Object.entries(row)) if (cols.has(ck)) r[ck] = String(cv ?? '');
          return r;
        });
      } else if (v !== null && v !== undefined && typeof v !== 'object') {
        values[k] = String(v);
      }
    }

    return NextResponse.json({ values, message: parsed.message || `${Object.keys(values).length}개 칸을 채웠어요` });
  } catch (error) {
    console.error('Extract API error:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 });
  }
}
