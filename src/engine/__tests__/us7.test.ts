import { describe, expect, it } from 'vitest';
import { buildDoc, renderHtml } from '..';
import { REGION_KEY } from '../regions';
import { SAMPLE_VALUES } from '../samples';
import { getTemplate } from '../templates';
import { earliest, noticeRule } from '../templates/us-rent-law';
import type { Values } from '../types';
import { validateDoc } from '../validate';

const of = (id: string, st: string, over: Values = {}): Values => ({ ...SAMPLE_VALUES[id], [REGION_KEY]: st, ...over });
const errs = (id: string, st: string, over: Values = {}) => validateDoc(getTemplate(id)!, of(id, st, over)).filter((i) => i.level === 'error').map((i) => i.field);
// 비워 둔 칸은 막지 않고 안내만 한다
const warns = (id: string, st: string, over: Values = {}) => validateDoc(getTemplate(id)!, of(id, st, over)).filter((i) => i.level === 'warning').map((i) => i.field);
const text = (id: string, st: string, over: Values = {}) => renderHtml(buildDoc(getTemplate(id)!, of(id, st, over))).replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
const LEASE = 'us-lease-agreement';
const EVICT = 'us-eviction-notice';

describe('미국 임대차 2종', () => {
  it('기한 세기: 주말과 법원 휴일, 마지막 날이 쉬는 날일 때', () => {
    // 2027-01-14 목요일 전달: 금, 화(월요일은 마틴 루터 킹의 날), 수
    expect(earliest('2027-01-14', noticeRule('CA', 'pay')!)).toBe('2027-01-20');
    expect(earliest('2027-01-14', noticeRule('FL', 'pay')!)).toBe('2027-01-20');
    // 텍사스는 주말도 세고, 끝 날이 일요일이고 월요일이 공휴일이면 화요일
    expect(earliest('2027-01-14', noticeRule('TX', 'pay')!)).toBe('2027-01-19');
    expect(earliest('2027-01-11', noticeRule('NY', 'pay')!)).toBe('2027-01-25');
    expect(earliest('2027-01-31', noticeRule('TX', 'end')!)).toBe('2027-03-01');
    expect(earliest('2026-12-31', { days: 1, court: true })).toBe('2027-01-04');
  });
  it('기간은 거주 기간을 따른다', () => {
    expect([noticeRule('CA', 'end', 'under1')!.days, noticeRule('CA', 'end', 'two')!.days]).toEqual([30, 60]);
    expect((['under1', 'one', 'two'] as const).map((l) => noticeRule('NY', 'end', l)!.days)).toEqual([30, 60, 90]);
    expect(noticeRule('WA', 'pay')).toBeNull();
  });
  it('퇴거 통지서 검증', () => {
    expect(errs(EVICT, 'NY')).toEqual([]);
    expect(errs(EVICT, 'NY', { deadline: '2027-01-20' })).toContain('deadline');
    expect(warns(EVICT, 'WA')).toContain('days');
    expect(errs(EVICT, 'WA', { days: '14' })).toEqual([]);
    expect(warns(EVICT, 'FL', { county: '' })).toContain('county');
    expect(errs(EVICT, 'NY', { due: [{ period: 'Late fee', amount: '50' }] })).toContain('due');
    expect(warns(EVICT, 'CA', { kind: 'end', lived: 'one', deadline: '2027-04-30' })).toContain('reason');
  });
  it('주마다 정해진 문구가 들어간다', () => {
    expect(text(EVICT, 'FL')).toContain('You are hereby notified that you are indebted to me in the sum of $2,775');
    expect(text(EVICT, 'NY')).toContain('GOOD CAUSE EVICTION LAW');
    expect(text(EVICT, 'TX')).toContain('NOTICE TO PAY RENT OR VACATE');
    expect(text(EVICT, 'CA', { kind: 'end' })).toContain('State law permits former tenants to reclaim abandoned personal property');
    expect(text(LEASE, 'CA')).toContain('www.meganslaw.ca.gov');
    expect(text(LEASE, 'CA')).toContain('Bed bugs have six legs');
    expect(text(LEASE, 'FL')).toContain('RADON GAS');
    expect(text(LEASE, 'TX')).toContain('family violence or a military deployment or transfer');
    expect(text(LEASE, 'NY')).toContain('Good Cause');
    expect(text(LEASE, 'WA')).not.toContain('Good Cause');
    expect(text(LEASE, 'WA', { built: 'before' })).toContain('Lead Warning Statement');
  });
  it('뉴욕 고지문은 해당하는 답 하나에만 표시한다', () => {
    const marks = (over: Values) => {
      const b = buildDoc(getTemplate(EVICT)!, of(EVICT, 'NY', over)).blocks.find((x) => x.id === 'gc-a4');
      return b?.type === 'table' ? b.rows.filter((r) => r[0][0].text === 'X').map((r) => r[1][0].text.slice(0, 1)) : [];
    };
    expect(marks({})).toEqual(['E']);
    expect(marks({ cover: 'no' })).toEqual(['A']);
    expect(marks({ kind: 'end', cause: 'K' })).toEqual(['K']);
  });
  it('임대차계약서: 보증금과 연체료 한도', () => {
    expect(errs(LEASE, 'NY')).toEqual([]);
    expect(errs(LEASE, 'NY', { deposit: '3700' })).toContain('deposit');
    expect(errs(LEASE, 'NY', { lateFee: '75' })).toContain('lateFee');
    expect(errs(LEASE, 'TX', { grace: '1' })).toContain('grace');
    expect(errs(LEASE, 'CA', { payHow: 'bank transfer' })).toContain('payHow');
    expect(errs(LEASE, 'CA', { deposit: '3700' })).not.toContain('deposit');
    expect(errs(LEASE, 'CA', { deposit: '5000' })).toContain('deposit');
  });
});
