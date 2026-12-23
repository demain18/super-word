import type { CategoryId, TemplateDef } from '../types';
import { HR } from './hr';
import { ORG } from './org';
import { OPS } from './ops';
import { BIZ } from './biz';
import { TRADE } from './trade';
import { REPORT } from './report';
import { WORK } from './work';
import { KR2 } from './kr2';
import { KR3 } from './kr3';
import { US3 } from './us3';
import { JP3 } from './jp3';
import { US4 } from './us4';
import { US5 } from './us5';
import { US6 } from './us6';
import { US7 } from './us7';
import { JP4 } from './jp4';
import { US } from './us';
import { US2 } from './us2';
import { JP2 } from './jp2';
import { JP } from './jp';
import type { Country } from '../regions';
import type { Locale } from '../locale';

export interface CategoryInfo {
  id: CategoryId;
  label: string;
  names: Record<Locale, string>;
}

/** PRD 카탈로그 6분야 + 기존 업무 보고서 */
export const CATEGORIES: CategoryInfo[] = [
  { id: 'hr', label: '인사, 노무', names: { ko: '인사, 노무', en: 'HR and legal', ja: '人事、法務' } },
  { id: 'org', label: '조직, 관리', names: { ko: '조직, 관리', en: 'Organization', ja: '組織、管理' } },
  { id: 'ops', label: '운영, 절차', names: { ko: '운영, 절차', en: 'Operations', ja: '運営、手順' } },
  { id: 'biz', label: '사업, 프로젝트', names: { ko: '사업, 프로젝트', en: 'Business and projects', ja: '事業、プロジェクト' } },
  { id: 'trade', label: '거래, 행정', names: { ko: '거래, 행정', en: 'Sales and billing', ja: '取引、請求' } },
  { id: 'report', label: '보고, 통제', names: { ko: '보고, 통제', en: 'Reporting and control', ja: '報告、統制' } },
  { id: 'work', label: '업무 보고서', names: { ko: '업무 보고서', en: 'Work reports', ja: '業務報告' } },
];

/** 내린 양식(retired)까지 모두. 저장된 문서를 열 때 쓴다 */
export const TEMPLATES: TemplateDef[] = [...HR, ...ORG, ...OPS, ...BIZ, ...TRADE, ...REPORT, ...WORK, ...KR2, ...KR3, ...US, ...US2, ...US3, ...US4, ...US5, ...US6, ...US7, ...JP, ...JP2, ...JP3, ...JP4];

export const countryOf = (t: TemplateDef): Country => t.country ?? 'KR';

/** 한 국가에서 지금 고를 수 있는 양식(내린 양식 제외) */
export const templatesOf = (country: Country): TemplateDef[] => TEMPLATES.filter((t) => !t.retired && countryOf(t) === country);

const BY_ID = new Map(TEMPLATES.map((t) => [t.id, t]));

export function getTemplate(id: string | null | undefined): TemplateDef | undefined {
  return id ? BY_ID.get(id) : undefined;
}

export function categoryLabel(id: CategoryId, lang: Locale = 'ko'): string {
  return CATEGORIES.find((c) => c.id === id)?.names[lang] ?? '';
}

/** 화면 언어에 맞춘 양식 이름과 설명. 그 언어가 없으면 영어, 그다음 기본(한국어) */
export function tplText(t: TemplateDef, lang: Locale = 'ko'): { name: string; summary: string; about: string[] } {
  const own = t.text?.[lang];
  // 기본 필드는 문서 언어(없으면 한국어)로 쓰여 있다. 화면 언어와 같으면 그대로 쓴다
  const native = (t.locale ?? 'ko') === lang;
  const fb = native || lang === 'ko' ? undefined : t.text?.en;
  const name = own?.name ?? (native ? t.name : fb?.name ?? t.name);
  return { name, summary: own?.summary ?? fb?.summary ?? t.summary, about: own?.about ?? fb?.about ?? t.about };
}

/** 검색: 이름, 요약, 분야에서 공백으로 나눈 모든 단어를 찾는다 */
export function searchTemplates(query: string, category: CategoryId | 'all' = 'all', country: Country = 'KR', lang: Locale = 'ko'): TemplateDef[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return TEMPLATES.filter((t) => {
    if (t.retired || countryOf(t) !== country) return false;
    if (category !== 'all' && t.category !== category) return false;
    if (!words.length) return true;
    const x = tplText(t, lang);
    const hay = `${t.name} ${x.name} ${x.summary} ${t.summary} ${categoryLabel(t.category, lang)} ${x.about.join(' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
