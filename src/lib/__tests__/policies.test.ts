import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PRIVACY } from '@/app/privacy/content';
import { REFUND } from '@/app/refund/content';
import { TERMS } from '@/app/terms/content';
import type { Lang } from '@/i18n/messages';

const DOCS = { 이용약관: TERMS, '환불 정책': REFUND, 개인정보처리방침: PRIVACY };
const html = (doc: (typeof DOCS)[keyof typeof DOCS], lang: Lang) => renderToStaticMarkup(createElement(Fragment, null, doc[lang].body));
const count = (s: string, tag: string) => s.split(`<${tag}`).length - 1;

describe.each(Object.entries(DOCS))('%s 번역', (_name, doc) => {
  const ko = html(doc, 'ko');
  it.each(['en', 'ja'] as const)('%s: 한국어본과 조항, 항목, 링크 수가 같다', (lang) => {
    const x = html(doc, lang);
    for (const tag of ['h2', 'li', 'a href']) expect([tag, count(x, tag)]).toEqual([tag, count(ko, tag)]);
  });
  it.each(['en', 'ja'] as const)('%s: 한글이 남아 있지 않고 시행일이 같다', (lang) => {
    expect(doc[lang].title + doc[lang].date + html(doc, lang)).not.toMatch(/[가-힣]/);
    const [y, m, d] = doc.ko.date.match(/\d+/g)!;
    const date = lang === 'ja' ? doc.ja.date.match(/\d+/g)! : null;
    if (date) expect(date).toEqual([y, m, d]);
    else expect(new Date(doc.en.date.replace('Effective ', ''))).toEqual(new Date(Number(y), Number(m) - 1, Number(d)));
  });
});

describe('환불 금액 예시', () => {
  it.each([
    ['ko', '5,940원'],
    ['en', '$4.79'],
    ['ja', '¥720'],
  ] as const)('%s: %s', (lang, amount) => expect(html(REFUND, lang)).toContain(amount));
});
