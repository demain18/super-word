/**
 * 방문 통계(GA4). 측정 ID(NEXT_PUBLIC_GA_ID)가 있고 방문자가 허용했을 때만 구글 스크립트를 불러온다.
 * 보내는 것은 화면 경로, 양식 id, 단계뿐이다. 문서에 적은 내용, 검색어, 저장된 문서 번호(project)는 보내지 않는다.
 */
export const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? '';
/** 물어볼 쿠키가 없으면 창도 띄우지 않는다. 개발 중에는 모양을 보려고 띄운다 */
export const ASKS_CONSENT = !!GA_ID || process.env.NODE_ENV === 'development';

export const CONSENT_COOKIE = 'sw_consent';
/** 여섯 달 뒤에 다시 묻는다 */
export const CONSENT_MAX_AGE = 60 * 60 * 24 * 180;
/** 쿠키 창을 다시 여는 신호 */
export const CONSENT_EVENT = 'sw:cookie-settings';

export type Consent = 'granted' | 'denied';
export const parseConsent = (v: string | undefined): Consent | null => (v === 'granted' || v === 'denied' ? v : null);

type Gtag = (...args: unknown[]) => void;
type GaWindow = Window & { dataLayer?: unknown[]; gtag?: Gtag } & Record<`ga-disable-${string}`, boolean | undefined>;

let allowed = false;
let path = '';

const gtag = (): Gtag | undefined => (allowed && typeof window !== 'undefined' ? (window as unknown as GaWindow).gtag : undefined);

function load() {
  const w = window as unknown as GaWindow;
  w[`ga-disable-${GA_ID}`] = false;
  if (w.gtag) return;
  w.dataLayer = w.dataLayer ?? [];
  w.gtag = function () {
    // gtag.js는 배열이 아니라 arguments 객체를 기대한다
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer!.push(arguments);
  };
  w.gtag('js', new Date());
  w.gtag('config', GA_ID, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  document.head.appendChild(s);
}

/** 거부로 바꾸면 전송을 멈추고 이미 만든 쿠키를 지운다 */
function stop() {
  (window as unknown as GaWindow)[`ga-disable-${GA_ID}`] = true;
  const host = window.location.hostname.split('.');
  for (const c of document.cookie.split(';')) {
    const name = c.split('=')[0].trim();
    if (!/^_ga(_|$)/.test(name)) continue;
    document.cookie = `${name}=; path=/; max-age=0`;
    for (let i = 0; i < host.length - 1; i++) document.cookie = `${name}=; path=/; max-age=0; domain=.${host.slice(i).join('.')}`;
  }
}

export function applyConsent(c: Consent | null) {
  const next = c === 'granted' && !!GA_ID;
  if (next === allowed) return;
  allowed = next;
  if (next) {
    load();
    if (path) sendPage();
  } else stop();
}

function sendPage() {
  const page_location = `${window.location.origin}${path}`;
  // 뒤이은 이벤트에도 정리한 주소가 쓰이게 해서 검색어와 문서 번호가 새지 않게 한다
  gtag()?.('set', { page_location });
  gtag()?.('event', 'page_view', { page_location });
}

/** 화면이 바뀔 때. 검색어 같은 값이 섞이지 않게 경로를 직접 적어 넘긴다 */
export function pageView(next: string) {
  if (next === path) return;
  path = next;
  if (allowed) sendPage();
}

export type TrackEvent = 'template_open' | 'document_download' | 'credits_purchase';
export function track(name: TrackEvent, params: Record<string, string | number | boolean> = {}) {
  gtag()?.('event', name, params);
}
