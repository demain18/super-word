import 'server-only';
import { cookies, headers } from 'next/headers';
import { LANG_COOKIE, LANG_HEADER, REGION_COOKIE, resolvePrefs, type Prefs } from './prefs';

/** 주소(/en, /ja), 요청 쿠키와 Accept-Language로 화면 언어와 문서 기준 국가를 정한다 */
export async function getPrefs(): Promise<Prefs> {
  const [c, h] = await Promise.all([cookies(), headers()]);
  return resolvePrefs(h.get(LANG_HEADER) ?? c.get(LANG_COOKIE)?.value, c.get(REGION_COOKIE)?.value, h.get('accept-language'));
}
