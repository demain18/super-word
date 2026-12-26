import { describe, expect, it } from 'vitest';
import { homePathFor, resolvePrefs } from '../prefs';

const first = (accept: string | null) => {
  const p = resolvePrefs(undefined, undefined, accept);
  return `${p.lang} ${p.jurisdiction.country}`;
};

describe('첫 방문의 언어와 나라', () => {
  it.each([
    ['ko-KR,ko;q=0.9,en-US;q=0.8', 'ko KR'],
    ['ja,en-US;q=0.9,en;q=0.8', 'ja JP'],
    ['en-US,en;q=0.9', 'en US'],
    ['en-GB,en;q=0.9', 'en US'],
    ['en-AU', 'en US'],
  ])('%s → %s', (accept, want) => expect(first(accept)).toBe(want));
  it('지원하지 않는 언어는 다음 순위 언어를 보고, 없으면 영어와 미국', () => {
    expect(first('fr-FR,fr;q=0.9')).toBe('en US');
    expect(first('zh-CN,zh;q=0.9,ja;q=0.8')).toBe('ja JP');
  });
  it('언어를 알리지 않는 검색 로봇에는 한국어를 보여 준다', () => {
    expect(first(null)).toBe('ko KR');
    expect(first('*')).toBe('ko KR');
  });
  it('직접 고른 언어와 나라가 먼저다', () => {
    expect(resolvePrefs('ko', 'US:TX', 'ja')).toEqual({ lang: 'ko', jurisdiction: { country: 'US', state: 'TX' } });
  });
});

describe('언어가 정해진 첫 화면 주소', () => {
  it('/en, /ja에서 언어를 바꾸면 그 언어의 주소로 옮긴다', () => {
    expect(homePathFor('/en', 'ko')).toBe('/');
    expect(homePathFor('/en', 'ja')).toBe('/ja');
    expect(homePathFor('/ja', 'en')).toBe('/en');
  });
  it('다른 주소는 그대로 둔다', () => {
    expect(homePathFor('/', 'en')).toBeNull();
    expect(homePathFor('/point', 'en')).toBeNull();
  });
});
