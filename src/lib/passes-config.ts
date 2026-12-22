export type PackageCode = 'P5' | 'P15' | 'P30';

export interface PackageDef {
  code: PackageCode;
  credits: number;
  amount: number;
  label: string;
  orderName: string;
}

export const PACKAGES: Record<PackageCode, PackageDef> = {
  P5: { code: 'P5', credits: 5, amount: 1000, label: '5회 다운로드 이용권', orderName: '5회 다운로드 이용권' },
  P15: { code: 'P15', credits: 15, amount: 3000, label: '15회 다운로드 이용권', orderName: '15회 다운로드 이용권' },
  P30: { code: 'P30', credits: 30, amount: 5000, label: '30회 다운로드 이용권', orderName: '30회 다운로드 이용권' },
};

export const PACKAGE_LIST: PackageDef[] = [PACKAGES.P5, PACKAGES.P15, PACKAGES.P30];

/**
 * 패키지별 Paddle 가격 ID(pri_...). sandbox/production마다 다르므로 env로 둔다.
 * NEXT_PUBLIC_ 이라 빌드 시 인라인된다 — 바꾸면 재배포 필요.
 */
const PADDLE_PRICE_IDS: Record<PackageCode, string | undefined> = {
  P5: process.env.NEXT_PUBLIC_PADDLE_PRICE_P5,
  P15: process.env.NEXT_PUBLIC_PADDLE_PRICE_P15,
  P30: process.env.NEXT_PUBLIC_PADDLE_PRICE_P30,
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
  return v === 'P5' || v === 'P15' || v === 'P30';
}
