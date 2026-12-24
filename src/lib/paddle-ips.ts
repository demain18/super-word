/**
 * Paddle이 알림을 보내는 서버 주소. 목록은 바뀔 수 있어 코드에 적지 않고 Paddle에서 받아 온다.
 * https://api.paddle.com/ips (실서비스), https://sandbox-api.paddle.com/ips (샌드박스)
 */
const TTL = 60 * 60 * 1000;
let cache: { at: number; ips: Set<string> } | null = null;

async function load(): Promise<Set<string> | null> {
  if (cache && Date.now() - cache.at < TTL) return cache.ips;
  const base = process.env.NEXT_PUBLIC_PADDLE_ENV === 'production' ? 'https://api.paddle.com' : 'https://sandbox-api.paddle.com';
  try {
    const res = await fetch(`${base}/ips`, { cache: 'no-store', signal: AbortSignal.timeout(3000) });
    const list = res.ok ? ((await res.json()) as { data?: { ipv4_cidrs?: string[] } }).data?.ipv4_cidrs : null;
    if (list?.length) cache = { at: Date.now(), ips: new Set(list.map((c) => c.replace(/\/32$/, ''))) };
  } catch (e) {
    console.error('Paddle ip list error:', e);
  }
  // 새로 못 받으면 전에 받은 목록을 쓴다
  return cache?.ips ?? null;
}

/**
 * 알림을 보낸 곳이 Paddle인지. x-real-ip는 Railway가 실제 접속 주소로 채운다.
 * 목록을 한 번도 못 받았거나 주소를 모르면 통과시킨다. 그때도 서명 검사는 그대로 한다.
 */
export async function isPaddleSource(headers: Headers): Promise<boolean> {
  const ip = headers.get('x-real-ip')?.trim().replace(/^::ffff:/, '');
  if (!ip) return true;
  const ips = await load();
  return !ips || ips.has(ip);
}

export function resetPaddleIps() {
  cache = null;
}
