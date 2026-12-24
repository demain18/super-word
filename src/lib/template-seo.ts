import { templatesOf, countryOf, tplText } from '@/engine/templates';
import { buildDoc } from '@/engine/build';
import { SAMPLE_VALUES } from '@/engine/samples';
import type { Country } from '@/engine/regions';
import type { Locale } from '@/engine/locale';
import type { TemplateDef } from '@/engine/types';

/** 양식 소개 페이지(/templates/[id]). 화면 언어가 아니라 그 양식의 언어로 쓴다 */
const COUNTRY_LANG: Record<Country, Locale> = { KR: 'ko', US: 'en', JP: 'ja' };

const TEXT = {
  ko: {
    h1: (n: string) => (/(양식|서식)$/.test(n) ? n : `${n} 양식`),
    title: (h: string) => `${h} 워드(docx) 작성 | 슈퍼워드`,
    desc: (h: string, s: string) => `${h}. ${s}.`,
    tails: [' 칸만 채우면 미리보기로 확인하고 워드 파일로 받을 수 있습니다.', ' 칸만 채워 워드 파일로 받으세요.'],
    all: '전체 양식', start: '이 양식으로 작성하기', price: '작성과 미리보기는 무료이고, 워드 파일을 받을 때 이용권 1장을 씁니다.',
    about: '이 양식의 특징', outline: '문서 구성', fields: '작성할 항목', required: '필수', preview: (n: string) => `${n} 작성 예시`,
    related: '같은 분야의 다른 양식', legal: '법적 효력이 있는 문서입니다. 서명 전에 전문가 검토를 권합니다.', listTitle: '문서 양식 전체 목록 | 슈퍼워드',
    listDesc: '근로계약서, 견적서, 회의록 등 슈퍼워드에서 바로 작성할 수 있는 문서 양식 전체 목록입니다.', listH1: '문서 양식 전체 목록',
  },
  en: {
    h1: (n: string) => (/(template|form)$/i.test(n) ? n : `${n} Template`),
    title: (h: string) => `${h} for Word (docx) | SuperWord`,
    desc: (h: string, s: string) => `${h}. ${s}.`,
    tails: [' Fill in the fields, check the live preview and download a Word file.', ' Fill in and download as Word.'],
    all: 'All templates', start: 'Use this template', price: 'Writing and preview are free. Downloading the Word file uses one download pass.',
    about: 'About this template', outline: 'What is inside', fields: 'What you will fill in', required: 'Required', preview: (n: string) => `${n} example`,
    related: 'Related templates', legal: 'This document has legal effect. Have a professional review it before signing.', listTitle: 'All document templates | SuperWord',
    listDesc: 'Every document template you can fill in and download as a Word file with SuperWord.', listH1: 'All document templates',
  },
  ja: {
    h1: (n: string) => (/(テンプレート|書式)$/.test(n) ? n : `${n} テンプレート`),
    title: (h: string) => `${h} Word(docx) | SuperWord`,
    desc: (h: string, s: string) => `${h}。${s}。`,
    tails: ['項目を入力し、プレビューを確認してWordファイルで受け取れます。', '入力してWordで受け取れます。'],
    all: 'すべての書式', start: 'この書式で作成する', price: '作成とプレビューは無料です。Wordファイルのダウンロード時に利用券を1枚使います。',
    about: 'この書式の特長', outline: '文書の構成', fields: '入力する項目', required: '必須', preview: (n: string) => `${n} 記入例`,
    related: '同じ分野の書式', legal: '法的効力のある文書です。署名前に専門家の確認をおすすめします。', listTitle: '文書テンプレート一覧 | SuperWord',
    listDesc: 'SuperWordで作成できる文書テンプレートの一覧です。', listH1: '文書テンプレート一覧',
  },
} as const;

export const seoText = (lang: Locale) => TEXT[lang];

export const SEO_COUNTRIES: Country[] = ['KR', 'US', 'JP'];

/** 공개할 양식(내린 양식 제외) */
export const seoTemplates = (): TemplateDef[] => SEO_COUNTRIES.flatMap((x) => templatesOf(x));

/** 검색 결과에서 차지하는 폭. 한글과 일본어는 영문 두 글자만큼 쓴다 */
export const seoWidth = (s: string) => [...s].reduce((n, c) => n + (/[\u0000-\u00ff]/.test(c) ? 1 : 2), 0);
/** 검색 설명이 대략 잘리는 폭(어림) */
export const DESC_MAX = 160;

/** 검색 설명. 뒤에 붙는 안내 문구는 잘리지 않는 만큼만 붙인다 */
function describeSeo(lang: Locale, h1: string, summary: string): string {
  const base = TEXT[lang].desc(h1, summary);
  return base + (TEXT[lang].tails.find((t) => seoWidth(base + t) <= DESC_MAX) ?? '');
}

export function seoInfo(tpl: TemplateDef) {
  const lang = COUNTRY_LANG[countryOf(tpl)];
  const L = TEXT[lang];
  const x = tplText(tpl, lang);
  const h1 = L.h1(x.name);
  const summary = x.summary.replace(/[.。]$/, '');
  const doc = buildDoc(tpl, SAMPLE_VALUES[tpl.id] ?? {});
  const outline = doc.blocks.flatMap((b) => (b.type === 'heading' && (b.level ?? 2) <= 3 ? [b.text.trim()] : b.type === 'form' ? b.groups.map((g) => (g.label ?? '').replace(/\n/g, ' ')) : [])).filter(Boolean);
  return {
    lang, L, name: x.name, h1, summary, about: x.about, outline: outline.length ? [...new Set(outline)] : (tpl.parts ?? []),
    title: L.title(h1), description: describeSeo(lang, h1, summary),
    related: templatesOf(countryOf(tpl)).filter((o) => o.category === tpl.category && o.id !== tpl.id),
  };
}

export const siteUrl = () => (process.env.BETTER_AUTH_URL || 'http://localhost:3000').replace(/\/$/, '');
