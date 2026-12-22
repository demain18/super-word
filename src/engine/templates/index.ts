import type { CategoryId, TemplateDef } from '../types';
import { HR } from './hr';
import { ORG } from './org';
import { OPS } from './ops';
import { BIZ } from './biz';
import { TRADE } from './trade';
import { REPORT } from './report';
import { WORK } from './work';

export interface CategoryInfo {
  id: CategoryId;
  label: string;
}

/** PRD 카탈로그 6분야 + 기존 업무 보고서 */
export const CATEGORIES: CategoryInfo[] = [
  { id: 'hr', label: '인사, 노무' },
  { id: 'org', label: '조직, 관리' },
  { id: 'ops', label: '운영, 절차' },
  { id: 'biz', label: '사업, 프로젝트' },
  { id: 'trade', label: '거래, 행정' },
  { id: 'report', label: '보고, 통제' },
  { id: 'work', label: '업무 보고서' },
];

export const TEMPLATES: TemplateDef[] = [...HR, ...ORG, ...OPS, ...BIZ, ...TRADE, ...REPORT, ...WORK];

const BY_ID = new Map(TEMPLATES.map((t) => [t.id, t]));

export function getTemplate(id: string | null | undefined): TemplateDef | undefined {
  return id ? BY_ID.get(id) : undefined;
}

export function categoryLabel(id: CategoryId): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? '';
}

/** 검색: 이름, 요약, 분야에서 공백으로 나눈 모든 단어를 찾는다 */
export function searchTemplates(query: string, category: CategoryId | 'all' = 'all'): TemplateDef[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return TEMPLATES.filter((t) => {
    if (category !== 'all' && t.category !== category) return false;
    if (!words.length) return true;
    const hay = `${t.name} ${t.summary} ${categoryLabel(t.category)} ${t.about.join(' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
