import { NextRequest, NextResponse } from 'next/server';
import { getPool } from '@/lib/db';
import { clientKeys, hit } from '@/lib/rate-limit';

/** 추가됐으면 하는 양식 의견. 누가 보냈는지는 남기지 않는다 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { text?: unknown; country?: unknown; lang?: unknown } | null;
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 500) : '';
  if (!text) return NextResponse.json({ error: 'EMPTY' }, { status: 400 });
  for (const k of clientKeys(req.headers)) {
    const h = hit(`treq:${k}`, 10, 3_600_000);
    if (!h.ok) return NextResponse.json({ error: 'TOO_MANY' }, { status: 429, headers: { 'Retry-After': String(h.retryAfter) } });
  }
  const one = (v: unknown, allowed: string[]) => (typeof v === 'string' && allowed.includes(v) ? v : null);
  try {
    await getPool().query('INSERT INTO template_requests (body, country, lang) VALUES ($1, $2, $3)', [
      text,
      one(body?.country, ['KR', 'US', 'JP']),
      one(body?.lang, ['ko', 'en', 'ja']),
    ]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[template-requests] 저장 실패', e);
    return NextResponse.json({ error: 'SAVE_FAILED' }, { status: 503 });
  }
}
