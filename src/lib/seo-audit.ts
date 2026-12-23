import { SAMPLE_VALUES } from '@/engine/samples';
import type { TemplateDef } from '@/engine/types';
import { DESC_MAX, seoInfo, seoTemplates, seoWidth } from './template-seo';

/**
 * 양식 소개 페이지의 SEO 점검과 보고서.
 * 페이지, 메타 정보, 사이트맵은 양식을 등록하면 저절로 생긴다. 여기서는 그 결과가 검색에 쓸 만한지 확인한다.
 * `npm test`가 전 양식을 점검하고 docs/SEO-REPORT.md를 다시 쓴다.
 */

export interface SeoRow {
  id: string;
  lang: string;
  title: string;
  description: string;
  /** 고치기 전에는 테스트가 실패하는 것 */
  errors: string[];
  /** 고치면 좋은 것 */
  warnings: string[];
}

/** 검색 결과에서 대략 잘리는 폭(어림) */
const TITLE_MAX = 60;
const DESC_MIN = 60;

export function auditTemplate(tpl: TemplateDef): SeoRow {
  const x = seoInfo(tpl);
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!x.summary.trim()) errors.push('한 줄 설명(summary) 없음');
  if (!x.about?.length) errors.push('특징(about) 없음');
  if (!Object.keys(SAMPLE_VALUES[tpl.id] ?? {}).length) errors.push('예시 값 없음(본문 미리보기가 빈 양식으로 나옴)');
  if (!/^[a-z0-9-]+$/.test(tpl.id)) errors.push('주소에 쓸 수 없는 id');
  if (x.lang !== 'ko' && /[가-힣]/.test([x.name, x.summary, ...x.about].join(''))) errors.push(`${x.lang} 페이지에 한국어 설명이 섞임(text.${x.lang} 확인)`);
  if (seoWidth(x.title) > TITLE_MAX) warnings.push(`제목이 길어 잘릴 수 있음(${seoWidth(x.title)}/${TITLE_MAX})`);
  const d = seoWidth(x.description);
  if (d > DESC_MAX) warnings.push(`설명이 길어 잘릴 수 있음(${d}/${DESC_MAX})`);
  if (d < DESC_MIN) warnings.push(`설명이 짧음(${d}/${DESC_MIN})`);
  if (!x.outline.length) warnings.push('문서 구성 목록이 비어 있음');
  if (!x.related.length) warnings.push('같은 분야의 다른 양식 링크가 없음');
  return { id: tpl.id, lang: x.lang, title: x.title, description: x.description, errors, warnings };
}

export function auditAll(): SeoRow[] {
  const rows = seoTemplates().map(auditTemplate);
  for (const key of ['title', 'description'] as const) {
    const seen = new Map<string, SeoRow>();
    for (const r of rows) {
      const other = seen.get(r[key]);
      if (other) r.errors.push(`${key === 'title' ? '제목' : '설명'}이 ${other.id}와 같음`);
      else seen.set(r[key], r);
    }
  }
  return rows;
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ');
const line = (r: SeoRow) => `| ${r.id} | ${r.lang} | ${cell(r.title)} | ${cell(r.description)} | ${cell([...r.errors.map((e) => `오류: ${e}`), ...r.warnings].join(', ') || '이상 없음')} |`;

/** 지난 보고서의 표에서 양식별 줄을 읽는다 */
const readRows = (md: string) => new Map([...md.matchAll(/^\| ([a-z0-9-]+) \| (?:ko|en|ja) \|.*$/gm)].map((m) => [m[1], m[0]]));

export interface SeoChange { added: string[]; changed: string[]; removed: string[] }

export function diffReport(prev: string, rows: SeoRow[]): SeoChange {
  const old = readRows(prev);
  const now = new Set(rows.map((r) => r.id));
  return {
    added: rows.filter((r) => !old.has(r.id)).map((r) => r.id),
    changed: rows.filter((r) => old.has(r.id) && old.get(r.id) !== line(r)).map((r) => r.id),
    removed: [...old.keys()].filter((id) => !now.has(id)),
  };
}

export function reportMd(rows: SeoRow[]): string {
  const bad = rows.filter((r) => r.errors.length).length;
  const warn = rows.filter((r) => !r.errors.length && r.warnings.length).length;
  return `# 양식 SEO 보고서

\`npm test\`가 자동으로 다시 쓰는 파일입니다. 직접 고치지 마세요. 기준은 \`src/lib/seo-audit.ts\`에 있습니다.

소개 페이지 ${rows.length}개 중 이상 없음 ${rows.length - bad - warn}개, 확인할 것 ${warn}개, 오류 ${bad}개.

페이지 주소는 \`/templates/{id}\`이고, 모두 \`sitemap.xml\`에 들어갑니다.

| id | 언어 | 검색 제목 | 검색 설명 | 점검 |
|---|---|---|---|---|
${rows.map(line).join('\n')}
`;
}

/** 터미널에 찍는 짧은 보고 */
export function reportText(rows: SeoRow[], c: SeoChange): string {
  const of = (id: string) => rows.find((r) => r.id === id);
  const show = (id: string) => {
    const r = of(id);
    return r ? `  /templates/${id}\n    제목: ${r.title}\n    설명: ${r.description}\n    점검: ${[...r.errors, ...r.warnings].join(', ') || '이상 없음'}` : `  ${id}`;
  };
  const part = (label: string, ids: string[]) => (ids.length ? [`${label} ${ids.length}개`, ...ids.map(show)] : []);
  return [
    `[SEO] 소개 페이지 ${rows.length}개, 오류 ${rows.filter((r) => r.errors.length).length}개, 확인할 것 ${rows.filter((r) => r.warnings.length).length}개 (docs/SEO-REPORT.md)`,
    ...part('새 양식', c.added),
    ...part('내용이 바뀐 양식', c.changed),
    ...part('내린 양식', c.removed),
  ].join('\n');
}
