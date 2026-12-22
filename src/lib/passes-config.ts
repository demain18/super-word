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
