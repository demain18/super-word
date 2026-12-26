import { NextResponse, type NextRequest } from 'next/server';
import { LANG_COOKIE, LANG_HEADER, PREF_MAX_AGE } from '@/i18n/prefs';

/**
 * /en, /ja: 첫 화면을 그 언어로 연다. X 같은 링크 로봇은 언어를 알리지 않아 / 에서는 늘 한국어 카드를 받으므로,
 * 외국어로 공유할 때 쓰는 주소다. 이어지는 화면도 같은 언어로 보이게 쿠키에 적어 둔다.
 */
export function proxy(request: NextRequest) {
  const lang = request.nextUrl.pathname.slice(1, 3);
  const url = request.nextUrl.clone();
  url.pathname = '/';
  const headers = new Headers(request.headers);
  headers.set(LANG_HEADER, lang);
  const response = NextResponse.rewrite(url, { request: { headers } });
  response.cookies.set(LANG_COOKIE, lang, { path: '/', maxAge: PREF_MAX_AGE, sameSite: 'lax' });
  return response;
}

export const config = { matcher: ['/en', '/ja'] };
