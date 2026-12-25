import { describe, expect, it } from 'vitest';
import type { Block, TemplateDef } from '../types';
import { buildDoc } from '../build';
import { renderHtml } from '../render-html';
import { renderDocxBuffer } from '../render-docx';
import { hasErrors, validateDoc } from '../validate';
import { englishAmount, localePack } from '../locale';
import { F, col, itemsTable, signature, title, approval } from '../templates/kit';

const make = (locale: 'en' | 'ja'): TemplateDef => ({
  id: `t-${locale}`,
  name: 'Test',
  category: 'trade',
  summary: '',
  about: [],
  risk: 'high',
  locale,
  fields: [
    F.text('name', 'Name', { required: true }),
    F.date('date', 'Date'),
    F.money('fee', 'Fee'),
    F.items('rows', 'Rows', [col('d', 'Day', 'date', { width: 50 }), col('a', 'Amount', 'money', { width: 50 })]),
  ],
  build: (ctx) => [approval(['A', 'B']), title('Test'), ctx.has('fee') ? { id: 'p', type: 'paragraph', runs: [ctx.v('fee'), { text: ' ' }, ctx.v('date')] } : title('x'), itemsTable(ctx, 'rows', 'rows'), signature(ctx, 'date', [{ title: 'Party', lines: [['Name', 'name']] }])],
});

describe('locale', () => {
  it('englishAmount', () => {
    expect(englishAmount(0)).toBe('Zero');
    expect(englishAmount(2200000)).toBe('Two million two hundred thousand');
    expect(englishAmount(1234)).toBe('One thousand two hundred thirty-four');
    expect(englishAmount(115)).toBe('One hundred fifteen');
  });

  it('packs format money and dates', () => {
    expect(localePack('en').formatMoney(1500)).toBe('$1,500.00');
    expect(localePack('en').formatDate('2026-12-22')).toBe('December 22, 2026');
    expect(localePack('ja').formatDate('2026-12-22')).toBe('2026年12月22日');
    expect(localePack('ja').formatMoney(1500)).toBe('1,500円');
    expect(localePack('ko').amountInWords(1100000)).toBe('금 일백일십만원정 (₩1,100,000)');
    expect(localePack(undefined).id).toBe('ko');
  });

  it('en document has no seal, English labels and US formats', async () => {
    const tpl = make('en');
    const doc = buildDoc(tpl, { name: 'Jane', date: '2026-12-22', fee: '1500', rows: [{ d: '2026-01-05', a: '20' }] });
    expect(doc.locale).toBe('en');
    const html = renderHtml(doc);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('$1,500.00');
    expect(html).toContain('December 22, 2026');
    expect(html).toContain('01/05/2026'); // 표 안 날짜는 짧게
    expect(html).toContain('Signature');
    expect(html).toContain('Approval');
    expect(html).not.toContain('(인)');
    expect(html).not.toContain('맑은 고딕');
    expect(html).toContain('word-break:normal');
    const issues = validateDoc(tpl, {});
    expect(issues.find((i) => i.field === 'name')?.message).toBe('Name is required');
    expect(issues.some((i) => i.level === 'info' && i.message.startsWith('This document has legal effect'))).toBe(true);
    expect((await renderDocxBuffer(doc)).length).toBeGreaterThan(1000);
  });

  it('ja document uses 印 and 決裁', () => {
    const html = renderHtml(buildDoc(make('ja'), { name: '山田', date: '2026-12-22', fee: '1500' }));
    expect(html).toContain('<html lang="ja">');
    expect(html).toContain('1,500円');
    expect(html).toContain('2026年12月22日');
    expect(html).toContain('決<br>裁');
    expect(html).toContain('印');
    expect(html).toContain('Yu Gothic');
    expect(validateDoc(make('ja'), {}).find((i) => i.field === 'name')?.message).toBe('Nameを入力してください');
  });
});

import { applyCustom, outlineOf } from '../custom';
import { TEMPLATES } from '../templates';

describe('custom edits', () => {
  it('extras go before signature, overrides replace fixed text', () => {
    const tpl = TEMPLATES.find((t) => t.id === 'service-contract')!;
    const base = buildDoc(tpl, {});
    const para = base.blocks.find((b) => b.type === 'paragraph')!;
    const doc = buildDoc(tpl, {
      __extra: [{ heading: '특약 사항', body: '납품 후 1개월 무상 수정' }],
      __override: [{ id: para.id, text: '바꾼 문장' }],
    });
    const ids = doc.blocks.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    const x = ids.indexOf('x-0-h');
    const sig = doc.blocks.findIndex((b) => b.type === 'signature');
    expect(x).toBeGreaterThan(0);
    expect(x).toBe(sig - 2);
    const html = renderHtml(doc);
    expect(html).toContain('특약 사항');
    expect(html).toContain('납품 후 1개월 무상 수정');
    expect(html).toContain('바꾼 문장');
    expect(outlineOf(base.blocks)).toContain(`[${para.id}]`);
  });

  it('after a heading lands at the end of that section', () => {
    const blocks: Block[] = [
      { id: 'h1', type: 'heading', text: 'A', level: 2 },
      { id: 'p1', type: 'paragraph', runs: [{ text: 'a' }] },
      { id: 'h2', type: 'heading', text: 'B', level: 2 },
    ];
    const out = applyCustom(blocks, { __extra: [{ heading: 'X', body: '', after: 'h1' }] });
    expect(out.map((b) => b.id)).toEqual(['h1', 'p1', 'x-0-h', 'h2']);
  });

  it('list override splits lines and strips markers', () => {
    const out = applyCustom([{ id: 'l', type: 'list', items: [[{ text: 'a' }]], circled: true }], { __override: [{ id: 'l', text: '① 첫째\n② 둘째' }] });
    expect(out[0].type === 'list' && out[0].items.map((i) => i[0].text)).toEqual(['첫째', '둘째']);
  });
});

import { getTemplate } from '../templates';
import { SAMPLE_VALUES } from '../samples';

describe('US templates', () => {
  it('invoice totals with sales tax and discount in USD', () => {
    const tpl = getTemplate('us-invoice')!;
    const html = renderHtml(buildDoc(tpl, { ...SAMPLE_VALUES['us-invoice'], taxRate: '7.25', discount: '100' }));
    // 4800 + 4500 + 350 = 9650, -100 = 9550, tax 692.38
    expect(html).toContain('$9,650.00');
    expect(html).toContain('-$100.00');
    expect(html).toContain('Sales tax (7.25%)');
    expect(html).toContain('$692.38');
    expect(html).toContain('$10,242.38');
    expect(html).toContain('$4,800.00');
    expect(html).toContain('December 22, 2026');
  });

  it('invoice hints the state base rate', () => {
    const tpl = getTemplate('us-invoice')!;
    const issues = validateDoc(tpl, { ...SAMPLE_VALUES['us-invoice'], __region: 'NY' });
    expect(issues.some((i) => i.level === 'info' && i.message.includes('4%'))).toBe(true);
  });

  it('NDA uses the selected state as governing law', () => {
    const tpl = getTemplate('us-nda')!;
    const tx = renderHtml(buildDoc(tpl, { ...SAMPLE_VALUES['us-nda'], __region: 'TX' }));
    expect(tx).toContain('State of Texas');
    expect(tx).toContain('1833(b)');
    expect(tx).not.toContain('(인)');
    const other = { ...SAMPLE_VALUES['us-nda'], __region: 'OTHER' };
    expect(validateDoc(tpl, other).some((i) => i.level === 'warning' && i.field === 'otherState')).toBe(true);
    expect(renderHtml(buildDoc(tpl, { ...other, otherState: 'Oregon' }))).toContain('Oregon');
    expect(validateDoc(tpl, { ...SAMPLE_VALUES['us-nda'], __region: 'CA' }).some((i) => i.message.includes('non-compete'))).toBe(true);
  });
});

describe('일본 양식', () => {
  it('請求書: 세율별 소계와 소비세, 등록번호', () => {
    const tpl = getTemplate('jp-invoice')!;
    const html = renderHtml(buildDoc(tpl, SAMPLE_VALUES['jp-invoice']));
    // 10%: 180000 + 200000 = 380000, 세 38000 / 8%: 7200, 세 576 / 합계 425776
    expect(html).toContain('380,000円');
    expect(html).toContain('38,000円');
    expect(html).toContain('7,200円');
    expect(html).toContain('576円');
    expect(html).toContain('¥425,776-');
    expect(html).toContain('軽減税率');
    expect(html).toContain('T1234567890123');
    expect(html).toContain('lang="ja"');
    expect(html).not.toContain('(인)');
    expect(validateDoc(tpl, SAMPLE_VALUES['jp-invoice']).filter((i) => i.level === 'error')).toEqual([]);
    expect(validateDoc(tpl, { ...SAMPLE_VALUES['jp-invoice'], regNo: '1234' }).some((i) => i.field === 'regNo' && i.level === 'error')).toBe(true);
  });

  it('消費税 끝수는 세율마다 한 번 버림', () => {
    const tpl = getTemplate('jp-invoice')!;
    const html = renderHtml(buildDoc(tpl, { items: [{ desc: 'a', qty: '1', price: '999' }, { desc: 'b', qty: '1', price: '999' }] }));
    // 1998 × 0.1 = 199.8 → 199
    expect(html).toContain('199円');
    expect(html).toContain('2,197円');
  });

  it('NDA는 일본어 날짜와 印', () => {
    const tpl = getTemplate('jp-nda')!;
    const html = renderHtml(buildDoc(tpl, SAMPLE_VALUES['jp-nda']));
    expect(html).toContain('2026年12月22日');
    expect(html).toContain('東京地方裁判所');
    expect(html).toContain('印');
  });

  it('화면 언어별 이름과 설명', async () => {
    const { tplText } = await import('../templates');
    const tpl = getTemplate('jp-invoice')!;
    expect(tplText(tpl, 'ja').name).toBe('請求書');
    expect(tplText(tpl, 'ja').summary).toContain('適格請求書');
    expect(tplText(tpl, 'ko').name).toContain('청구서');
    expect(tplText(getTemplate('us-nda')!, 'en').summary).toContain('DTSA');
  });
});

describe('미국, 일본 확장 양식', () => {
  const extra = TEMPLATES.filter((t) => t.country === 'US' || t.country === 'JP');
  it.each(extra.map((t) => [t.id, t] as const))('%s: 예시 값은 오류 없이 채워지고 번역이 있다', (id, t) => {
    const values = SAMPLE_VALUES[id];
    expect(values).toBeTruthy();
    const errors = validateDoc(t, values).filter((i) => i.level === 'error');
    expect(errors).toEqual([]);
    const html = renderHtml(buildDoc(t, values));
    expect(html).not.toMatch(/\[(undefined|NaN)/);
    expect(html).not.toContain('NaN');
    const other = t.country === 'US' ? ['en', 'ja'] : ['ko', 'en'];
    for (const l of other) expect(t.text?.[l as 'en']?.summary).toBeTruthy();
  });

  it('달러 계산: 견적서 합계와 시간표 초과근무', () => {
    const est = renderHtml(buildDoc(getTemplate('us-estimate')!, SAMPLE_VALUES['us-estimate']));
    expect(est).toContain('$5,190.00'); // 2520 + 1150 + 1520
    expect(est).toContain('$428.18'); // 8.25%
    const ts = renderHtml(buildDoc(getTemplate('us-timesheet')!, SAMPLE_VALUES['us-timesheet']));
    expect(ts).toContain('>43<');
    expect(ts).toMatch(/Overtime \(over 40\)[\s\S]*?>3</);
  });

  it('엔 계산: 영수증 내역과 수입인지, 업무 위탁 60일', () => {
    const t = getTemplate('jp-receipt')!;
    const html = renderHtml(buildDoc(t, SAMPLE_VALUES['jp-receipt']));
    expect(html).toContain('8,000円'); // 88,000 × 10/110
    expect(html).toContain('収入印紙');
    const card = renderHtml(buildDoc(t, { ...SAMPLE_VALUES['jp-receipt'], method: 'クレジットカード' }));
    expect(card).not.toContain('収入印紙を貼付');
    const oc = getTemplate('jp-outsourcing-contract')!;
    expect(hasErrors(validateDoc(oc, { ...SAMPLE_VALUES['jp-outsourcing-contract'], payDays: '90' }))).toBe(true);
  });
});
