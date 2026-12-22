/**
 * 메모리 기반 고정 창 횟수 제한. 서버 한 대(Railway 단일 인스턴스) 기준이며,
 * 재시작하면 초기화된다. 비용이 드는 AI 호출을 남용으로부터 막는 용도.
 */
type Buckets = Map<string, { count: number; reset: number }>;
// API 라우트마다 모듈이 따로 올라갈 수 있어 전역에 하나만 둔다(횟수를 라우트끼리 나눠 쓰려면 필요)
const store = globalThis as typeof globalThis & { __rateBuckets?: Buckets };
const buckets: Buckets = (store.__rateBuckets ??= new Map());

export function hit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  if (buckets.size > 20_000) for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
  const b = buckets.get(key);
  if (!b || b.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }
  if (b.count >= limit) return { ok: false, retryAfter: Math.ceil((b.reset - now) / 1000) };
  b.count++;
  return { ok: true, retryAfter: 0 };
}

/** 한도 안인지 보기만 한다(세지 않음) */
export function peek(key: string, limit: number): boolean {
  const b = buckets.get(key);
  return !b || b.reset <= Date.now() || b.count < limit;
}

/** 지금 창에서 센 횟수(창이 끝났으면 0) */
export function countOf(key: string): number {
  const b = buckets.get(key);
  return !b || b.reset <= Date.now() ? 0 : b.count;
}

/** 요청자 식별: IP와 게스트 id를 둘 다 본다(게스트 id는 바꿔 보내기 쉬우니 IP도 따로 센다) */
export function clientKeys(headers: Headers): string[] {
  const ip = (headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || headers.get('x-real-ip') || 'local';
  const guest = headers.get('x-guest-id');
  return guest ? [`ip:${ip}`, `g:${guest}`] : [`ip:${ip}`];
}
