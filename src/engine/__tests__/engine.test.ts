import { describe, it, expect } from 'vitest';
import { koreanAmount, amountInWords, isValidBizNo, formatBizNo, parseDate, formatDateKo, parseNumber, formatPhone } from '../format';
import { templatesOf, TEMPLATES, getTemplate } from '../templates';
import { buildDoc, clearedValues, withDefaults } from '../build';
import JSZip from 'jszip';
import { validateDoc, hasErrors } from '../validate';
import { renderHtml } from '../render-html';
import { renderDocxBuffer } from '../render-docx';
import { totals } from '../templates/kit';
import { SAMPLE_VALUES } from '../samples';
import { addMonths, dotDate, enDate, hourlyWage, installments, lateInterest, payroll, statementTotals, tenure } from '../templates/kr2';
import { jpPay } from '../templates/jp3';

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
  it('한국 46종, 미국 31종, 일본 19종, id 중복 없음', () => {
    expect(templatesOf('KR').length).toBe(46);
    expect(templatesOf('US').length).toBe(31);
    expect(templatesOf('JP').length).toBe(19);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
  });
  it.each(TEMPLATES.map((t) => [t.id, t] as const))('%s: 빈 값으로도 렌더된다', async (_id, t) => {
    const doc = buildDoc(t, {});
    const ids = doc.blocks.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(renderHtml(doc)).toContain('<div class="page l-');
    const buf = await renderDocxBuffer(doc);
    expect(buf.length).toBeGreaterThan(1000);
    // 빈 양식 그대로도 받을 수 있다. 주요 칸이 비었다는 것만 알린다
    expect(hasErrors(validateDoc(t, {}))).toBe(false);
    if (t.fields.some((f) => f.required)) expect(validateDoc(t, {}).some((i) => i.level === 'empty')).toBe(true);
    // 화면의 [이름] 안내는 파일에 들어가지 않는다
    const holes = doc.blocks.flatMap((b) => JSON.stringify(b).match(/"text":"\[[^"\]]+\]"[^}]*"placeholder":true/g) ?? []).map((x) => x.slice(8, x.indexOf('"', 8)));
    const xml = await JSZip.loadAsync(buf).then((z) => z.file('word/document.xml')!.async('string'));
    for (const h of holes) expect(xml).not.toContain(h);
    // [별첨]과 체크 상자 [ ]는 문서의 글이다
    const left = (xml.match(/<w:t[^>]*>[^<]*<\/w:t>/g) ?? []).flatMap((x) => x.match(/\[[^\]]*[^\]\s][^\]]*\]/g) ?? []).filter((x) => x !== '[별첨]');
    expect(left).toEqual([]);
  });
});

describe('스타일 4종', () => {
  const STYLES = [null, 'corporate', 'global-startup', 'government'] as const;
  it.each(TEMPLATES.map((t) => [t.id, t] as const))('%s: 예시 값으로 네 스타일 모두 렌더된다', (_id, t) => {
    const doc = buildDoc(t, SAMPLE_VALUES[t.id] ?? {});
    const ids = doc.blocks.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const st of STYLES) expect(renderHtml(doc, { style: st })).toContain('<div class="page l-');
  });
  it('고를 수 있는 양식은 모두 예시 값이 있다', () => {
    for (const c of ['KR', 'US', 'JP'] as const) for (const t of templatesOf(c)) expect(SAMPLE_VALUES[t.id], t.id).toBeTruthy();
  });
  it('내린 양식도 id로 열린다', () => {
    expect(getTemplate('employee-handbook')?.retired).toBe(true);
    expect(templatesOf('KR').some((t) => t.id === 'employee-handbook')).toBe(false);
  });
});

describe('새 양식 계산', () => {
  it('분할 일정은 매달 같은 날, 말일 보정, 나머지는 끝 회차', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    const plan = installments(1_000_000, 3, '2027-01-25');
    expect(plan.map((p) => p.amount)).toEqual([333_330, 333_330, 333_340]);
    expect(plan[2].date).toBe('2027-03-25');
  });
  it('지연손해금과 날짜 표기', () => {
    expect(lateInterest(13_200_000, 6, 40)).toBe(86_794);
    expect(dotDate('2026-12-22')).toBe('2026. 12. 22.');
    expect(enDate('2026-12-22')).toBe('December 22, 2026');
  });
  it('통상시급은 기본급 ÷ 소정근로시간', () => {
    expect(hourlyWage({ earnings: [{ name: '기본급', amount: '2090000' }], baseHours: '209' })).toBe(10_000);
  });
  it('일본 급여는 비과세, 사회보험, 세금을 나눈다', () => {
    const t = jpPay({ pay: [{ name: '基本給', amount: '280000' }, { name: '通勤手当(非課税)', amount: '12000' }], deduct: [{ name: '健康保険料', amount: '14760' }, { name: '所得税', amount: '7070' }] });
    expect(t).toMatchObject({ pay: 292_000, nontax: 12_000, taxable: 280_000, social: 14_760, tax: 7_070, net: 270_170 });
  });

  it('급여명세서: 4대보험 자동 계산과 실지급액', () => {
    const p = payroll({ earnings: [{ name: '기본급', amount: '3000000' }, { name: '식대', amount: '200000' }], nontax: '200000', incomeTax: '84850' });
    expect(p.gross).toBe(3200000);
    expect(p.pension).toBe(142500);
    expect(p.health).toBe(107850);
    expect(p.care).toBe(14170);
    expect(p.employment).toBe(27000);
    expect(p.localTax).toBe(8480);
    expect(p.net).toBe(3200000 - (142500 + 107850 + 14170 + 27000 + 84850 + 8480));
  });
  it('거래명세서: 줄마다 세액 버림', () => {
    const t = statementTotals([{ qty: '3', price: '3333' }, { qty: '1', price: '1005' }], 'separate');
    expect(t).toEqual({ supply: 11004, tax: 999 + 100, total: 11004 + 1099 });
  });
  it('근속 기간', () => {
    expect(tenure('2023-03-02', '2026-12-22')).toBe('3년 9개월');
    expect(tenure('2026-12-01', '2026-12-22')).toBe('1개월 미만');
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

describe('모두 지우기', () => {
  it.each(TEMPLATES.map((t) => [t.id, t] as const))('%s: 미리 넣어 둔 글자와 숫자도 문서에서 빠진다', (_id, tpl) => {
    const filled = tpl.fields.filter((f) => f.default !== undefined && f.type !== 'select');
    const v = withDefaults(tpl, clearedValues(tpl));
    for (const f of filled) expect(v[f.id]).toBe('');
    expect(hasErrors(validateDoc(tpl, clearedValues(tpl)))).toBe(false);
  });

  it('구매 규정에 경영지원팀이 남지 않는다', () => {
    const tpl = TEMPLATES.find((t) => t.id === 'procurement-policy')!;
    expect(JSON.stringify(buildDoc(tpl, {}).blocks)).toContain('경영지원팀');
    expect(JSON.stringify(buildDoc(tpl, clearedValues(tpl)).blocks)).not.toContain('경영지원팀');
  });
});
