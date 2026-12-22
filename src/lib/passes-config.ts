export type PackageCode = 'P1' | 'P5' | 'P20';

export interface PackageDef {
  code: PackageCode;
  credits: number;
  amount: number;
  label: string;
  orderName: string;
}

// 1장 2,500원 → 5장 장당 1,980원 → 20장 장당 1,395원(약 $0.99)
export const PACKAGES: Record<PackageCode, PackageDef> = {
  P1: { code: 'P1', credits: 1, amount: 2500, label: '다운로드 이용권 1장', orderName: 'SuperWord 다운로드 이용권 1장' },
  P5: { code: 'P5', credits: 5, amount: 9900, label: '다운로드 이용권 5장', orderName: 'SuperWord 다운로드 이용권 5장' },
  P20: { code: 'P20', credits: 20, amount: 27900, label: '다운로드 이용권 20장', orderName: 'SuperWord 다운로드 이용권 20장' },
};

export const PACKAGE_LIST: PackageDef[] = [PACKAGES.P1, PACKAGES.P5, PACKAGES.P20];

/**
 * 통화별 판매가. 화면 언어에 따라 원(ko), 달러(en), 엔(ja)으로 보여 준다.
 * Paddle에서도 같은 금액으로 결제되려면 각 가격(pri_...)에 나라별 가격 덮어쓰기를 넣어야 한다
 * (scripts/paddle-price-overrides.mjs). 금액은 주 단위(달러, 엔, 원)다.
 */
export type Currency = 'KRW' | 'USD' | 'JPY';

export const PRICES: Record<Currency, Record<PackageCode, number>> = {
  KRW: { P1: 2500, P5: 9900, P20: 27900 },
  USD: { P1: 1.99, P5: 7.99, P20: 21.99 },
  JPY: { P1: 300, P5: 1200, P20: 3300 },
};

/** 통화마다 결제 나라(Paddle은 청구지 나라로 통화를 고른다) */
export const CURRENCY_COUNTRY: Record<Currency, 'KR' | 'US' | 'JP'> = { KRW: 'KR', USD: 'US', JPY: 'JP' };

export const currencyOfLang = (lang: string): Currency => (lang === 'en' ? 'USD' : lang === 'ja' ? 'JPY' : 'KRW');

export const priceOf = (code: PackageCode, cur: Currency): number => PRICES[cur][code];

/** 1장 가격 × 장수 대비 할인율(%) */
export function discountOf(code: PackageCode, cur: Currency): number {
  const list = PRICES[cur].P1 * PACKAGES[code].credits;
  return Math.round((1 - PRICES[cur][code] / list) * 100);
}

/** 장당 가격. 달러는 센트까지, 나머지는 정수 */
export function unitPriceOf(code: PackageCode, cur: Currency): number {
  const u = PRICES[cur][code] / PACKAGES[code].credits;
  return cur === 'USD' ? Math.round(u * 100) / 100 : Math.round(u);
}

/** 예전 패키지 코드(구매 내역 표시용) */
export const LEGACY_PACKAGE_LABELS: Record<string, string> = {
  P5: '다운로드 이용권 5장',
  P15: '다운로드 이용권 15장',
  P30: '다운로드 이용권 30장',
};

/**
 * 패키지별 Paddle 가격 ID(pri_...). sandbox/production마다 다르므로 env로 둔다.
 * NEXT_PUBLIC_ 이라 빌드 시 인라인된다 — 바꾸면 재배포 필요.
 */
const PADDLE_PRICE_IDS: Record<PackageCode, string | undefined> = {
  P1: process.env.NEXT_PUBLIC_PADDLE_PRICE_P1,
  P5: process.env.NEXT_PUBLIC_PADDLE_PRICE_P5,
  P20: process.env.NEXT_PUBLIC_PADDLE_PRICE_P20,
};

export function paddlePriceId(code: PackageCode): string | undefined {
  return PADDLE_PRICE_IDS[code];
}

export function packageForPriceId(priceId: string): PackageCode | null {
  for (const code of Object.keys(PADDLE_PRICE_IDS) as PackageCode[]) {
    if (PADDLE_PRICE_IDS[code] && PADDLE_PRICE_IDS[code] === priceId) return code;
  }
  return null;
}

export function isPackageCode(v: unknown): v is PackageCode {
  return v === 'P1' || v === 'P5' || v === 'P20';
}
