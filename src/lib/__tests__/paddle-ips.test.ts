import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isPaddleSource, resetPaddleIps } from '../paddle-ips';

const from = (ip?: string) => new Headers(ip ? { 'x-real-ip': ip } : {});
const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe('Paddle 알림 발신 주소', () => {
  beforeEach(resetPaddleIps);
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it('목록에 있는 주소만 받는다', async () => {
    const f = reply({ data: { ipv4_cidrs: ['34.1.1.1/32', '34.1.1.2/32'] } });
    vi.stubGlobal('fetch', f);
    expect(await isPaddleSource(from('34.1.1.1'))).toBe(true);
    expect(await isPaddleSource(from('::ffff:34.1.1.2'))).toBe(true);
    expect(await isPaddleSource(from('9.9.9.9'))).toBe(false);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('환경에 맞는 주소에서 목록을 받는다', async () => {
    const f = reply({ data: { ipv4_cidrs: ['34.1.1.1/32'] } });
    vi.stubGlobal('fetch', f);
    vi.stubEnv('NEXT_PUBLIC_PADDLE_ENV', 'production');
    await isPaddleSource(from('34.1.1.1'));
    expect(f).toHaveBeenLastCalledWith('https://api.paddle.com/ips', expect.anything());
    resetPaddleIps();
    vi.stubEnv('NEXT_PUBLIC_PADDLE_ENV', 'sandbox');
    await isPaddleSource(from('34.1.1.1'));
    expect(f).toHaveBeenLastCalledWith('https://sandbox-api.paddle.com/ips', expect.anything());
  });
  it('목록을 못 받으면 서명 검사에 맡기고, 전에 받은 목록이 있으면 그것을 쓴다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', reply({}, 500));
    expect(await isPaddleSource(from('9.9.9.9'))).toBe(true);
    vi.useFakeTimers();
    vi.stubGlobal('fetch', reply({ data: { ipv4_cidrs: ['34.1.1.1/32'] } }));
    expect(await isPaddleSource(from('9.9.9.9'))).toBe(false);
    vi.advanceTimersByTime(2 * 60 * 60 * 1000);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('down'))));
    expect(await isPaddleSource(from('9.9.9.9'))).toBe(false);
  });
});
