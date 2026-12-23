/**
 * 미국 양식 4차(3종). 2026-12 유료 양식 조사에서 잘 팔리는데 빠져 있던 양식(docs/TEMPLATES.md 7절).
 * 문서는 영어, 기본 설명은 한국어(text.en, text.ja에 번역).
 */
import type { Block, FieldDef, Inline, Issue, ItemRow, TemplateDef, Values } from '../types';
import { parseDate, parseNumber } from '../format';
import { localePack } from '../locale';
import { usState } from '../regions';
import { F, barRow, bodyCell, bullets, clause, col, form, formGroup, itemsTable, note, pageBreak, para, signature, stack, stats, table, title, type Pair } from './kit';
import { governingState, regionOf, usd } from './us';
import { addMonths } from './kr2';

type Ctx = Parameters<TemplateDef['build']>[0];
const trim = (s: unknown) => String(s ?? '').trim();
const num = (s: unknown) => {
  const n = parseNumber(String(s ?? ''));
  return Number.isFinite(n) ? n : 0;
};
const val = (ctx: Ctx, id: string, label?: string): Inline[] => [ctx.v(id, label)];
const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => trim(x)));
const cents = (n: number) => Math.round(n * 100) / 100;

/** 고르지 않으면 빈 네모만 늘어놓아 손으로 표시할 수 있게 한다 */
const checks = (ctx: Ctx, field: string, options: Array<[string, string]>): Inline[] => {
  const cur = trim(ctx.values[field]);
  return [{ text: options.filter(([id]) => id).map(([id, label]) => `${id === cur ? '☑' : '☐'}\u00a0${label.replace(/ /g, '\u00a0')}`).join('   '), field }];
};
const choice = (id: string, label: string, options: Array<[string, string]>, o: Partial<FieldDef>) => F.select(id, label, options, { default: '', ...o });

/* ══════════════════════════════════════════════
 * 1. Employee Warning Notice (write-up)
 * ══════════════════════════════════════════════ */

const WARNING_LEVELS: Array<[string, string]> = [['', 'Choose one'], ['verbal', 'Verbal'], ['written', 'Written'], ['final', 'Final written']];
const VIOLATIONS: Array<[string, string]> = [['', 'Choose one'], ['attendance', 'Attendance'], ['performance', 'Performance'], ['conduct', 'Conduct'], ['safety', 'Safety'], ['policy', 'Policy'], ['other', 'Other']];

export const usWarning: TemplateDef = {
  id: 'us-employee-warning',
  name: 'Employee Warning Notice (Write-Up)',
  category: 'hr',
  country: 'US',
  locale: 'en',
  layout: 'form',
  parts: ['Employee and warning details', 'Description of the incident', 'Previous warnings', 'Required improvement and consequences', 'Employee comments', 'Acknowledgment and signatures'],
  summary: '영문 직원 경고장. 경고 단계, 위반 내용, 이전 경고, 개선 사항과 기한, 직원 의견, 서명 거부 시 증인란까지',
  about: ['구두, 서면, 최종 경고 단계와 위반 유형을 네모 칸으로 표시해요', '이전 경고 이력을 날짜와 함께 남겨요', '서명은 받았다는 확인일 뿐 동의가 아니라는 문구가 들어 있어요', '직원이 서명을 거부하면 증인이 확인하는 칸이 있어요'],
  text: {
    en: { summary: 'Employee write-up form with warning level, incident, prior warnings, required improvement, employee comments and a refusal-to-sign line', about: ['Check boxes for warning level and violation type', 'Keeps a dated history of previous warnings', 'States that signing confirms receipt, not agreement', 'Has a witness line if the employee declines to sign'] },
    ja: { summary: '英文の従業員警告書。警告の段階、違反内容、過去の警告、改善事項と期限、本人の意見、署名拒否時の証人欄まで', about: ['警告の段階と違反の種類をチェック欄で表示', '過去の警告を日付つきで記録', '署名は受領の確認であり同意ではないと明記', '署名を拒否された場合の証人欄つき'] },
  },
  risk: 'high',
  company: { name: 'company' },
  fields: [
    F.text('company', 'Company', { required: true, group: 'Employee' }),
    F.text('employee', 'Employee name', { required: true, group: 'Employee' }),
    F.text('position', 'Job title', { group: 'Employee' }),
    F.text('dept', 'Department', { group: 'Employee' }),
    F.text('manager', 'Manager', { required: true, group: 'Employee' }),
    F.date('date', 'Date of notice', { required: true, group: 'Warning' }),
    choice('level', 'Warning level', WARNING_LEVELS, { group: 'Warning' }),
    choice('violation', 'Type of violation', VIOLATIONS, { group: 'Warning' }),
    F.text('when', 'Incident date and time', { group: 'Incident', placeholder: 'December 14, 2026, 9:00 AM' }),
    F.text('where', 'Location', { group: 'Incident' }),
    F.area('description', 'What happened', { required: true, group: 'Incident', hint: 'Facts only: dates, times, what was seen or said' }),
    F.text('policy', 'Policy or rule', { group: 'Incident', placeholder: 'Attendance policy, section 3.2' }),
    F.items('prior', 'Previous warnings', [col('date', 'Prior warning', 'date', { width: 20 }), col('level', 'Level', 'text', { width: 22 }), col('reason', 'Reason', 'text', { width: 58, required: true })], { group: 'History', emptyRows: 2 }),
    F.area('improve', 'Required improvement', { required: true, group: 'Plan', hint: 'One item per line' }),
    F.date('review', 'Follow-up date', { group: 'Plan' }),
    F.text('consequence', 'If not corrected', { group: 'Plan', default: 'Further discipline, up to and including termination of employment' }),
    F.area('comments', 'Employee comments', { group: 'Plan' }),
  ],
  build(ctx) {
    return [
      title('EMPLOYEE WARNING NOTICE'),
      form('meta', [
        formGroup('', [
          barRow('Employee'),
          [['Company', val(ctx, 'company')], ['Date', val(ctx, 'date')]],
          [['Employee', val(ctx, 'employee', 'Name')], ['Job title', val(ctx, 'position')]],
          [['Department', val(ctx, 'dept')], ['Manager', val(ctx, 'manager')]],
          barRow('Warning'),
          [['Level', checks(ctx, 'level', WARNING_LEVELS)]],
          [['Violation', checks(ctx, 'violation', VIOLATIONS)]],
          [['Incident date', val(ctx, 'when')], ['Location', val(ctx, 'where')]],
          [['Policy or rule', val(ctx, 'policy')]],
          [bodyCell(ctx, 'What\nhappened', 'description', 40, '')],
        ]),
      ]),
      itemsTable(ctx, 'prior', 'prior'),
      pageBreak('p2'),
      form('plan', [
        formGroup('', [
          barRow('Corrective action'),
          [bodyCell(ctx, 'Required\nimprovement', 'improve', 24)],
          [['Follow-up date', val(ctx, 'review')]],
          [['If not corrected', val(ctx, 'consequence')]],
          [bodyCell(ctx, 'Employee\ncomments', 'comments', 24, '')],
          [['If declined to sign', [{ text: '☐ Declined    Witness ____________________    Date ____________' }]]],
        ]),
      ]),
      para(ctx, 'ack', 'My signature confirms that I received this notice and that it was discussed with me. It does not mean that I agree with it.'),
      signature(ctx, null, [
        { title: 'EMPLOYEE', lines: [['Name', 'employee'], ['Date', '']] },
        { title: 'MANAGER', lines: [['Name', 'manager'], ['Date', '']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    if (!trim(v.level)) issues.push({ level: 'warning', field: 'level', message: 'Choose the warning level so the notice is clearly labeled' });
    if (v.level === 'final' && !rowsOf(v, 'prior').length) issues.push({ level: 'info', field: 'prior', message: 'A final warning usually lists the earlier warnings it follows' });
    if (/\b(always|never|lazy|attitude)\b/i.test(trim(v.description))) issues.push({ level: 'info', field: 'description', message: 'Describe specific facts with dates instead of general words such as "always" or "attitude"' });
    if (trim(v.review) && trim(v.date) && trim(v.review) < trim(v.date)) issues.push({ level: 'error', field: 'review', message: 'The follow-up date is before the date of the notice' });
    issues.push({ level: 'info', message: 'Do not discipline employees for protected activity such as discussing pay, requesting legally protected leave or reporting safety concerns' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 2. Performance Review
 * ══════════════════════════════════════════════ */

const AREAS = ['Quality of work', 'Productivity', 'Job knowledge', 'Communication', 'Teamwork', 'Reliability'];
const RATING_WORD = ['', 'Unsatisfactory', 'Needs improvement', 'Meets expectations', 'Exceeds expectations', 'Outstanding'];

/** 1~5점 평균. 점수가 하나도 없으면 0 */
export function reviewScore(v: Values): number {
  const list = rowsOf(v, 'ratings').map((r) => num(r.score)).filter((n) => n >= 1 && n <= 5);
  return list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : 0;
}

export const usPerformanceReview: TemplateDef = {
  id: 'us-performance-review',
  name: 'Performance Review',
  category: 'hr',
  country: 'US',
  locale: 'en',
  layout: 'form',
  parts: ['Employee and review period', 'Ratings by area', 'Overall rating', 'Strengths and areas to improve', 'Goals for the next period', 'Employee comments and signatures'],
  summary: '영문 인사 평가서. 항목별 1~5점 평가와 평균, 강점과 개선점, 다음 기간 목표, 직원 의견과 서명까지',
  about: ['1~5점을 넣으면 평균과 종합 등급을 계산해요', '점수마다 근거를 적는 칸이 있어요', '다음 기간 목표를 측정 기준과 기한까지 표로 정리해요', '빈 양식에는 흔히 쓰는 평가 항목 여섯 가지가 들어 있어요'],
  text: {
    en: { summary: 'Employee performance review with 1 to 5 ratings, calculated overall score, strengths, goals for the next period, comments and signatures', about: ['Calculates the average and overall rating from 1 to 5 scores', 'Space for evidence next to every rating', 'Goals with a measure and due date', 'The blank form lists six common review areas'] },
    ja: { summary: '英文の人事評価シート。項目別の5段階評価と平均、強みと改善点、次期の目標、本人の意見と署名まで', about: ['5段階の点数から平均と総合評価を自動計算', '点数ごとに根拠を書く欄', '次期の目標を測定基準と期限つきで整理', '空の様式にはよく使う6項目を記載'] },
  },
  risk: 'low',
  company: { name: 'company' },
  fields: [
    F.text('company', 'Company', { group: 'Employee' }),
    F.text('employee', 'Employee name', { required: true, group: 'Employee' }),
    F.text('position', 'Job title', { group: 'Employee' }),
    F.text('dept', 'Department', { group: 'Employee' }),
    F.text('reviewer', 'Reviewer', { required: true, group: 'Employee' }),
    F.text('period', 'Review period', { required: true, group: 'Employee', placeholder: 'July 1 to December 31, 2026' }),
    F.date('date', 'Review date', { group: 'Employee' }),
    F.items('ratings', 'Ratings', [col('area', 'Area', 'text', { width: 28, required: true }), col('score', 'Rating', 'number', { width: 12, align: 'center', required: true }), col('comment', 'Comments and examples', 'text', { width: 60 })], { required: true, group: 'Ratings', emptyRows: 6, hint: '1 Unsatisfactory, 2 Needs improvement, 3 Meets, 4 Exceeds, 5 Outstanding' }),
    F.area('strengths', 'Strengths', { group: 'Summary' }),
    F.area('growth', 'Areas to improve', { group: 'Summary' }),
    F.items('goals', 'Goals for next period', [col('goal', 'Goal', 'text', { width: 44, required: true }), col('measure', 'How it is measured', 'text', { width: 38 }), col('due', 'Due', 'date', { width: 18 })], { group: 'Goals', emptyRows: 3 }),
    F.area('comments', 'Employee comments', { group: 'Goals' }),
  ],
  build(ctx) {
    const score = reviewScore(ctx.values);
    const blank = !ctx.items('ratings').length;
    return [
      title('PERFORMANCE REVIEW'),
      form('meta', [
        formGroup('', [
          [['Employee', val(ctx, 'employee', 'Name')], ['Job title', val(ctx, 'position')]],
          [['Company', val(ctx, 'company')], ['Department', val(ctx, 'dept')]],
          [['Reviewer', val(ctx, 'reviewer')], ['Review date', val(ctx, 'date')]],
          [['Review period', val(ctx, 'period')]],
        ]),
      ]),
      blank
        ? table('ratings', ['Area', 'Rating', 'Comments and examples'], AREAS.map((a) => [a, '', '']), { widths: [28, 12, 60], align: ['left', 'center', 'left'] })
        : itemsTable(ctx, 'ratings', 'ratings'),
      stats('overall', [
        { label: 'Average score', value: score ? `${score.toFixed(1)} / 5` : '' },
        { label: 'Overall rating', value: score ? RATING_WORD[Math.round(score)] : '', accent: true },
      ]),
      note(ctx, 'scale', 'Rating scale: 1 Unsatisfactory, 2 Needs improvement, 3 Meets expectations, 4 Exceeds expectations, 5 Outstanding'),
      form('summary', [formGroup('', [[bodyCell(ctx, 'Strengths', 'strengths', 24)], [bodyCell(ctx, 'Areas to\nimprove', 'growth', 24)]])]),
      pageBreak('p2'),
      itemsTable(ctx, 'goals', 'goals'),
      form('emp', [formGroup('', [[bodyCell(ctx, 'Employee\ncomments', 'comments', 30, '')]])]),
      signature(ctx, null, [
        { title: 'EMPLOYEE', lines: [['Name', 'employee'], ['Date', '']] },
        { title: 'REVIEWER', lines: [['Name', 'reviewer'], ['Date', '']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const rows = rowsOf(v, 'ratings');
    if (rows.some((r) => trim(r.score) && (num(r.score) < 1 || num(r.score) > 5))) issues.push({ level: 'error', field: 'ratings', message: 'Ratings must be between 1 and 5' });
    if (rows.some((r) => trim(r.score) && num(r.score) <= 2 && !trim(r.comment))) issues.push({ level: 'warning', field: 'ratings', message: 'Add an example for every rating of 1 or 2' });
    if (!rowsOf(v, 'goals').length) issues.push({ level: 'info', field: 'goals', message: 'Add one to three goals for the next period' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 3. Promissory Note
 * ══════════════════════════════════════════════ */

/** 원리금 균등 상환표. 마지막 회차에서 반올림 차이를 맞춘다 */
export function amortize(principal: number, rate: number, count: number, first: string) {
  const r = rate / 1200;
  const pay = cents(r > 0 ? (principal * r) / (1 - (1 + r) ** -count) : principal / count);
  let left = principal;
  const rows = Array.from({ length: count }, (_, i) => {
    const interest = cents(left * r);
    const last = i === count - 1;
    const part = last ? left : Math.min(left, cents(pay - interest));
    left = cents(left - part);
    return { no: i + 1, date: first ? addMonths(first, i) : '', payment: cents(part + interest), principal: part, interest, left };
  });
  return { pay, rows };
}

/** 개인 간 대여에 흔히 적용되는 주별 이자 상한(연 %). 예외가 많아 경고만 한다 */
const USURY: Record<string, number> = { CA: 10, TX: 10, NY: 16, FL: 18 };
const SCHEDULE_MAX = 24;

export const usPromissoryNote: TemplateDef = {
  id: 'us-promissory-note',
  name: 'Promissory Note',
  category: 'trade',
  country: 'US',
  locale: 'en',
  layout: 'contract',
  summary: '영문 차용증. 원금과 이자, 분할 상환표 자동 계산, 연체료, 조기 상환, 기한이익 상실, 담보와 보증까지',
  about: ['분할이면 매달 낼 금액과 상환표를 자동으로 계산해요', '만기 일시, 분할, 청구 시 상환 중에서 골라요', '캘리포니아, 뉴욕처럼 이자 상한이 있는 주는 넘으면 알려 줘요', '담보와 공동 채무자(co-signer)를 넣을 수 있어요'],
  text: {
    en: { summary: 'Promissory note with principal, interest, calculated payment schedule, late charge, prepayment, default, collateral and co-signer', about: ['Calculates the monthly payment and the full payment schedule', 'Installments, one payment at maturity, or payable on demand', 'Warns above common state interest limits such as California and New York', 'Optional collateral and co-signer'] },
    ja: { summary: '英文の約束手形(借用書)。元金と利息、返済予定表の自動計算、遅延損害金、期限前返済、担保と連帯債務者まで', about: ['毎月の返済額と返済予定表を自動計算', '分割、満期一括、請求時払いから選択', 'カリフォルニアやニューヨークなど州の利率上限を超えるとお知らせ', '担保と連帯債務者を追加できます'] },
  },
  risk: 'high',
  company: {},
  fields: [
    F.money('principal', 'Principal amount', { required: true, group: 'Loan' }),
    F.date('date', 'Date of note', { required: true, group: 'Loan' }),
    F.num('rate', 'Interest rate (% per year)', { group: 'Loan', hint: 'Leave blank for an interest-free loan' }),
    F.select('plan', 'Repayment', [['monthly', 'Monthly installments'], ['once', 'One payment at maturity'], ['demand', 'On demand']], { group: 'Repayment' }),
    F.num('count', 'Number of payments', { group: 'Repayment', default: '12', showIf: (v) => (v.plan ?? 'monthly') === 'monthly' }),
    F.date('firstDate', 'First payment date', { group: 'Repayment', showIf: (v) => (v.plan ?? 'monthly') === 'monthly' }),
    F.date('maturity', 'Maturity date', { group: 'Repayment', showIf: (v) => v.plan === 'once' }),
    F.num('demandDays', 'Days to pay after demand', { group: 'Repayment', default: '30', showIf: (v) => v.plan === 'demand' }),
    F.text('payTo', 'Where to pay', { group: 'Repayment', placeholder: 'Bank transfer to the account the Lender names in writing' }),
    F.num('graceDays', 'Grace period (days)', { group: 'Default', default: '10' }),
    F.money('lateFee', 'Late charge', { group: 'Default', hint: 'Leave blank for none' }),
    F.text('collateral', 'Collateral', { group: 'Default', hint: 'Leave blank for an unsecured note', placeholder: '2021 Ford Transit, VIN 1FTBR1Y80MKA12345' }),
    F.text('borrower', 'Borrower', { required: true, group: 'Borrower' }),
    F.area('borrowerAddr', 'Borrower address', { group: 'Borrower' }),
    F.text('lender', 'Lender', { required: true, group: 'Lender' }),
    F.area('lenderAddr', 'Lender address', { group: 'Lender' }),
    F.text('cosigner', 'Co-signer', { group: 'Co-signer', hint: 'Leave blank if none' }),
    F.text('otherState', 'State', { group: 'Loan', hint: 'Used only when "Other state" is selected at the top', showIf: (v) => !usState(regionOf(v)) }),
  ],
  build(ctx) {
    const v = ctx.values;
    const amount = num(v.principal);
    const rate = num(v.rate);
    const plan = String(v.plan ?? 'monthly');
    const count = Math.max(1, Math.min(360, Math.floor(num(v.count) || 12)));
    const loan = plan === 'monthly' && amount > 0 ? amortize(amount, rate, count, parseDate(trim(v.firstDate)) ?? '') : null;
    const sched = loan && count <= SCHEDULE_MAX ? loan.rows : [];
    const day = (iso: string) => (iso ? localePack('en').cellDate(iso) : '');
    let n = 0;
    const art = (id: string, h: string, body: string | string[]): Block[] => [clause(id, `${++n}. ${h}`), Array.isArray(body) ? bullets(ctx, `${id}-b`, body) : para(ctx, `${id}-b`, body)];
    const repay =
      plan === 'once'
        ? 'The Borrower will pay the full principal and all accrued interest in one payment on {{maturity|the maturity date}}.'
        : plan === 'demand'
          ? 'The Borrower will pay the full principal and all accrued interest within {{demandDays|30}} days after the Lender demands payment in writing.'
          : `The Borrower will repay this Note in ${count} monthly payments${loan ? ` of ${usd(loan.pay)}` : ''}, beginning on {{firstDate|the first payment date}} and continuing on the same day of each month until paid in full.${sched.length ? ' The payment schedule in Exhibit A is part of this Note, and the last payment may differ by a few cents.' : ''}`;
    return [
      title('PROMISSORY NOTE'),
      form('terms', [
        formGroup('', [
          [['Principal', [{ ...ctx.v('principal', 'Amount'), bold: true }]], ['Date', val(ctx, 'date')]],
          [
            ['Interest', rate > 0 ? [{ text: `${trim(v.rate)}% per year`, field: 'rate' }] : ctx.has('principal') ? [{ text: 'None', field: 'rate' }] : val(ctx, 'rate', 'Rate')],
            plan === 'monthly' ? ['Payments', loan ? [{ text: `${count} x ${usd(loan.pay)}`, field: 'count' }] : [{ text: `${count} monthly`, field: 'count' }]] : plan === 'once' ? ['Maturity', val(ctx, 'maturity')] : ['Payable', [{ text: 'On demand', field: 'plan' }]],
          ] as Pair[],
        ]),
      ]),
      table('parties', ['Borrower', 'Lender'], [[stack(ctx, 'borrower', 'borrowerAddr'), stack(ctx, 'lender', 'lenderAddr')]], { widths: [50, 50], top: true }),
      ...art('promise', 'Promise to pay', 'For value received, the Borrower promises to pay the Lender the principal amount of {{principal|amount}}, with interest as stated in this Note.'),
      ...art('interest', 'Interest', rate > 0 || !ctx.has('principal') ? 'Interest accrues on the unpaid principal at {{rate|rate}}% per year from the date of this Note until it is paid in full. If this rate is higher than the law allows, it is reduced to the highest lawful rate.' : 'This Note does not bear interest.'),
      ...art('repay', 'Repayment', `${repay}${ctx.has('payTo') ? ' Payments are made as follows: {{payTo}}.' : ''}`),
      ...art('prepay', 'Prepayment', 'The Borrower may prepay all or part of this Note at any time without penalty. Prepayments are applied first to accrued interest and then to principal.'),
      ...(num(v.lateFee) > 0 ? art('late', 'Late charge', 'If a payment is not received within {{graceDays|10}} days after it is due, the Borrower will pay a late charge of {{lateFee}} for that payment.') : []),
      ...art('default', 'Default', [
        `The Borrower is in default if a payment is more than ${ctx.has('graceDays') ? '{{graceDays}}' : '10'} days late, or if the Borrower files for bankruptcy or breaks any other promise in this Note.`,
        'After a default, the Lender may, by written notice, declare the entire unpaid balance due immediately.',
        'The Borrower will pay the reasonable costs of collection, including attorney fees, to the extent the law allows.',
      ]),
      ...art('security', 'Security', ctx.has('collateral') ? 'This Note is secured by the following property: {{collateral}}. The Borrower will sign any security agreement or lien document needed to protect the Lender\'s interest.' : 'This Note is unsecured.'),
      ...(ctx.has('cosigner') ? art('cosign', 'Co-signer', '{{cosigner}} is jointly and severally liable with the Borrower for all amounts due under this Note.') : []),
      ...art('general', 'General terms', 'The Borrower waives presentment, demand (except as stated above) and notice of dishonor. A delay by the Lender in using a right is not a waiver of it. Changes to this Note must be in writing and signed by both parties.'),
      { id: 'law', type: 'paragraph', runs: [{ text: 'This Note is governed by the laws of the State of ' }, governingState(ctx), { text: '.' }] },
      signature(ctx, null, [
        { title: 'BORROWER', lines: [['Name', 'borrower'], ['Date', '']] },
        ...(ctx.has('cosigner') ? [{ title: 'CO-SIGNER', lines: [['Name', 'cosigner'], ['Date', '']] as Array<[string, string]> }] : [{ title: 'LENDER', lines: [['Name', 'lender'], ['Date', '']] as Array<[string, string]> }]),
      ]),
      ...(sched.length
        ? [
            pageBreak('ex-p'),
            clause('ex-h', 'Exhibit A. Payment Schedule'),
            table(
              'schedule',
              ['No.', 'Due date', 'Principal', 'Interest', 'Payment', 'Balance'],
              sched.map((r) => [String(r.no), day(r.date), usd(r.principal), usd(r.interest), usd(r.payment), usd(r.left)]),
              { widths: [8, 20, 18, 18, 18, 18], align: ['center', 'center', 'right', 'right', 'right', 'right'], foot: [{ label: `Total paid (interest ${usd(cents(sched.reduce((a, r) => a + r.interest, 0)))})`, at: 4, value: [{ text: usd(cents(sched.reduce((a, r) => a + r.payment, 0))), bold: true }] }] }
            ),
          ]
        : []),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const rate = num(v.rate);
    const cap = USURY[regionOf(v)];
    if (cap && rate > cap) issues.push({ level: 'warning', field: 'rate', message: `${usState(regionOf(v))?.name} generally limits interest on private loans to ${cap}% per year. Exceptions depend on the lender and the type of loan` });
    if (!cap && rate > 10) issues.push({ level: 'info', field: 'rate', message: 'Check your state\'s interest limit (usury law) for private loans' });
    if (num(v.principal) > 10000 && rate === 0) issues.push({ level: 'info', field: 'rate', message: 'For loans over $10,000 at no or low interest, the IRS may treat unpaid interest as income or a gift. Compare the IRS applicable federal rate (AFR)' });
    if ((v.plan ?? 'monthly') === 'monthly' && !trim(v.firstDate)) issues.push({ level: 'warning', field: 'firstDate', message: 'Enter the first payment date to complete the schedule' });
    if ((v.plan ?? 'monthly') === 'monthly' && num(v.count) > SCHEDULE_MAX) issues.push({ level: 'info', field: 'count', message: `The payment schedule is printed for up to ${SCHEDULE_MAX} payments. The monthly amount is still calculated` });
    if (v.plan === 'once' && !trim(v.maturity)) issues.push({ level: 'error', field: 'maturity', message: 'Enter the maturity date' });
    if (v.plan === 'once' && trim(v.maturity) && trim(v.date) && trim(v.maturity) < trim(v.date)) issues.push({ level: 'error', field: 'maturity', message: 'The maturity date is before the date of the note' });
    return issues;
  },
};

export const US4 = [usWarning, usPerformanceReview, usPromissoryNote];

/* ── 예시 값(가상 인물과 회사) ───────────────────── */

export const US4_SAMPLES: Record<string, Values> = {
  'us-employee-warning': {
    company: 'Northwind Labs, Inc.', employee: 'Chris Morgan', position: 'Warehouse Associate', dept: 'Fulfillment', manager: 'Dana Ortiz',
    date: '2026-12-22', level: 'written', violation: 'attendance', when: 'December 14, 17 and 21, 2026', where: 'Main warehouse',
    description: 'Arrived 25 to 40 minutes after the 8:00 AM shift start on three days in one week without calling the shift lead. The packing line started late on December 17 and 21.',
    policy: 'Attendance policy, section 3.2 (call-in at least 30 minutes before the shift)',
    prior: [{ date: '2026-11-09', level: 'Verbal', reason: 'Two late arrivals without notice' }],
    improve: 'Clock in by 8:00 AM on every scheduled shift\nCall the shift lead at least 30 minutes before the shift if delayed', review: '2027-01-22',
    comments: 'My bus route changed in December. I will take the earlier bus from now on.',
  },
  'us-performance-review': {
    company: 'Northwind Labs, Inc.', employee: 'Jordan Lee', position: 'Senior Accountant', dept: 'Finance', reviewer: 'Priya Shah', period: 'July 1 to December 31, 2026', date: '2026-12-22',
    ratings: [
      { area: 'Quality of work', score: '5', comment: 'No material corrections in six month-end closes' },
      { area: 'Productivity', score: '4', comment: 'Shortened the monthly close from 8 days to 5' },
      { area: 'Job knowledge', score: '4', comment: 'Led the move to the new lease accounting rules' },
      { area: 'Communication', score: '3', comment: 'Clear reports; share delays with the sales team earlier' },
      { area: 'Teamwork', score: '4', comment: 'Trained two new hires on vendor payments' },
      { area: 'Reliability', score: '4', comment: 'Met every filing deadline' },
    ],
    strengths: 'Accurate work under tight deadlines\nWrites process notes the whole team uses', growth: 'Raise schedule risks at the weekly meeting, before they affect other teams',
    goals: [
      { goal: 'Automate bank reconciliation', measure: '80% of entries matched automatically', due: '2027-03-31' },
      { goal: 'Prepare the 2026 audit file', measure: 'All requests answered in 2 business days', due: '2027-04-15' },
    ],
    comments: 'I would like to take the CPA ethics course in the first quarter.',
  },
  'us-promissory-note': {
    principal: '12000', date: '2026-12-22', rate: '6', plan: 'monthly', count: '12', firstDate: '2027-01-31', payTo: 'bank transfer to the account the Lender names in writing', graceDays: '10', lateFee: '25',
    borrower: 'Maria Lopez', borrowerAddr: '77 Grove Avenue\nOakland, CA 94611', lender: 'Daniel Kim', lenderAddr: '1840 Mission Street\nSan Francisco, CA 94103',
  },
};
