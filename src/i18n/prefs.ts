/** 화면 언어와 문서 기준 국가를 쿠키로 기억한다(서버 첫 렌더부터 같은 언어로 그리려고) */
import { COUNTRIES, DEFAULT_JURISDICTION, US_STATES, OTHER_STATE, type Country, type Jurisdiction } from '@/engine/regions';
import { isLang, type Lang } from './messages';

export const LANG_COOKIE = 'sw_lang';
export const REGION_COOKIE = 'sw_region';
/** /en, /ja로 들어온 요청에 proxy.ts가 붙이는 언어 */
export const LANG_HEADER = 'x-sw-lang';
export const PREF_MAX_AGE = 60 * 60 * 24 * 365;

export interface Prefs {
  lang: Lang;
  jurisdiction: Jurisdiction;
}

/** 나라의 기본 화면 언어 */
export const langOfCountry = (c: Country): Lang => COUNTRIES.find((x) => x.id === c)?.lang ?? 'ko';

/** 화면 언어의 기본 나라 */
export const countryOfLang = (l: Lang): Country => (l === 'en' ? 'US' : l === 'ja' ? 'JP' : 'KR');

/** "KR", "JP", "US:TX" */
export function serializeRegion(j: Jurisdiction): string {
  return j.country === 'US' ? `US:${j.state}` : j.country;
}

export function parseRegion(raw: string | undefined | null): Jurisdiction | null {
  if (!raw) return null;
  const [c, st] = raw.split(':');
  const ready = COUNTRIES.find((x) => x.id === c && x.ready);
  if (!ready) return null;
  if (c !== 'US') return { country: ready.id, state: DEFAULT_JURISDICTION.state };
  const valid = st === OTHER_STATE || US_STATES.some((s) => s.code === st);
  return { country: 'US', state: valid ? st : DEFAULT_JURISDICTION.state };
}

/**
 * Accept-Language에서 지원 언어 하나 고르기. 지원하지 않는 언어만 있으면 영어로 보여 준다.
 * 언어를 알리지 않는 요청(검색 로봇)은 한국어.
 */
export function langFromAccept(header: string | null | undefined): Lang {
  for (const part of (header ?? '').split(',')) {
    const code = part.trim().slice(0, 2).toLowerCase();
    if (isLang(code)) return code;
  }
  return /[a-z]{2}/i.test(header ?? '') ? 'en' : 'ko';
}

/** 화면 언어가 정해진 첫 화면 주소(/en, /ja)에서 언어를 바꾸면 옮겨 갈 주소. 그런 주소가 아니면 null */
export function homePathFor(pathname: string, l: Lang): string | null {
  return pathname === '/en' || pathname === '/ja' ? (l === 'ko' ? '/' : `/${l}`) : null;
}

export function resolvePrefs(langCookie: string | undefined, regionCookie: string | undefined, accept: string | null | undefined): Prefs {
  const lang = isLang(langCookie) ? langCookie : langFromAccept(accept);
  const jurisdiction = parseRegion(regionCookie) ?? { ...DEFAULT_JURISDICTION, country: countryOfLang(lang) };
  return { lang, jurisdiction };
}
