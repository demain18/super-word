import { describe, expect, it } from 'vitest';
import { buildDoc } from '../build';
import { compose } from '../compose';
import { renderHtml } from '../render-html';
import { SAMPLE_VALUES } from '../samples';
import { getTemplate } from '../templates';
import { attendanceDays, jpLoanStamp, jpMaxLate, jpMaxRate, minutesOf, workMinutes } from '../templates/jp4';
import { amortize, reviewScore } from '../templates/us4';
import { REGION_KEY } from '../regions';
import type { Values } from '../types';

const doc = (id: string, extra: Values = {}, base: Values = SAMPLE_VALUES[id] ?? {}) => buildDoc(getTemplate(id)!, { ...base, ...extra } as Values);
const issues = (id: string, extra: Values = {}) => getTemplate(id)!.validate!({ ...SAMPLE_VALUES[id], ...extra } as Values);
const drawn = (id: string) => {
  const b = compose(doc(id)).blocks.find((x) => x.type === 'signature');
  return b?.type === 'signature' ? b.drawn : undefined;
};

describe('나라별 관행', () => {
  it('미국은 레터, 한국과 일본은 A4', () => {
    expect(renderHtml(doc('us-invoice'))).toContain('data-paper="215.9x279.4x19.05"');
    expect(renderHtml(doc('jp-invoice'))).toContain('data-paper="210x297x25.4"');
    expect(renderHtml(doc('quotation'))).toContain('data-paper="210x297x25.4"');
  });
  it('미국 서명은 밑줄, 일본은 甲乙 표', () => {
    expect(drawn('us-promissory-note')).toHaveProperty('cols');
    expect(drawn('jp-lease-agreement')).toHaveProperty('groups');
  });
  it.each(['us-invoice', 'us-estimate', 'jp-invoice', 'jp-quotation', 'quotation'])('%s: 빈 양식에는 합계 0을 찍지 않는다', (id) => {
    const t = doc(id, {}, {}).blocks.find((b) => b.id === 'items');
    if (t?.type !== 'table') throw new Error();
    expect(t.foot?.every((f) => f.value.every((r) => !r.text))).toBe(true);
  });
});

describe('Promissory Note', () => {
  it('원리금 균등: 원금 합이 맞고 마지막 잔액은 0', () => {
    const { pay, rows } = amortize(12000, 6, 12, '2027-01-31');
    expect(pay).toBe(1032.8);
    expect(rows[1].date).toBe('2027-02-28');
    expect(Math.round(rows.reduce((a, r) => a + r.principal, 0) * 100)).toBe(1200000);
    expect(rows[11].left).toBe(0);
    expect(amortize(1000, 0, 3, '').rows.map((r) => r.payment)).toEqual([333.33, 333.33, 333.34]);
  });
  it('주별 이자 상한', () => {
    expect(issues('us-promissory-note', { [REGION_KEY]: 'CA', rate: '12' }).some((i) => i.level === 'warning' && i.field === 'rate')).toBe(true);
    expect(issues('us-promissory-note', { [REGION_KEY]: 'CA', rate: '8' }).some((i) => i.level === 'warning' && i.field === 'rate')).toBe(false);
  });
});

describe('Performance Review', () => {
  it('평균과 범위', () => {
    expect(reviewScore({ ratings: [{ area: 'a', score: '5' }, { area: 'b', score: '4' }, { area: 'c', score: '4' }] })).toBe(4.3);
    expect(reviewScore({})).toBe(0);
    expect(issues('us-performance-review', { ratings: [{ area: 'a', score: '6' }] })[0].level).toBe('error');
  });
});

describe('金銭借用書', () => {
  it('이자제한법 상한과 인지세 구간', () => {
    expect([99_999, 100_000, 999_999, 1_000_000].map(jpMaxRate)).toEqual([20, 18, 18, 15]);
    expect([50_000, 500_000, 1_000_000].map(jpMaxLate)).toEqual([29.2, 26.28, 21.9]);
    expect([9_999, 10_000, 100_000, 100_001, 500_000, 1_000_000, 5_000_000, 5_000_001].map(jpLoanStamp)).toEqual([0, 200, 200, 400, 400, 1000, 2000, 10000]);
    expect(issues('jp-loan-note', { rate: '19' }).some((i) => i.field === 'rate')).toBe(true);
    expect(issues('jp-loan-note').some((i) => i.field === 'rate')).toBe(false);
  });
});

describe('出勤簿', () => {
  it('시각과 실근무', () => {
    expect([minutesOf('9:00'), minutesOf('9時30分'), minutesOf('0900')]).toEqual([540, 570, 540]);
    expect(minutesOf('아침')).toBeNaN();
    expect(workMinutes('22:00', '7:00', '60')).toBe(480);
  });
  it('달의 날수와 요일, 예외 우선', () => {
    const d = attendanceDays(SAMPLE_VALUES['jp-attendance-sheet']);
    expect(d).toHaveLength(31);
    expect(d[0]).toMatchObject({ week: 2, work: 480 });
    expect(d[4]).toMatchObject({ off: true, work: 0 });
    expect(d[2]).toMatchObject({ work: 630, over: 150 });
    expect(d[7]).toMatchObject({ work: 0, note: '有給休暇' });
    expect(attendanceDays({ year: '2028', month: '2' })).toHaveLength(29);
    expect(attendanceDays({})).toHaveLength(31);
  });
});

describe('賃貸借契約書, 雇用契約書', () => {
  it('개인 보증인은 극도액이 없으면 오류', () => {
    expect(issues('jp-lease-agreement', { suretyMax: '' }).some((i) => i.level === 'error' && i.field === 'suretyMax')).toBe(true);
    expect(issues('jp-lease-agreement').some((i) => i.level === 'error')).toBe(false);
  });
  it('1년 미만이면 경고, 딱 1년은 아니다', () => {
    const short = (end: string) => issues('jp-lease-agreement', { start: '2027-02-01', end }).some((i) => i.field === 'end');
    expect(short('2027-10-31')).toBe(true);
    expect(short('2028-01-31')).toBe(false);
  });
  it('유기 계약이면 갱신과 무기 전환을 적고, 종료일이 없으면 오류', () => {
    const h = renderHtml(doc('jp-employment-contract', { contractType: '有期', endDate: '2027-12-31', convert: 'yes', renewCap: '通算5年まで' }));
    expect(h).toContain('更新上限');
    expect(h).toContain('無期転換');
    expect(issues('jp-employment-contract', { contractType: '有期', endDate: '' }).some((i) => i.level === 'error')).toBe(true);
  });
});
