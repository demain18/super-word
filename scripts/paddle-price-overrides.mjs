/**
 * Paddle 가격(pri_...)에 나라별 가격 덮어쓰기를 넣는다: 미국은 USD, 일본은 JPY.
 * 화면에 보이는 달러, 엔 가격(src/lib/passes-config.ts PRICES)과 실제 결제 금액을 맞추는 용도.
 *
 *   node --env-file=.env.local scripts/paddle-price-overrides.mjs           # 바꿀 내용만 출력
 *   node --env-file=.env.local scripts/paddle-price-overrides.mjs --apply   # 실제로 반영
 *
 * 필요한 env: PADDLE_API_KEY, NEXT_PUBLIC_PADDLE_ENV, NEXT_PUBLIC_PADDLE_PRICE_P1/P5/P20
 * 금액은 최소 단위 문자열(USD 센트, JPY 엔).
 */
const PRICES = {
  P1: { USD: '199', JPY: '300' },
  P5: { USD: '799', JPY: '1200' },
  P20: { USD: '2199', JPY: '3300' },
};
const COUNTRIES = { USD: ['US'], JPY: ['JP'] };

const apply = process.argv.includes('--apply');
const key = process.env.PADDLE_API_KEY;
const base = process.env.NEXT_PUBLIC_PADDLE_ENV === 'production' ? 'https://api.paddle.com' : 'https://sandbox-api.paddle.com';
if (!key) {
  console.error('PADDLE_API_KEY가 없습니다. --env-file=.env.local 로 실행하세요');
  process.exit(1);
}

for (const code of Object.keys(PRICES)) {
  const id = process.env[`NEXT_PUBLIC_PADDLE_PRICE_${code}`];
  if (!id) {
    console.warn(`${code}: 가격 ID env가 없어 건너뜀`);
    continue;
  }
  const overrides = Object.entries(PRICES[code]).map(([currency, amount]) => ({
    country_codes: COUNTRIES[currency],
    unit_price: { amount, currency_code: currency },
  }));
  console.log(`${code} ${id}:`, overrides.map((o) => `${o.country_codes.join(',')} ${o.unit_price.currency_code} ${o.unit_price.amount}`).join(' / '));
  if (!apply) continue;
  const res = await fetch(`${base}/prices/${id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ unit_price_overrides: overrides }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`  실패 ${res.status}: ${body?.error?.detail ?? body?.error?.code ?? ''}`);
    process.exitCode = 1;
  } else {
    console.log('  반영됨');
  }
}
if (!apply) console.log('\n--apply 를 붙이면 실제로 반영합니다');
