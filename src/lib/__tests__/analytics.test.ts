import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Rec = { cookie: string[]; scripts: string[] };
let rec: Rec;

beforeEach(() => {
  rec = { cookie: [], scripts: [] };
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_GA_ID', 'G-TEST');
  vi.stubGlobal('window', { location: { origin: 'https://x.test', hostname: 'www.x.test', search: '?q=비밀&project=abc' } });
  vi.stubGlobal('document', {
    get cookie() {
      return '_ga=1; _ga_TEST=2; sw_lang=ko';
    },
    set cookie(v: string) {
      rec.cookie.push(v);
    },
    createElement: () => ({}),
    head: { appendChild: (s: { src: string }) => rec.scripts.push(s.src) },
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const sent = () => ((window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []).map((a) => Array.from(a));

describe('방문 통계', () => {
  it('허용하기 전에는 아무것도 불러오거나 보내지 않는다', async () => {
    const a = await import('../analytics');
    a.pageView('/');
    a.track('template_open', { template: 'nda' });
    a.applyConsent(null);
    a.applyConsent('denied');
    expect(rec.scripts).toEqual([]);
    expect(sent()).toEqual([]);
  });
  it('허용하면 정리한 주소만 보낸다. 검색어와 문서 번호는 없다', async () => {
    const a = await import('../analytics');
    a.pageView('/?form=nda&step=write');
    a.applyConsent('granted');
    a.track('document_download', { template: 'nda' });
    expect(rec.scripts).toHaveLength(1);
    const all = JSON.stringify(sent());
    expect(all).toContain('https://x.test/?form=nda&step=write');
    expect(all).toContain('document_download');
    expect(all).not.toMatch(/비밀|abc/);
  });
  it('거부로 바꾸면 멈추고 통계 쿠키만 지운다', async () => {
    const a = await import('../analytics');
    a.applyConsent('granted');
    const n = sent().length;
    a.applyConsent('denied');
    a.pageView('/point');
    a.track('credits_purchase', { credits: 1 });
    expect(sent()).toHaveLength(n);
    expect(rec.cookie.some((c) => c.startsWith('_ga_TEST=;'))).toBe(true);
    expect(rec.cookie.every((c) => c.startsWith('_ga'))).toBe(true);
  });
});
