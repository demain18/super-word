import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import sitemap from '@/app/sitemap';
import { auditAll, diffReport, reportMd, reportText } from '../seo-audit';

const FILE = join(process.cwd(), 'docs', 'SEO-REPORT.md');
const rows = auditAll();

describe('양식 소개 페이지 SEO', () => {
  it.each(rows.map((r) => [r.id, r] as const))('%s: 오류가 없다', (_id, r) => {
    expect(r.errors).toEqual([]);
  });
  it('모든 양식이 사이트맵에 들어간다', () => {
    const urls = sitemap().map((x) => x.url);
    for (const r of rows) expect(urls.some((u) => u.endsWith(`/templates/${r.id}`))).toBe(true);
  });
  it('새 양식, 바뀐 양식, 내린 양식을 가려낸다', () => {
    const [a, b, ...rest] = rows;
    const prev = reportMd([{ ...a, id: 'old-one' }, { ...b, title: '예전 제목' }, ...rest]);
    expect(diffReport(prev, rows)).toEqual({ added: [a.id], changed: [b.id], removed: ['old-one'] });
    expect(diffReport(reportMd(rows), rows)).toEqual({ added: [], changed: [], removed: [] });
  });
});

afterAll(() => {
  const prev = existsSync(FILE) ? readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n') : '';
  const next = reportMd(rows);
  // 처음 만들 때는 전부 새 양식이라 목록을 찍지 않는다
  const change = prev ? diffReport(prev, rows) : { added: [], changed: [], removed: [] };
  process.stdout.write(`\n${reportText(rows, change)}\n`);
  if (prev !== next && !process.env.CI) writeFileSync(FILE, next);
});
