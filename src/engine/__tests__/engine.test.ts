import { describe, it, expect } from 'vitest';
import { koreanAmount, amountInWords, isValidBizNo, formatBizNo, parseDate, formatDateKo, parseNumber, formatPhone } from '../format';
import { templatesOf, TEMPLATES, getTemplate } from '../templates';
import { buildDoc } from '../build';
import { validateDoc, hasErrors } from '../validate';
import { renderHtml } from '../render-html';
import { renderDocxBuffer } from '../render-docx';
import { totals } from '../templates/kit';

describe('format', () => {
  it('한글 금액', () => {
    expect(koreanAmount(0)).toBe('영');
    expect(koreanAmount(1100000)).toBe('일백일십만');
    expect(koreanAmount(10000)).toBe('일만');
    expect(koreanAmount(123456789)).toBe('일억이천삼백사십오만육천칠백팔십구');
    expect(koreanAmount(100000000)).toBe('일억');
    expect(amountInWords(3300000)).toBe('금 삼백삼십만원정 (₩3,300,000)');
  });
  it('숫자 파싱', () => {
    expect(parseNumber('1,200,000원')).toBe(1200000);
    expect(Number.isNaN(parseNumber(''))).toBe(true);
  });
  it('사업자등록번호 체크섬', () => {
    expect(isValidBizNo('220-81-62517')).toBe(true);
    expect(isValidBizNo('220-81-62518')).toBe(false);
    expect(isValidBizNo('12345')).toBe(false);
    expect(formatBizNo('2208162517')).toBe('220-81-62517');
  });
  it('날짜', () => {
    expect(parseDate('2026.12.22')).toBe('2026-12-22');
    expect(parseDate('2026년 2월 30일')).toBeNull();
    expect(formatDateKo('2026-01-05')).toBe('2026년 1월 5일');
  });
  it('전화번호', () => {
    expect(formatPhone('01012345678')).toBe('010-1234-5678');
    expect(formatPhone('0212345678')).toBe('02-1234-5678');
  });
});

describe('totals', () => {
  const rows = [{ qty: '2', price: '500,000' }, { qty: '1', price: '100000' }];
  it('부가세 별도', () => expect(totals(rows, 'qty', 'price', 'separate')).toEqual({ supply: 1100000, vat: 110000, total: 1210000 }));
  it('부가세 포함', () => expect(totals(rows, 'qty', 'price', 'included')).toEqual({ supply: 1000000, vat: 100000, total: 1100000 }));
  it('면세', () => expect(totals(rows, 'qty', 'price', 'none')).toEqual({ supply: 1100000, vat: 0, total: 1100000 }));
});

describe('카탈로그', () => {
  it('한국 35종, 미국 15종, 일본 15종, id 중복 없음', () => {
    expect(templatesOf('KR').length).toBe(35);
    expect(templatesOf('US').length).toBe(15);
    expect(templatesOf('JP').length).toBe(15);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
  });
  it.each(TEMPLATES.map((t) => [t.id, t] as const))('%s: 빈 값으로도 렌더된다', async (_id, t) => {
    const doc = buildDoc(t, {});
    const ids = doc.blocks.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(renderHtml(doc)).toContain('<div class="page l-');
    const buf = await renderDocxBuffer(doc);
    expect(buf.length).toBeGreaterThan(1000);
    // 필수값 누락은 오류로 잡힌다
    if (t.fields.some((f) => f.required)) expect(hasErrors(validateDoc(t, {}))).toBe(true);
  });
});

describe('견적서', () => {
  const t = getTemplate('quotation')!;
  const values = {
    date: '2026-12-22', clientName: '한빛상사', supName: '슈퍼워드', supBizNo: '220-81-62517', validUntil: '2026-12-01',
    items: [{ name: '디자인', qty: '1', price: '1,000,000' }, { name: '개발', qty: '2', price: '500000' }],
  };
  it('금액과 한글 금액', () => {
    const html = renderHtml(buildDoc(t, values));
    expect(html).toContain('금 이백이십만원정 (₩2,200,000)');
    expect(html).toContain('2,000,000원');
  });
  it('유효기간 경고', () => {
    const issues = validateDoc(t, values);
    expect(hasErrors(issues)).toBe(false);
    expect(issues.some((i) => i.field === 'validUntil')).toBe(true);
  });
});

describe('근로계약서', () => {
  const t = getTemplate('employment-contract')!;
  it('최저임금 미달 경고', () => {
    const issues = validateDoc(t, { salary: '1,500,000', weeklyHours: '40' });
    expect(issues.some((i) => i.field === 'salary' && i.level === 'error')).toBe(true);
  });
  it('최저임금 이상이면 통과', () => {
    const issues = validateDoc(t, { salary: '2,200,000', weeklyHours: '40' });
    expect(issues.some((i) => i.field === 'salary')).toBe(false);
  });
});
