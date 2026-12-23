import { describe, expect, it } from 'vitest';
import { buildDoc } from '../build';
import { renderHtml } from '../render-html';
import { renderDocxBuffer } from '../render-docx';
import { SAMPLE_VALUES } from '../samples';
import { getTemplate } from '../templates';
import { expenseRequest, leaseContract, loanNote, repayPlan } from '../templates/kr3';
import type { Values } from '../types';

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const html = (id: string, over: Values = {}) => renderHtml(buildDoc(getTemplate(id)!, { ...SAMPLE_VALUES[id], ...over })).replace(/<style>[\s\S]*?<\/style>/g, '');
const fields = (t: typeof loanNote, v: Values) => (t.validate?.(v) ?? []).map((i) => i.field);

describe('상환표', () => {
  it('원금 합계가 빌린 금액과 같고 마지막에 0이 남는다', () => {
    const p = repayPlan(10_000_000, 6, 3, '2027-01-31');
    expect(p.reduce((a, r) => a + r.principal, 0)).toBe(10_000_000);
    expect(p[2].left).toBe(0);
    expect(p[0].interest).toBe(50_000);
    expect(p.map((r) => r.date)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });
});

describe('차용증', () => {
  it('이자율이 연 20%를 넘을 때만 알린다', () => {
    const v = SAMPLE_VALUES['loan-note'];
    expect(fields(loanNote, { ...v, rate: '20', lateRate: '20' })).toEqual([]);
    expect(fields(loanNote, { ...v, rate: '20.1', lateRate: '24' })).toEqual(['rate', 'lateRate']);
  });
  it('보증인이 있을 때만 보증 조항과 서명란이 붙는다', () => {
    expect(html('loan-note')).not.toContain('연대보증인은');
    expect(html('loan-note', { surety: '최보증' })).toContain('연대보증인은');
  });
});

describe('임대차계약서', () => {
  it('잔금은 보증금에서 계약금과 중도금을 뺀 금액', () => {
    expect(html('lease-contract', { midPay: '10000000' })).toContain('35,000,000');
    expect(fields(leaseContract, { ...SAMPLE_VALUES['lease-contract'], downPay: '60000000' })).toContain('downPay');
  });
  it('주택은 2기와 갱신 한 차례, 상가는 3기와 10년', () => {
    const house = html('lease-contract');
    const shop = html('lease-contract', { kind: 'shop' });
    expect(house).toContain('2기의 월세');
    expect(house).toContain('한 차례');
    expect(shop).toContain('3기의 월세');
    expect(shop).toContain('전체 10년');
    expect(shop).not.toContain('주택임대차보호법');
  });
  it('기간이 짧거나 거꾸로면 알린다', () => {
    const v = SAMPLE_VALUES['lease-contract'];
    expect(fields(leaseContract, v)).toEqual([]);
    expect(leaseContract.validate!({ ...v, to: '2028-01-31' })[0].level).toBe('info');
    expect(leaseContract.validate!({ ...v, to: '2026-01-31' })[0].level).toBe('error');
  });
});

describe('지출결의서, 사용인감계', () => {
  it('3만원을 넘는데 간이영수증이면 알린다', () => {
    const v = { ...SAMPLE_VALUES['expense-request'], proof: '간이영수증' };
    const small = { ...v, vat: 'none', items: [{ name: '문구', qty: '1', price: '30000' }] };
    expect(fields(expenseRequest, v)).toContain('proof');
    expect(fields(expenseRequest, small)).not.toContain('proof');
  });
  it('사용인감계에는 저장한 직인을 넣지 않는다', async () => {
    const brand = { __brand: [{ seal: PIXEL, company: '새벽솔루션' }] };
    expect(html('seal-notice', brand)).not.toContain('<img');
    expect(html('employment-certificate', brand)).toContain('<img');
    const doc = buildDoc(getTemplate('seal-notice')!, { ...SAMPLE_VALUES['seal-notice'], ...brand });
    expect((await renderDocxBuffer(doc)).includes('word/media/')).toBe(false);
  });
});

describe('빈 쪽 방지', () => {
  it('표로 끝나는 문서의 마지막 빈 문단은 1pt', async () => {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(await renderDocxBuffer(buildDoc(getTemplate('weekly-monthly')!, {})));
    expect(await zip.file('word/document.xml')!.async('string')).toMatch(/<\/w:tbl><w:p><w:pPr><w:spacing [^>]*w:line="20"[^>]*\/><\/w:pPr><\/w:p><w:sectPr/);
  });
});
