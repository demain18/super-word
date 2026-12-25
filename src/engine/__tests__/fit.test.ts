import { describe, expect, it } from 'vitest';
import { buildDoc } from '../build';
import { compose, rowSpans } from '../compose';
import { ganttGrid, orgGrid } from '../diagram';
import { fitDoc, headRoom, linesIn, spreadOf } from '../fit';
import { localePack } from '../locale';
import { renderHtml } from '../render-html';
import { renderDocxBuffer } from '../render-docx';
import { SAMPLE_VALUES } from '../samples';
import { docStyle, isDark, lookOf, resolveStyle, skinOf } from '../style';
import { TEMPLATES, getTemplate } from '../templates';
import type { DocModel, Values } from '../types';

const STYLES = [null, 'corporate', 'global-startup', 'government'] as const;
const item = (n: number) => ({ name: `품목 ${n}`, spec: '규격', qty: '1', unit: '개', price: '1000' });
const rowsOf = (d: DocModel) => {
  const t = d.blocks.find((b) => b.id === 'items');
  return t?.type === 'table' ? t.rows.length : 0;
};
const quote = (extra: Values = {}) => buildDoc(getTemplate('quotation')!, { ...SAMPLE_VALUES.quotation, ...extra } as Values);

describe('A4 한 장 채우기', () => {
  it('줄 수 어림', () => {
    expect(linesIn('가나다', 50, 10)).toBe(1);
    expect(linesIn('가'.repeat(40), 50, 10)).toBeGreaterThan(2);
    expect(linesIn('a\nb', 50, 10)).toBe(2);
  });
  it.each(STYLES)('%s: 품목이 적으면 빈 행을 깔고, 많아지면 줄인다', (style) => {
    const s = resolveStyle(style);
    const few = rowsOf(fitDoc(quote({ items: [item(1), item(2)] }), s).doc);
    expect(few).toBeGreaterThan(3);
    expect(rowsOf(fitDoc(quote({ items: Array.from({ length: 8 }, (_, i) => item(i)) }), s).doc)).toBeGreaterThanOrEqual(8);
  });
  it('한 장을 넘는 품목에는 빈 행을 더하지 않는다', () => {
    const items = Array.from({ length: 30 }, (_, i) => item(i));
    expect(rowsOf(fitDoc(quote({ items }), resolveStyle(null)).doc)).toBe(30);
  });
  it('쪽을 정해 둔 문서는 쪽마다 따로 채운다', () => {
    const doc = buildDoc(getTemplate('us-employee-warning')!, {});
    const at = doc.blocks.findIndex((b) => b.type === 'break');
    expect(at).toBeGreaterThan(0);
    const { doc: out, single } = fitDoc(doc, docStyle(null, localePack('en')));
    expect(single).toBe(false);
    const tall = (bs: DocModel['blocks']) => bs.reduce((a, b) => a + (b.type === 'form' ? b.groups.flatMap((g) => g.rows.flat()).reduce((x, c) => x + (c.tall ?? 0), 0) : 0), 0);
    expect(tall(out.blocks.slice(0, at))).toBeGreaterThan(tall(doc.blocks.slice(0, at)));
    expect(tall(out.blocks.slice(at))).toBeGreaterThan(tall(doc.blocks.slice(at)));
  });
});

describe('문서 다시 짜기', () => {
  const live = TEMPLATES.filter((x) => !x.retired);
  it.each(live.map((x) => [x.id]))('%s: 결재란, 정보표, 숫자 칸이 새 모양으로 바뀌고 표 폭이 맞는다', (id) => {
    for (const v of [{}, SAMPLE_VALUES[id] ?? {}]) {
      const { doc } = fitDoc(buildDoc(getTemplate(id)!, v as Values), docStyle(null, localePack(getTemplate(id)!.locale)));
      expect(doc.blocks.filter((b) => ['kv', 'summary', 'stats', 'approval'].includes(b.type)).map((b) => b.id)).toEqual([]);
      const ids = doc.blocks.map((b) => b.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const b of doc.blocks) {
        if (b.type === 'table') for (const r of b.rows) expect(r.length).toBe(b.head.length);
        if (b.type !== 'grid') continue;
        // 모든 줄이 세로로 합친 칸까지 더해 같은 칸 수를 채운다
        const busy = b.rows.map(() => 0);
        b.rows.forEach((r, i) => r.cells.forEach((c) => { for (let k = 0; k < (c.rows ?? 1); k++) busy[i + k] += c.span ?? 1; }));
        expect(new Set(busy)).toEqual(new Set([b.cols.length]));
      }
    }
  });
  it('같은 값이 이어지는 칸만 합친다', () => {
    const c = (t: string) => [{ text: t }];
    expect(rowSpans([[c('가'), c('1')], [c('가'), c('2')], [c('나'), c('3')], [c(''), c('')], [c(''), c('')]], 1).map((r) => r[0])).toEqual([2, 0, 1, 1, 1]);
  });
  it('목차는 장 제목과 조 범위를 모은다', () => {
    const doc = compose(buildDoc(getTemplate('work-rules')!, SAMPLE_VALUES['work-rules']));
    const toc = doc.blocks.find((b) => b.type === 'toc');
    expect(toc?.type === 'toc' && toc.items?.[0]).toEqual({ text: '제1장 총칙', range: '제1조 ~ 제4조' });
  });
  it.each([1, 2, 3, 4, 5, 7, 9, 16])('부문 %i개 조직도도 칸 수가 맞는다', (n) => {
    const b = orgGrid('g', { name: '대표', children: Array.from({ length: n }, (_, i) => ({ name: `부문${i}`, children: Array.from({ length: i % 4 }, (_, k) => ({ name: `팀${k}`, children: [] })) })) }, 'units');
    if (b.type !== 'grid') throw new Error();
    for (const r of b.rows) expect(r.cells.reduce((a, x) => a + (x.span ?? 1), 0)).toBe(b.cols.length);
  });
  it('일정표는 주 단위, 길면 월 단위로 나눈다', () => {
    const cols = (end: string) => { const b = ganttGrid('g', [{ group: '가', name: '작업', start: '2027-01-05', end }], 't'); return b.type === 'grid' ? b.cols.length - 2 : 0; };
    expect(cols('2027-01-31')).toBe(4);
    expect(cols('2027-12-31')).toBe(12);
  });
});

describe('견적서, 재직증명서 서식 모양', () => {
  it('담당자가 있으면 귀하, 회사만 있으면 귀중', () => {
    expect(renderHtml(quote())).toContain(' 귀하');
    const h = renderHtml(quote({ clientContact: '' }));
    expect(h).toContain(' 귀중');
    expect(h).not.toContain(' 귀하');
  });
  it('주식회사는 대표이사, 그 밖은 대표', () => {
    const cert = (company: string) => renderHtml(buildDoc(getTemplate('employment-certificate')!, { ...SAMPLE_VALUES['employment-certificate'], company }));
    expect(cert('주식회사 새벽')).toContain('대표이사 ');
    expect(cert('새벽상회')).not.toContain('대표이사');
  });
  it.each(STYLES)('%s: 영문 병기, 휴직, 계약직까지 워드로 만들어진다', async (style) => {
    const v = { ...SAMPLE_VALUES['employment-certificate'], lang: 'both', empType: '계약직', contractEnd: '2027-12-31', status: 'leave', leaveFrom: '2026-12-01', leaveTo: '2027-02-28' };
    const buf = await renderDocxBuffer(buildDoc(getTemplate('employment-certificate')!, v), { style });
    expect(buf.length).toBeGreaterThan(5000);
  });
});

describe('스타일 네 가지', () => {
  const fx = (n: (typeof STYLES)[number]) => docStyle(n, localePack('ko'));
  const [classic, corp, startup, gov] = STYLES.map(fx);

  it('표 모양이 서로 다르다', () => {
    const sig = [classic, corp, startup, gov].map((s) => {
      const k = skinOf(s);
      return JSON.stringify([k.head, k.label, k.outer, k.fit, lookOf(s).titleRule, lookOf(s).grid]);
    });
    expect(new Set(sig).size).toBe(4);
  });
  it('클래식은 색과 제목 밑줄이 없고 네 변이 닫힌 표, 공공기관은 바탕에 양옆이 트인 표', () => {
    expect([classic.titleColor, classic.headingColor].every(isDark)).toBe(true);
    expect(lookOf(classic)).toMatchObject({ titleRule: 'none', grid: 'full' });
    expect(skinOf(classic).label.bold).toBeFalsy();
    expect(gov.font).toBe('바탕');
    expect(gov.look).toMatchObject({ titleRule: 'box', grid: 'sides' });
  });
  // 한국 문서는 국내 서식 관행을 따로 따른다(style.ts의 KO)
  it.each(STYLES)('%s: 미국과 일본은 색, 선, 배치가 같고 조판만 다르다', (n) => {
    const bare = (id: 'en' | 'ja') => {
      const s = docStyle(n, localePack(id));
      // 조판(글꼴, 크기, 줄 높이, 자간, 표 머리와 칸 이름의 정렬)은 언어가 정한다
      return { ...s, font: '', bodyPt: 0, titleGap: 0, line: 0, prose: 0, look: { ...lookOf(s), labelAlign: '' }, skin: { ...skinOf(s), headAlign: '' } };
    };
    expect(bare('ja')).toEqual(bare('en'));
  });
  it('계약서는 미국과 일본에서 명조 계열로 쓰고, 사용자가 만든 스타일은 정한 크기를 지킨다', () => {
    expect(docStyle(null, localePack('en'), 'contract').font).toBe('Times New Roman');
    expect(docStyle(null, localePack('ja'), 'contract').font).toBe('Yu Mincho');
    // 한국은 클래식이 고딕, 공공기관이 바탕이라 본문 글꼴이 늘 다르다
    expect(docStyle(null, localePack('ko'), 'contract').font).toBe('맑은 고딕');
    expect(docStyle('government', localePack('ko'), 'contract').font).toBe('바탕');
    expect(docStyle(null, localePack('en'), 'trade').font).toBe('Arial');
    expect(docStyle({ ...resolveStyle(null), bodyPt: 9 } as never, localePack('en')).bodyPt).toBe(9);
  });
  it('한국 계약서의 서명란은 표 없이 두 줄로 나란히, 공공기관은 위아래로 둔다', () => {
    const form = (n: (typeof STYLES)[number], id: 'ko' | 'en' | 'ja' = 'ko') => docStyle(n, localePack(id), 'contract').sign?.form;
    expect(STYLES.map((n) => form(n))).toEqual(STYLES.map((n) => (n === 'government' ? 'rows' : 'cols')));
    expect(form(null, 'ja')).toBeUndefined();
    expect(docStyle(null, localePack('ko'), 'trade').sign).toBeUndefined();
  });
  it('대기업은 표 머리가 짙은 색에 흰 글자, 스타트업은 바탕을 칠하지 않는다', () => {
    const head = skinOf(corp).head;
    expect(isDark(head.fill!)).toBe(true);
    expect(head.color.toUpperCase()).toBe('FFFFFF');
    expect(skinOf(startup).head.fill).toBeFalsy();
    expect(skinOf(startup).label.fill).toBeFalsy();
  });
  it('공공기관 본문은 10.5pt를 지킨다(바탕은 더 작으면 화면에서 거칠다)', () => {
    expect(gov.bodyPt).toBe(10.5);
  });
  it('칸이 좁으면 표 머리를 벌려 쓰지 않는다', () => {
    expect(spreadOf('기간', classic, 'spread', headRoom(5, classic))).toBe(0);
    expect(spreadOf('기간', classic, 'spread', headRoom(40, classic))).toBeCloseTo(1.1);
    expect(spreadOf('성명', classic, 'spread', 40)).toBe(2);
    expect(spreadOf('Name', classic, 'spread', 40)).toBe(0);
  });
  it.each(STYLES)('%s: 급여명세서는 서명까지 한 장', (style) => {
    expect(fitDoc(buildDoc(getTemplate('payslip')!, SAMPLE_VALUES.payslip), resolveStyle(style)).single).toBe(true);
  });
});
