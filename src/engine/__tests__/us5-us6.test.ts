import { describe, expect, it } from 'vitest';
import { buildDoc, renderHtml } from '..';
import { REGION_KEY } from '../regions';
import { SAMPLE_VALUES } from '../samples';
import { getTemplate } from '../templates';
import { exemptIssue } from '../templates/us-law';
import { weekdaysBetween } from '../templates/us5';
import { ownership, planYear, workTotals } from '../templates/us6';
import type { Values } from '../types';
import { validateDoc } from '../validate';

const issues = (id: string, over: Values, region = 'CA') => validateDoc(getTemplate(id)!, { ...SAMPLE_VALUES[id], [REGION_KEY]: region, ...over });
const textOf = (id: string, over: Values = {}) => renderHtml(buildDoc(getTemplate(id)!, { ...SAMPLE_VALUES[id], ...over })).replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('미국 양식 5차, 6차', () => {
  it('근무일 계산은 주말을 뺀다', () => {
    expect(weekdaysBetween('2026-12-21', '2026-12-25')).toBe(5);
    expect(weekdaysBetween('2026-12-25', '2026-12-28')).toBe(2);
    expect(weekdaysBetween('2026-12-26', '2026-12-27')).toBe(0);
  });

  it('작업 지시서 합계: 인건비, 자재비, 세금', () => {
    const t = workTotals(SAMPLE_VALUES['us-work-order']);
    expect(t.labor).toBe(285);
    expect(t.parts).toBe(238);
    expect(t.total).toBeCloseTo(t.labor + t.parts + t.tax, 2);
    expect(textOf('us-work-order')).toContain('$536.09');
  });

  it('고른 항목이 문장 중간에서 대문자로 시작하지 않는다', () => {
    expect(textOf('us-employment-agreement')).not.toMatch(/(paid|as|a) (Twice|Full-time|Every)/);
    expect(textOf('us-offer-letter')).not.toMatch(/(paid|a) (Biweekly|Full-time)/);
    expect(textOf('us-llc-operating-agreement')).toContain('ownership each quarter');
  });

  it('면제직 급여 기준은 연방보다 높은 주를 따로 본다', () => {
    expect(exemptIssue('TX', 30000).length).toBe(1);
    expect(exemptIssue('TX', 50000).length).toBe(0);
    expect(exemptIssue('CA', 50000).length).toBe(1);
    expect(exemptIssue('CA', 98000).length).toBe(0);
  });

  it('해고 통지서: 마지막 급여 지급일은 주 법을 따른다', () => {
    const err = (over: Values, st: string) => issues('us-termination-letter', over, st).filter((i) => i.level === 'error').map((i) => i.field);
    expect(err({ lastDay: '2026-12-31', finalPayDate: '2027-01-02' }, 'CA')).toContain('finalPayDate');
    expect(err({ lastDay: '2026-12-31', finalPayDate: '2026-12-31' }, 'CA')).not.toContain('finalPayDate');
    expect(err({ lastDay: '2026-12-31', finalPayDate: '2027-01-06' }, 'TX')).not.toContain('finalPayDate');
    expect(err({ lastDay: '2026-12-31', finalPayDate: '2027-01-07' }, 'TX')).toContain('finalPayDate');
  });

  it('LLC 지분: 출자액에서 계산하고 합계는 100%', () => {
    expect(ownership([{ capital: '1' }, { capital: '1' }, { capital: '1' }])).toEqual([33.33, 33.33, 33.34]);
    expect(ownership([{ capital: '30000', share: '70' }, { capital: '20000', share: '30' }])).toEqual([70, 30]);
    const err = (over: Values) => issues('us-llc-operating-agreement', over, 'WA').filter((i) => i.level === 'error').map((i) => i.field);
    expect(err({ members: [{ name: 'A', share: '60' }, { name: 'B', share: '30' }] })).toContain('members');
    expect(err({ members: [{ name: 'A', capital: '100' }] })).toContain('tax');
    expect(err({})).toEqual([]);
  });

  it('용역계약서: 단계별 대금의 합은 계약 금액과 같아야 한다(소수점 오차는 무시)', () => {
    const err = (schedule: Array<Record<string, string>>, fee: string) => issues('us-service-agreement', { fee, schedule }, 'WA').some((i) => i.level === 'error' && i.field === 'schedule');
    expect(err([{ stage: 'a', amount: '100.10' }, { stage: 'b', amount: '200.20' }], '300.30')).toBe(false);
    expect(err([{ stage: 'a', amount: '100' }], '300')).toBe(true);
  });

  it('사업계획서 연도별 손익', () => {
    expect(planYear({ revenue: '310000', cost: '171000', expense: '158000' })).toEqual({ gross: 139000, margin: 45, net: -19000 });
    expect(planYear({}).margin).toBe(0);
  });
});
