/**
 * 문서 기준 국가와 미국 주. 상단 바에서 고르고, 카탈로그는 이 국가 양식만 보여 준다.
 * 미국 양식은 고른 주를 값(__region)으로 받아 준거법, 판매세 안내 등에 쓴다.
 */

export type Country = 'KR' | 'US' | 'JP';

type Lang = 'ko' | 'en' | 'ja';

export const COUNTRIES: Array<{ id: Country; label: string; names: Record<Lang, string>; lang: Lang; ready: boolean }> = [
  { id: 'KR', label: '대한민국', names: { ko: '대한민국', en: 'South Korea', ja: '韓国' }, lang: 'ko', ready: true },
  { id: 'US', label: '미국', names: { ko: '미국', en: 'United States', ja: 'アメリカ' }, lang: 'en', ready: true },
  { id: 'JP', label: '일본', names: { ko: '일본', en: 'Japan', ja: '日本' }, lang: 'ja', ready: true },
];

export const countryName = (c: Country, lang: Lang = 'ko') => COUNTRIES.find((x) => x.id === c)?.names[lang] ?? c;

export interface UsState {
  code: string;
  name: string;
  ko: string;
  ja: string;
  /** 주 기본 판매세율(%). 카운티, 시 세율은 별도 */
  salesTax: number;
}

/** 사업체가 많은 주 위주. 기본 판매세율은 주 단위 세율만 적었다 */
export const US_STATES: UsState[] = [
  { code: 'CA', name: 'California', ko: '캘리포니아', ja: 'カリフォルニア', salesTax: 7.25 },
  { code: 'NY', name: 'New York', ko: '뉴욕', ja: 'ニューヨーク', salesTax: 4 },
  { code: 'TX', name: 'Texas', ko: '텍사스', ja: 'テキサス', salesTax: 6.25 },
  { code: 'FL', name: 'Florida', ko: '플로리다', ja: 'フロリダ', salesTax: 6 },
  { code: 'WA', name: 'Washington', ko: '워싱턴', ja: 'ワシントン', salesTax: 6.5 },
  { code: 'IL', name: 'Illinois', ko: '일리노이', ja: 'イリノイ', salesTax: 6.25 },
  { code: 'MA', name: 'Massachusetts', ko: '매사추세츠', ja: 'マサチューセッツ', salesTax: 6.25 },
  { code: 'NJ', name: 'New Jersey', ko: '뉴저지', ja: 'ニュージャージー', salesTax: 6.625 },
  { code: 'GA', name: 'Georgia', ko: '조지아', ja: 'ジョージア', salesTax: 4 },
  { code: 'PA', name: 'Pennsylvania', ko: '펜실베이니아', ja: 'ペンシルベニア', salesTax: 6 },
];

export const OTHER_STATE = 'OTHER';

export function usState(code: string | undefined | null): UsState | undefined {
  return code ? US_STATES.find((s) => s.code === code) : undefined;
}

/** 값에 저장하는 주 키 */
export const REGION_KEY = '__region';

export interface Jurisdiction {
  country: Country;
  /** 미국 주 코드 또는 OTHER */
  state: string;
}

export const DEFAULT_JURISDICTION: Jurisdiction = { country: 'KR', state: 'CA' };

/** 주 이름을 화면 언어로 */
export function stateName(code: string, lang: Lang = 'ko'): string {
  const st = usState(code);
  if (!st) return lang === 'ko' ? '기타 주' : lang === 'ja' ? 'その他の州' : 'Other state';
  return lang === 'ko' ? st.ko : lang === 'ja' ? st.ja : st.name;
}

/** 상단 바 표시: "한국", "미국, 캘리포니아", "United States, California" */
export function jurisdictionLabel(j: Jurisdiction, lang: Lang = 'ko'): string {
  const c = countryName(j.country, lang);
  if (j.country !== 'US') return c;
  return `${c}, ${stateName(j.state, lang)}`;
}
