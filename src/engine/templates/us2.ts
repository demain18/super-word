/**
 * 미국 양식 2차(11종). 문서는 영어, 기본 설명은 한국어(text.en, text.ja에 번역).
 * 주 선택(ctx.region)은 준거법, 초과근무, 독립계약자 판정 안내에 쓴다.
 */
import type { Block, Inline, Issue, ItemRow, KvRow, TemplateDef, Values } from '../types';
import { parseNumber } from '../format';
import { OTHER_STATE, REGION_KEY, usState } from '../regions';
import { F, barRow, bodyCell, bullets, callout, clause, col, form, formGroup, itemsTable, kvRows, lines, note, para, section, signature, stack, table, textOf, title } from './kit';
import { governingState, lineTotal, regionOf, usd } from './us';
import { exemptIssue, low } from './us-law';

const trim = (s: unknown) => String(s ?? '').trim();
type Ctx = Parameters<TemplateDef['build']>[0];
const val = (ctx: Ctx, id: string): Inline[] => [ctx.v(id)];
const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => trim(x)));
const num = (s: unknown) => parseNumber(String(s ?? ''));
const money = (n: number): Inline[] => [{ text: usd(n) }];
const listOr = (ctx: Ctx, id: string, field: string): Block => (ctx.has(field) ? lines(ctx, id, field) : textOf(ctx, id, field));
const opt = (ctx: Ctx, field: string, blocks: () => Block[]): Block[] => (ctx.has(field) ? blocks() : []);
const kvIf = (ctx: Ctx, label: string, field: string): Array<[string, Inline[]]> => (ctx.has(field) ? [[label, val(ctx, field)]] : []);

const LINE_COLS = [col('desc', 'Description', 'text', { width: 50, required: true }), col('qty', 'Qty', 'number', { width: 12 }), col('rate', 'Rate', 'money', { width: 18 })];
const amountExtra = [{ label: 'Amount', width: 20, value: (r: ItemRow) => (Number.isFinite(lineTotal(r)) ? usd(lineTotal(r)) : '') }];

/** 소계, 할인, 세금, 배송비를 더한 합계 */
function usTotals(rows: ItemRow[], v: Values, extra: { shipping?: number } = {}) {
  const subtotal = rows.reduce((a, r) => a + (Number.isFinite(lineTotal(r)) ? lineTotal(r) : 0), 0);
  const rate = num(v.taxRate);
  const tax = Number.isFinite(rate) && rate > 0 ? Math.round(subtotal * rate) / 100 : 0;
  const shipping = extra.shipping && extra.shipping > 0 ? extra.shipping : 0;
  const total = Math.round((subtotal + tax + shipping) * 100) / 100;
  const foot: KvRow[] = [
    { label: 'Subtotal', value: money(subtotal) },
    ...(tax > 0 ? [{ label: `Sales tax (${rate}%)`, value: money(tax) }] : []),
    ...(shipping > 0 ? [{ label: 'Shipping', value: money(shipping) }] : []),
  ];
  return { subtotal, tax, shipping, total, foot };
}

function taxIssue(v: Values): Issue[] {
  const issues: Issue[] = [];
  const r = num(v.taxRate);
  if (Number.isFinite(r) && (r < 0 || r > 15)) issues.push({ level: 'warning', field: 'taxRate', message: 'Sales tax should be between 0% and 15%' });
  const st = usState(regionOf(v));
  if (!trim(v.taxRate) && st) issues.push({ level: 'info', field: 'taxRate', message: `The ${st.name} base sales tax rate is ${st.salesTax}%. County and city rates may apply, and services are often exempt` });
  return issues;
}

/* ══════════════════════════════════════════════
 * 1. Estimate
 * ══════════════════════════════════════════════ */

export const usEstimate: TemplateDef = {
  id: 'us-estimate',
  name: 'Estimate',
  category: 'trade',
  layout: 'form',
  parts: ['Estimate number, date and expiry', 'From and prepared for', 'Line items with totals', 'Terms and notes', 'Customer acceptance'],
  country: 'US',
  locale: 'en',
  summary: '미국 고객에게 보내는 영문 견적서. 품목별 금액과 판매세, 유효기한, 고객 승인 서명란',
  about: ['수량 × 단가로 금액, 판매세, 합계를 자동 계산', '유효기한이 견적일보다 빠르면 알려 줘요', '고객이 서명하면 바로 계약 근거가 되는 승인란 포함'],
  text: {
    en: { summary: 'Estimate with line items, sales tax, validity date and a customer acceptance block', about: ['Amounts, sales tax and total are calculated for you', 'Warns when the estimate expires before it is issued', 'Includes an acceptance block for the customer to sign'] },
    ja: { summary: 'アメリカの顧客向け英文見積書。明細、売上税、有効期限、顧客の承認署名欄', about: ['数量 × 単価で金額、売上税、合計を自動計算', '有効期限が見積日より前ならお知らせ', '顧客が署名する承認欄つき'] },
  },
  risk: 'low',
  fields: [
    F.text('estimateNo', 'Estimate No.', { required: true, group: 'Details', placeholder: 'EST-2041' }),
    F.date('date', 'Date', { required: true, group: 'Details' }),
    F.date('validUntil', 'Valid until', { group: 'Details' }),
    F.text('project', 'Project', { group: 'Details', placeholder: 'Office network upgrade' }),
    F.text('fromName', 'From (your business)', { required: true, group: 'From' }),
    F.area('fromAddr', 'Address', { group: 'From' }),
    F.text('fromContact', 'Email or phone', { group: 'From' }),
    F.text('toName', 'Customer', { required: true, group: 'Customer' }),
    F.area('toAddr', 'Customer address', { group: 'Customer' }),
    F.items('items', 'Line items', LINE_COLS, { required: true, group: 'Line items', emptyRows: 4 }),
    F.num('taxRate', 'Sales tax (%)', { group: 'Line items' }),
    F.area('terms', 'Terms', { group: 'Terms', placeholder: '50% deposit to schedule the work, balance due on completion\nPrices exclude permits and after-hours work' }),
    F.area('notes', 'Notes', { group: 'Terms' }),
  ],
  build(ctx) {
    const t = usTotals(ctx.items('items'), ctx.values);
    return [
      title('ESTIMATE'),
      kvRows('meta', [['Estimate No.', val(ctx, 'estimateNo')], ['Date', val(ctx, 'date')], ['Project', val(ctx, 'project')], ['Valid until', val(ctx, 'validUntil')]]),
      table('parties', ['From', 'Prepared for'], [[stack(ctx, 'fromName', 'fromAddr', 'fromContact'), stack(ctx, 'toName', 'toAddr')]], { widths: [50, 50], top: true }),
      itemsTable(ctx, 'items', 'items', { fill: true, foot: [...t.foot, { label: 'Estimated total', value: [{ text: usd(t.total), bold: true }] }], extra: amountExtra }),
      form('terms', [formGroup('', [[bodyCell(ctx, 'Terms', 'terms')], ...(ctx.has('notes') ? [[bodyCell(ctx, 'Notes', 'notes', undefined, '')]] : [])])]),
      note(ctx, 'basis', 'Changes in scope may change the price and will be agreed in writing before work proceeds.'),
      para(ctx, 'accept', '{{toName|The customer}} accepts this estimate and authorizes the work to begin under these terms.'),
      signature(ctx, null, [{ title: 'ACCEPTED BY', lines: [['Name, title', ''], ['Date', '']] }]),
    ];
  },
  validate(v) {
    const issues = taxIssue(v);
    if (trim(v.date) && trim(v.validUntil) && trim(v.validUntil) < trim(v.date)) issues.push({ level: 'error', field: 'validUntil', message: 'The estimate expires before its date' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 2. Purchase Order
 * ══════════════════════════════════════════════ */

export const usPurchaseOrder: TemplateDef = {
  id: 'us-purchase-order',
  name: 'Purchase Order',
  category: 'trade',
  layout: 'form',
  parts: ['PO number, dates and shipping', 'Buyer, vendor and ship to', 'Items with totals', 'Special instructions', 'Authorized signature'],
  country: 'US',
  locale: 'en',
  summary: '미국 공급업체에 보내는 영문 발주서. 배송지, 배송 방법, 지급 조건과 품목, 세금, 배송비 합계',
  about: ['Vendor, Ship to를 나눠 적는 미국식 구성', '소계, 판매세, 배송비, 합계를 자동 계산', '납기가 발주일보다 빠르면 알려 줘요'],
  text: {
    en: { summary: 'Purchase order with vendor and ship-to blocks, shipping method, terms, tax and shipping totals', about: ['Separate vendor and ship-to blocks', 'Subtotal, sales tax, shipping and total calculated', 'Warns when delivery is before the order date'] },
    ja: { summary: 'アメリカの仕入先向け英文発注書。納品先、配送方法、支払条件、税と送料を含む合計', about: ['VendorとShip toを分けた米国式', '小計、売上税、送料、合計を自動計算', '納期が発注日より前ならお知らせ'] },
  },
  risk: 'low',
  fields: [
    F.text('poNo', 'PO No.', { required: true, group: 'Order', placeholder: 'PO-7781' }),
    F.date('date', 'Order date', { required: true, group: 'Order' }),
    F.date('deliveryDate', 'Deliver by', { group: 'Order' }),
    F.text('shipVia', 'Ship via', { group: 'Order', placeholder: 'UPS Ground' }),
    F.select('terms', 'Payment terms', [['Net 30', 'Net 30'], ['Net 15', 'Net 15'], ['Net 60', 'Net 60'], ['Due on receipt', 'Due on receipt']], { group: 'Order' }),
    F.text('buyerName', 'Buyer (your company)', { required: true, group: 'Buyer' }),
    F.area('buyerAddr', 'Buyer address', { group: 'Buyer' }),
    F.text('buyerContact', 'Contact', { group: 'Buyer', placeholder: 'Jane Park, purchasing@saebyeok.example' }),
    F.text('vendorName', 'Vendor', { required: true, group: 'Vendor' }),
    F.area('vendorAddr', 'Vendor address', { group: 'Vendor' }),
    F.area('shipTo', 'Ship to', { group: 'Vendor', placeholder: 'Same as buyer address' }),
    F.items('items', 'Items', [col('sku', 'Item #', 'text', { width: 14 }), ...LINE_COLS.map((c) => (c.id === 'desc' ? { ...c, width: 38 } : c))], { required: true, group: 'Items', emptyRows: 5 }),
    F.num('taxRate', 'Sales tax (%)', { group: 'Items', hint: 'Leave blank if the purchase is for resale or tax-exempt' }),
    F.money('shipping', 'Shipping', { group: 'Items' }),
    F.area('instructions', 'Special instructions', { group: 'Other', placeholder: 'Reference the PO number on all invoices and packing slips' }),
    F.text('approver', 'Authorized by', { group: 'Other', placeholder: 'Name, Title' }),
  ],
  build(ctx) {
    const t = usTotals(ctx.items('items'), ctx.values, { shipping: num(ctx.values.shipping) });
    const shipTo = ctx.has('shipTo') || !ctx.has('buyerName') ? val(ctx, 'shipTo') : [{ text: 'Same as buyer' }];
    return [
      title('PURCHASE ORDER'),
      kvRows('meta', [['PO No.', val(ctx, 'poNo')], ['Order date', val(ctx, 'date')], ['Deliver by', val(ctx, 'deliveryDate')], ['Ship via', val(ctx, 'shipVia')], ['Payment terms', val(ctx, 'terms')]]),
      table('parties', ['Buyer', 'Vendor', 'Ship to'], [[stack(ctx, 'buyerName', 'buyerAddr', 'buyerContact'), stack(ctx, 'vendorName', 'vendorAddr'), shipTo]], { widths: [36, 32, 32], top: true }),
      itemsTable(ctx, 'items', 'items', { fill: true, foot: [...t.foot, { label: 'Total', value: [{ text: usd(t.total), bold: true }] }], extra: amountExtra }),
      ...opt(ctx, 'instructions', () => [form('instructions', [formGroup('', [[bodyCell(ctx, 'Special\ninstructions', 'instructions')]])])]),
      note(ctx, 'po', 'Please confirm within two business days and show the PO number on all invoices and packing slips.'),
      signature(ctx, null, [{ title: 'AUTHORIZED BY', self: true, lines: [['Name, title', 'approver'], ['Date', '']] }]),
    ];
  },
  validate(v) {
    const issues = taxIssue(v);
    if (trim(v.date) && trim(v.deliveryDate) && trim(v.deliveryDate) < trim(v.date)) issues.push({ level: 'error', field: 'deliveryDate', message: 'Delivery date is before the order date' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 3. Receipt
 * ══════════════════════════════════════════════ */

export const usReceipt: TemplateDef = {
  id: 'us-receipt',
  name: 'Payment Receipt',
  category: 'trade',
  layout: 'form',
  parts: ['Receipt number and payment method', 'Received by and received from', 'Amount received', 'Items paid for', 'Signature'],
  country: 'US',
  locale: 'en',
  summary: '결제를 받았다는 영문 영수증. 결제 수단과 참조 번호, 품목별 금액과 받은 금액',
  about: ['결제 수단(카드, ACH, 수표, 현금)과 참조 번호 표기', '품목 합계와 판매세로 받은 금액을 자동 계산', '카드 번호는 끝 4자리만 적도록 안내해요'],
  text: {
    en: { summary: 'Payment receipt with method, reference number, line items and amount received', about: ['Shows the payment method and reference', 'Amount received is calculated from items and tax', 'Reminds you to show only the last four card digits'] },
    ja: { summary: '支払いを受けたことを示す英文領収書。支払方法、参照番号、明細と受領額', about: ['カード、ACH、小切手、現金と参照番号を記載', '明細と売上税から受領額を自動計算', 'カード番号は下4桁だけ記載するよう案内'] },
  },
  risk: 'low',
  fields: [
    F.text('receiptNo', 'Receipt No.', { required: true, group: 'Receipt', placeholder: 'R-30518' }),
    F.date('date', 'Payment date', { required: true, group: 'Receipt' }),
    F.select('method', 'Payment method', [['Credit card', 'Credit card'], ['ACH transfer', 'ACH transfer'], ['Check', 'Check'], ['Cash', 'Cash'], ['Other', 'Other']], { group: 'Receipt' }),
    F.text('reference', 'Reference', { group: 'Receipt', placeholder: 'Visa ending 4242, or check #1043' }),
    F.text('fromName', 'Received by (business)', { required: true, group: 'Business' }),
    F.area('fromAddr', 'Address', { group: 'Business' }),
    F.text('toName', 'Received from', { required: true, group: 'Customer' }),
    F.items('items', 'Items', LINE_COLS, { required: true, group: 'Items', emptyRows: 3 }),
    F.num('taxRate', 'Sales tax (%)', { group: 'Items' }),
    F.text('invoiceRef', 'For invoice', { group: 'Other', placeholder: 'INV-1042' }),
  ],
  build(ctx) {
    const t = usTotals(ctx.items('items'), ctx.values);
    return [
      title('RECEIPT'),
      kvRows('meta', [['Receipt No.', val(ctx, 'receiptNo')], ['Payment date', val(ctx, 'date')], ['Payment method', val(ctx, 'method')], ['Reference', val(ctx, 'reference')], ...kvIf(ctx, 'For invoice', 'invoiceRef')]),
      table('parties', ['Received from', 'Received by'], [[stack(ctx, 'toName'), stack(ctx, 'fromName', 'fromAddr')]], { widths: [50, 50], top: true }),
      { ...callout('paid', 'Amount received', t.total > 0 ? [{ text: usd(t.total), bold: true }] : [{ text: '[Calculated from items]', placeholder: true }]), join: true } as Block,
      itemsTable(ctx, 'items', 'items', { fill: true, foot: [...t.foot, { label: 'Total paid', value: [{ text: usd(t.total), bold: true }] }], extra: amountExtra }),
      para(ctx, 'thanks', 'Paid in full. Thank you for your payment.'),
      signature(ctx, null, [{ title: 'RECEIVED BY', self: true, lines: [['Name', ''], ['Date', '']] }]),
    ];
  },
  validate(v) {
    const issues = taxIssue(v);
    if (/\d{8,}/.test(trim(v.reference).replace(/[\s-]/g, ''))) issues.push({ level: 'warning', field: 'reference', message: 'Show only the last four digits of a card or account number' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 4. Offer Letter
 * ══════════════════════════════════════════════ */

export const usOfferLetter: TemplateDef = {
  id: 'us-offer-letter',
  name: 'Offer Letter',
  category: 'hr',
  country: 'US',
  locale: 'en',
  summary: '미국 채용 제안서. 직무, 시작일, 급여와 FLSA 분류, 복리후생, at-will 고지와 I-9 안내',
  about: ['Exempt, Non-exempt 분류와 급여 지급 주기를 명시', '연방과 주의 면제직 급여 기준에 못 미치면 알려 줘요', '몬태나처럼 at-will이 다른 주는 따로 안내', '채용 조건(신원 조회, I-9)과 회신 기한 포함'],
  text: {
    en: { summary: 'Job offer letter with role, start date, pay and FLSA status, benefits, at-will statement and I-9 notice', about: ['States exempt or non-exempt status and pay frequency', 'Warns when an exempt salary is below the federal or state level', 'Flags states such as Montana where at-will differs', 'Includes contingencies and a reply-by date'] },
    ja: { summary: 'アメリカの採用通知書。職務、開始日、給与とFLSA区分、福利厚生、at-will条項、I-9案内', about: ['Exempt/Non-exemptの区分と支払周期を明記', '連邦や州の免除給与基準を下回るとお知らせ', 'モンタナなどat-willが異なる州を案内', '採用条件と回答期限つき'] },
  },
  risk: 'high',
  fields: [
    F.text('company', 'Company', { required: true, group: 'Company' }),
    F.area('companyAddr', 'Company address', { group: 'Company' }),
    F.date('date', 'Letter date', { required: true, group: 'Company' }),
    F.text('signer', 'Signed by', { required: true, group: 'Company', placeholder: 'Jane Park, CEO' }),
    F.text('candidate', 'Candidate', { required: true, group: 'Candidate' }),
    F.area('candidateAddr', 'Candidate address', { group: 'Candidate' }),
    F.text('position', 'Job title', { required: true, group: 'Role' }),
    F.text('manager', 'Reports to', { group: 'Role' }),
    F.date('startDate', 'Start date', { required: true, group: 'Role' }),
    F.text('location', 'Work location', { group: 'Role', placeholder: 'San Francisco office, hybrid (3 days on site)' }),
    F.select('classification', 'Classification', [['Full-time, exempt', 'Full-time, exempt'], ['Full-time, non-exempt', 'Full-time, non-exempt'], ['Part-time, non-exempt', 'Part-time, non-exempt']], { group: 'Pay' }),
    F.money('pay', 'Pay', { required: true, group: 'Pay' }),
    F.select('payUnit', 'Per', [['year', 'Year'], ['hour', 'Hour']], { group: 'Pay' }),
    F.select('payFrequency', 'Paid', [['biweekly', 'Biweekly'], ['semi-monthly', 'Semi-monthly'], ['monthly', 'Monthly'], ['weekly', 'Weekly']], { group: 'Pay' }),
    F.area('extraComp', 'Bonus or equity', { group: 'Pay', placeholder: 'Sign-on bonus of $5,000, payable with your first paycheck' }),
    F.area('benefits', 'Benefits', { group: 'Benefits', placeholder: 'Medical, dental and vision coverage starting on your first day\n401(k) with 4% company match\n15 days of PTO plus company holidays' }),
    F.area('contingencies', 'Contingencies', { group: 'Conditions', placeholder: 'Satisfactory background check\nSigning the company Confidential Information and Invention Assignment Agreement' }),
    F.date('respondBy', 'Reply by', { group: 'Conditions' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const hourly = v.payUnit === 'hour';
    const mt = regionOf(v) === 'MT';
    return [
      { id: 'head', type: 'paragraph', runs: stack(ctx, 'company', 'companyAddr') },
      para(ctx, 'date', '{{date|Date}}'),
      para(ctx, 'to', '{{candidate|Candidate}}\n{{candidateAddr|Address}}'),
      para(ctx, 'dear', 'Dear {{candidate|Candidate}},'),
      para(ctx, 'open', 'We are pleased to offer you the position of {{position|Job title}} at {{company|the Company}}, reporting to {{manager|your manager}}. Your anticipated start date is {{startDate|the start date}}, and you will work at {{location|our office}}.'),
      clause('pay-h', 'Compensation'),
      {
        id: 'pay',
        type: 'paragraph',
        runs: [
          { text: 'This is a ' },
          low(ctx.v('classification', 'full-time, exempt')),
          { text: ` position. You will be paid ` },
          ctx.v('pay', 'pay'),
          { text: hourly ? ' per hour' : ' per year' },
          { text: ', less applicable withholdings, paid ' },
          low(ctx.v('payFrequency', 'biweekly')),
          { text: hourly || /non-exempt/.test(ctx.s('classification')) ? ' in accordance with the Company\'s payroll schedule. You will be eligible for overtime pay as required by law.' : ' in accordance with the Company\'s payroll schedule.' },
        ],
      },
      ...opt(ctx, 'extraComp', () => [lines(ctx, 'extra', 'extraComp')]),
      ...opt(ctx, 'benefits', () => [clause('ben-h', 'Benefits'), lines(ctx, 'benefits', 'benefits'), note(ctx, 'ben-n', 'Benefits are governed by the terms of the applicable plans, which the Company may change from time to time.')]),
      clause('cond-h', 'Conditions of employment'),
      bullets(ctx, 'cond', [
        ...(ctx.has('contingencies') ? ctx.s('contingencies').split('\n').map((s) => s.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean) : []),
        'Providing documents that establish your identity and authorization to work in the United States, as required for Form I-9, within three business days of your start date.',
      ]),
      clause('atwill-h', 'At-will employment'),
      para(
        ctx,
        'atwill',
        mt
          ? 'Your employment is subject to the Montana Wrongful Discharge from Employment Act. After any probationary period, employment may be ended only as that law allows.'
          : 'Your employment with the Company is "at will." Either you or the Company may end the employment relationship at any time, with or without cause or notice. This letter is not a contract for any specific period of employment.'
      ),
      para(ctx, 'close', 'This letter is the complete offer and supersedes any prior discussions. To accept, please sign and return it by {{respondBy|the reply date}}. We are excited to have you on the team.\n\nSincerely,'),
      { ...signature(ctx, null, [{ title: '', self: true, lines: [['', 'signer'], ['', 'company']] }]), gaps: [0, 1] } as Block,
      // 수락 문장이 서명과 함께 넘어가서 둘째 쪽에 서명만 남지 않는다
      para(ctx, 'accept', 'By signing below, I accept this offer on the terms stated in this letter.'),
      { ...signature(ctx, null, [{ title: 'ACCEPTED AND AGREED', lines: [['Name', 'candidate'], ['Date', '']] }]), id: 'accept-sign' },
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const pay = num(v.pay);
    const exempt = trim(v.classification || 'Full-time, exempt').endsWith(', exempt');
    if (exempt && v.payUnit === 'hour') issues.push({ level: 'warning', field: 'payUnit', message: 'Exempt employees are usually paid a salary, not an hourly rate' });
    if (exempt && v.payUnit !== 'hour') issues.push(...exemptIssue(regionOf(v), pay));
    if (v.payUnit === 'hour' && Number.isFinite(pay) && pay > 0 && pay < 7.25) issues.push({ level: 'error', field: 'pay', message: 'Below the federal minimum wage of $7.25 per hour' });
    if (regionOf(v) === 'MT') issues.push({ level: 'info', message: 'Montana is not an at-will state after the probationary period, so the letter uses Montana language' });
    if (trim(v.date) && trim(v.startDate) && trim(v.startDate) < trim(v.date)) issues.push({ level: 'warning', field: 'startDate', message: 'Start date is before the letter date' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 5. Independent Contractor Agreement
 * ══════════════════════════════════════════════ */

const ABC_STATES = ['CA', 'MA', 'NJ'];

export const usContractor: TemplateDef = {
  id: 'us-contractor-agreement',
  name: 'Independent Contractor Agreement',
  category: 'hr',
  country: 'US',
  locale: 'en',
  summary: '미국 프리랜서 업무 위탁 계약서. 업무 범위와 대금, 독립계약자 지위, 지식재산권 양도, 비밀유지, 해지 조항',
  about: ['고정 금액과 시간당 대금 중 선택', '성과물 지식재산권은 회사에 양도(work made for hire)', '캘리포니아 등 ABC 테스트 주는 오분류 위험을 안내해요', '첫 지급 전에 W-9를 받도록 알려 줘요'],
  text: {
    en: { summary: 'Independent contractor agreement with scope, fees, contractor status, IP assignment, confidentiality and termination', about: ['Fixed fee or hourly rate', 'Work product is assigned to the client', 'Flags ABC-test states such as California', 'Reminds you to collect Form W-9 before paying'] },
    ja: { summary: 'アメリカのフリーランス業務委託契約書。業務範囲、報酬、独立請負人の地位、知財譲渡、秘密保持、解除', about: ['固定報酬と時間単価から選択', '成果物の知的財産は委託者へ譲渡', 'カリフォルニアなどABCテストの州は誤分類リスクを案内', '初回支払い前にW-9の取得を案内'] },
  },
  risk: 'high',
  fields: [
    F.date('effective', 'Effective date', { required: true, group: 'Agreement' }),
    F.date('endDate', 'End date', { group: 'Agreement', hint: 'Leave blank to continue until the services are complete' }),
    F.text('client', 'Client (legal name)', { required: true, group: 'Parties' }),
    F.text('clientAddr', 'Client address', { group: 'Parties' }),
    F.text('clientSigner', 'Client signer', { group: 'Parties', placeholder: 'Name, Title' }),
    F.text('contractor', 'Contractor (legal name)', { required: true, group: 'Parties' }),
    F.text('contractorAddr', 'Contractor address', { group: 'Parties' }),
    F.area('services', 'Services', { required: true, group: 'Scope', placeholder: 'Design and build a marketing website of up to 10 pages' }),
    F.area('deliverables', 'Deliverables and schedule', { group: 'Scope', placeholder: 'Wireframes by Jan 15\nFinal site by Feb 28' }),
    F.select('feeType', 'Fee type', [['fixed', 'Fixed fee'], ['hourly', 'Hourly']], { group: 'Fees' }),
    F.money('fee', 'Amount', { required: true, group: 'Fees' }),
    F.num('netDays', 'Pay invoices within (days)', { group: 'Fees', default: '30' }),
    F.text('venue', 'Courts located in', { group: 'Governing law', placeholder: 'San Francisco County' }),
    F.text('otherState', 'Governing law state', { group: 'Governing law', hint: 'Used only when "Other state" is selected at the top', showIf: (v) => !usState(regionOf(v)) }),
  ],
  build(ctx) {
    const hourly = ctx.values.feeType === 'hourly';
    let n = 0;
    const art = (h: string, body: string | string[]): Block[] => {
      n += 1;
      return [clause(`a-${n}`, `${n}. ${h}`), Array.isArray(body) ? bullets(ctx, `a-${n}-b`, body, true) : para(ctx, `a-${n}-b`, body)];
    };
    return [
      title('INDEPENDENT CONTRACTOR AGREEMENT'),
      para(ctx, 'intro', 'This Independent Contractor Agreement (the "Agreement") is made as of {{effective|Effective Date}} between {{client|Client}}, located at {{clientAddr|address}} ("Client"), and {{contractor|Contractor}}, located at {{contractorAddr|address}} ("Contractor").'),
      ...art('Services', 'Contractor will perform the following services (the "Services"): {{services}}'),
      ...opt(ctx, 'deliverables', () => [lines(ctx, 'deliv', 'deliverables')]),
      ...art(
        'Compensation',
        hourly
          ? 'Client will pay Contractor {{fee|the rate}} per hour for time spent performing the Services. Contractor will invoice monthly with a summary of hours, and Client will pay each undisputed invoice within {{netDays|30}} days of receipt.'
          : 'Client will pay Contractor a fixed fee of {{fee|the fee}} for the Services. Contractor will invoice on completion of each deliverable, and Client will pay each undisputed invoice within {{netDays|30}} days of receipt.'
      ),
      ...art('Expenses', 'Contractor is responsible for its own expenses. Client will reimburse only expenses it approves in writing in advance.'),
      ...art('Independent Contractor Relationship', [
        'Contractor is an independent contractor and not an employee, partner or agent of Client.',
        'Contractor controls the manner, means and hours of performing the Services and provides its own tools and equipment.',
        'Contractor is responsible for all taxes on amounts paid under this Agreement. Client will not withhold taxes and will report payments on Form 1099-NEC where required.',
        'Contractor is not eligible for Client\'s employee benefits and may perform services for others.',
      ]),
      ...art('Intellectual Property', 'All work product Contractor creates for Client under this Agreement is a "work made for hire" to the extent permitted by law. To the extent it is not, Contractor assigns to Client all right, title and interest in it upon payment. Contractor keeps ownership of its pre-existing tools and know-how and grants Client a perpetual license to use any of them included in the work product.'),
      ...art('Confidentiality', 'Contractor will keep Client\'s non-public information confidential, use it only to perform the Services, and return or destroy it when this Agreement ends.'),
      ...art('Term and Termination', 'This Agreement begins on the Effective Date and continues until {{endDate|the Services are complete}}. Either party may end it on 14 days\' written notice, or immediately if the other party materially breaches it and fails to cure within 7 days of notice. Client will pay for Services performed through the termination date.'),
      ...art('Warranties and Indemnity', 'Contractor will perform the Services in a professional manner and warrants that the work product will not knowingly infringe the rights of others. Each party will indemnify the other against third-party claims arising from its gross negligence or willful misconduct.'),
      ...art('Limitation of Liability', 'Except for breaches of confidentiality or indemnity obligations, neither party is liable for indirect or consequential damages, and each party\'s total liability is limited to the fees paid under this Agreement.'),
      clause(`a-${++n}`, `${n}. Governing Law`),
      {
        id: `a-${n}-b`,
        type: 'paragraph',
        runs: [{ text: 'This Agreement is governed by the laws of the State of ' }, governingState(ctx), { text: '. The parties consent to the jurisdiction of the courts located in ' }, ctx.v('venue', 'County, State'), { text: '.' }],
      },
      ...art('General', 'This Agreement is the entire agreement of the parties on its subject. It may be changed only in a signed writing, may be signed electronically and in counterparts, and may not be assigned by Contractor without Client\'s consent.'),
      signature(ctx, null, [
        { title: 'CLIENT', self: true, lines: [['Company', 'client'], ['Name, title', 'clientSigner'], ['Date', '']] },
        { title: 'CONTRACTOR', lines: [['Name', 'contractor'], ['Title', ''], ['Date', '']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const region = regionOf(v);
    if (!usState(region) && !trim(v.otherState)) issues.push({ level: 'error', field: 'otherState', message: region === OTHER_STATE ? 'Enter the governing law state' : 'Choose a state at the top right or enter the governing law state' });
    if (ABC_STATES.includes(region)) issues.push({ level: 'info', message: `${usState(region)?.name} uses the ABC test for contractor status. If the work is part of your usual business, the worker may legally be an employee` });
    issues.push({ level: 'info', message: 'Collect Form W-9 from the contractor before the first payment' });
    const d = num(v.netDays);
    if (Number.isFinite(d) && d > 60) issues.push({ level: 'warning', field: 'netDays', message: 'Payment terms over 60 days are unusual for contractors, and some states and cities require faster payment of freelancers' });
    if (trim(v.effective) && trim(v.endDate) && trim(v.endDate) < trim(v.effective)) issues.push({ level: 'error', field: 'endDate', message: 'End date is before the effective date' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 6. Expense Report
 * ══════════════════════════════════════════════ */

export const usExpenseReport: TemplateDef = {
  id: 'us-expense-report',
  name: 'Expense Report',
  category: 'report',
  layout: 'form',
  parts: ['Employee and reporting period', 'Expenses with totals and mileage', 'Certification', 'Employee and approver signatures'],
  country: 'US',
  locale: 'en',
  summary: '출장과 업무 경비를 청구하는 영문 경비 보고서. 품목별 경비, 마일리지, 선급금 차감 후 지급액',
  about: ['경비 합계 + 마일리지 − 선급금으로 지급액 계산', '마일리지는 그해 IRS 표준 단가를 넣어요', '숙박비와 $75 이상 경비는 영수증 첨부 안내'],
  text: {
    en: { summary: 'Expense report with itemized expenses, mileage, advances and the amount due to the employee', about: ['Expenses plus mileage minus advances', 'Use the IRS standard mileage rate for the year', 'Reminds you to attach receipts for lodging and items of $75 or more'] },
    ja: { summary: '出張や業務経費を精算する英文経費報告書。明細、走行距離、前払金控除後の支給額', about: ['経費合計 + 走行距離 − 前払金で支給額を計算', '走行距離はその年のIRS標準単価を入力', '宿泊費と$75以上は領収書添付を案内'] },
  },
  risk: 'low',
  fields: [
    F.text('employee', 'Employee', { required: true, group: 'Employee' }),
    F.text('employeeId', 'Employee ID', { group: 'Employee' }),
    F.text('dept', 'Department', { group: 'Employee' }),
    F.text('period', 'Period', { required: true, group: 'Report', placeholder: 'Dec 8 - Dec 12, 2026' }),
    F.text('purpose', 'Business purpose', { required: true, group: 'Report', placeholder: 'Client workshop in Austin, TX' }),
    F.items('items', 'Expenses', [col('date', 'Date', 'date', { width: 16 }), col('category', 'Category', 'text', { width: 18 }), col('desc', 'Description', 'text', { width: 44, required: true }), col('amount', 'Amount', 'money', { width: 22 })], { required: true, group: 'Expenses', emptyRows: 6 }),
    F.num('miles', 'Business miles', { group: 'Mileage' }),
    F.num('mileRate', 'Rate per mile ($)', { group: 'Mileage', hint: 'IRS standard mileage rate for the year' }),
    F.money('advance', 'Cash advance received', { group: 'Mileage' }),
    F.text('approver', 'Approver', { group: 'Approval', placeholder: 'Name, Title' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const expenses = ctx.items('items').reduce((a, r) => a + (Number.isFinite(num(r.amount)) ? num(r.amount) : 0), 0);
    const miles = num(v.miles);
    const rate = num(v.mileRate);
    const mileage = Number.isFinite(miles) && Number.isFinite(rate) ? Math.round(miles * rate * 100) / 100 : 0;
    const advance = Math.max(0, num(v.advance) || 0);
    const due = Math.round((expenses + mileage - advance) * 100) / 100;
    return [
      title('EXPENSE REPORT'),
      kvRows('meta', [['Employee', val(ctx, 'employee')], ['Employee ID', val(ctx, 'employeeId')], ['Department', val(ctx, 'dept')], ['Period', val(ctx, 'period')], ['Purpose', val(ctx, 'purpose')]]),
      itemsTable(ctx, 'items', 'items', {
        fill: true,
        foot: [
          { label: 'Total expenses', value: money(expenses) },
          ...(mileage > 0 ? [{ label: `Mileage (${miles} mi × $${rate})`, value: money(mileage) }] : []),
          ...(advance > 0 ? [{ label: 'Less cash advance', value: [{ text: `-${usd(advance)}` }] }] : []),
          { label: due < 0 ? 'Due to company' : 'Due to employee', value: [{ text: usd(Math.abs(due)), bold: true }] },
        ],
      }),
      note(ctx, 'receipts', 'Attach itemized receipts for all lodging and for any expense of $75 or more. Submit this report within 60 days of incurring the expenses.'),
      para(ctx, 'cert', 'I certify that these expenses were incurred for business purposes and have not been reimbursed from any other source.'),
      signature(ctx, null, [
        { title: 'EMPLOYEE', lines: [['Name', 'employee'], ['Date', '']] },
        { title: 'APPROVED BY', lines: [['Name, title', 'approver'], ['Date', '']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    if (trim(v.miles) && !trim(v.mileRate)) issues.push({ level: 'warning', field: 'mileRate', message: 'Enter the rate per mile to calculate mileage' });
    const r = num(v.mileRate);
    if (Number.isFinite(r) && (r <= 0 || r > 2)) issues.push({ level: 'warning', field: 'mileRate', message: 'The rate per mile is entered in dollars, for example 0.70' });
    rowsOf(v, 'items').forEach((row, i) => {
      if (num(row.amount) >= 75) issues.push({ level: 'info', field: 'items', message: `Row ${i + 1}: attach a receipt for expenses of $75 or more` });
    });
    return issues.slice(0, 6);
  },
};

/* ══════════════════════════════════════════════
 * 7. Timesheet
 * ══════════════════════════════════════════════ */

export const usTimesheet: TemplateDef = {
  id: 'us-timesheet',
  name: 'Weekly Timesheet',
  category: 'work',
  layout: 'form',
  parts: ['Employee and week', 'Daily hours with overtime', 'Certification', 'Employee and supervisor signatures'],
  country: 'US',
  locale: 'en',
  summary: '시간제 직원 주간 근무 기록표. 출퇴근, 휴게, 일별 시간을 적으면 정규와 초과근무(주 40시간 초과)를 나눠 계산',
  about: ['FLSA 기준 주 40시간 초과분을 초과근무로 계산', '시급을 넣으면 예상 급여(초과는 1.5배)', '캘리포니아는 하루 8시간 초과도 초과근무라고 안내'],
  text: {
    en: { summary: 'Weekly timesheet that splits regular and overtime hours over 40 a week', about: ['Overtime over 40 hours a week under the FLSA', 'Estimated pay with time and a half for overtime', 'Flags California daily overtime over 8 hours'] },
    ja: { summary: '時給従業員の週間勤務記録。出退勤と休憩を入れると通常と残業(週40時間超)を分けて計算', about: ['FLSAに基づき週40時間超を残業として計算', '時給を入れると残業1.5倍で見込み給与', 'カリフォルニアの1日8時間超の残業を案内'] },
  },
  risk: 'low',
  fields: [
    F.text('employee', 'Employee', { required: true, group: 'Employee' }),
    F.text('employeeId', 'Employee ID', { group: 'Employee' }),
    F.text('manager', 'Supervisor', { group: 'Employee' }),
    F.date('weekOf', 'Week starting', { required: true, group: 'Employee' }),
    F.items('days', 'Hours', [col('day', 'Day', 'text', { width: 18, required: true }), col('in', 'Time in', 'text', { width: 18, align: 'center' }), col('out', 'Time out', 'text', { width: 18, align: 'center' }), col('break', 'Break (min)', 'number', { width: 18 }), col('hours', 'Hours', 'number', { width: 18 })], { required: true, group: 'Hours', emptyRows: 7 }),
    F.money('rate', 'Hourly rate', { group: 'Pay' }),
  ],
  build(ctx) {
    const rows = ctx.items('days');
    const total = rows.reduce((a, r) => a + (Number.isFinite(num(r.hours)) ? num(r.hours) : 0), 0);
    const regular = Math.min(40, total);
    const overtime = Math.max(0, Math.round((total - 40) * 100) / 100);
    const rate = num(ctx.values.rate);
    const pay = Number.isFinite(rate) ? Math.round((regular * rate + overtime * rate * 1.5) * 100) / 100 : NaN;
    return [
      title('WEEKLY TIMESHEET'),
      kvRows('meta', [['Employee', val(ctx, 'employee')], ['Employee ID', val(ctx, 'employeeId')], ['Supervisor', val(ctx, 'manager')], ['Week starting', val(ctx, 'weekOf')]]),
      itemsTable(ctx, 'days', 'days', {
        foot: [
          { label: 'Total hours', value: [{ text: String(Math.round(total * 100) / 100) }] },
          { label: 'Regular (up to 40)', value: [{ text: String(regular) }] },
          { label: 'Overtime (over 40)', value: [{ text: String(overtime), bold: overtime > 0 }] },
          ...(Number.isFinite(pay) ? [{ label: 'Estimated gross pay', value: [{ text: usd(pay), bold: true }] }] : []),
        ],
      }),
      note(ctx, 'ot', 'Overtime is paid at one and a half times the regular rate for hours worked over 40 in a workweek. Some states also require daily overtime.'),
      para(ctx, 'cert', 'I certify that the hours above are a true and complete record of the time I worked this week.'),
      signature(ctx, null, [
        { title: 'EMPLOYEE', lines: [['Name', 'employee'], ['Date', '']] },
        { title: 'SUPERVISOR', lines: [['Name', 'manager'], ['Date', '']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const rows = rowsOf(v, 'days');
    rows.forEach((r, i) => {
      const h = num(r.hours);
      if (Number.isFinite(h) && (h < 0 || h > 24)) issues.push({ level: 'error', field: 'days', message: `Row ${i + 1}: hours must be between 0 and 24` });
    });
    if (regionOf(v) === 'CA' && rows.some((r) => num(r.hours) > 8)) issues.push({ level: 'info', field: 'days', message: 'California requires overtime for hours over 8 in a day, and double time over 12' });
    const rate = num(v.rate);
    if (Number.isFinite(rate) && rate > 0 && rate < 7.25) issues.push({ level: 'error', field: 'rate', message: 'Below the federal minimum wage of $7.25 per hour' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 8. Project Proposal
 * ══════════════════════════════════════════════ */

export const usProposal: TemplateDef = {
  id: 'us-project-proposal',
  retired: true,
  name: 'Project Proposal',
  category: 'biz',
  country: 'US',
  locale: 'en',
  summary: '고객이나 경영진에게 내는 영문 프로젝트 제안서. 배경, 목표, 범위, 일정, 예산, 가정과 다음 단계',
  about: ['범위 안과 밖(Out of scope)을 나눠 분쟁을 줄여요', '마일스톤 표와 예산 합계를 자동으로', '마지막에 결정이 필요한 다음 단계를 정리'],
  text: {
    en: { summary: 'Project proposal with background, objectives, scope, milestones, budget, assumptions and next steps', about: ['Separates in-scope and out-of-scope work', 'Milestone table and budget total', 'Ends with the decisions and next steps'] },
    ja: { summary: '顧客や経営陣向けの英文プロジェクト提案書。背景、目標、範囲、日程、予算、前提と次のステップ', about: ['範囲内と範囲外を分けて記載', 'マイルストーン表と予算合計', '最後に必要な決定と次のステップを整理'] },
  },
  risk: 'low',
  fields: [
    F.text('titleText', 'Proposal title', { required: true, group: 'Overview', placeholder: 'Customer Portal Redesign' }),
    F.text('client', 'Prepared for', { required: true, group: 'Overview' }),
    F.text('preparedBy', 'Prepared by', { required: true, group: 'Overview' }),
    F.date('date', 'Date', { group: 'Overview' }),
    F.date('validUntil', 'Valid until', { group: 'Overview' }),
    F.area('background', 'Background', { required: true, group: 'Content', placeholder: 'What problem this solves and why now' }),
    F.area('objectives', 'Objectives', { required: true, group: 'Content', placeholder: 'Cut support tickets about billing by 30%\nLaunch before the Q2 pricing change' }),
    F.area('scope', 'In scope', { group: 'Content' }),
    F.area('outOfScope', 'Out of scope', { group: 'Content' }),
    F.items('milestones', 'Milestones', [col('milestone', 'Milestone', 'text', { width: 40, required: true }), col('deliverable', 'Deliverable', 'text', { width: 38 }), col('date', 'Target date', 'date', { width: 22 })], { group: 'Plan', emptyRows: 4 }),
    F.items('budget', 'Budget', [col('item', 'Item', 'text', { width: 70, required: true }), col('amount', 'Amount', 'money', { width: 30 })], { group: 'Plan', emptyRows: 3 }),
    F.area('assumptions', 'Assumptions and risks', { group: 'Other' }),
    F.area('nextSteps', 'Next steps', { group: 'Other', placeholder: 'Approve scope and budget by Jan 10\nKickoff meeting the week of Jan 13' }),
  ],
  build(ctx) {
    const budget = ctx.items('budget').reduce((a, r) => a + (Number.isFinite(num(r.amount)) ? num(r.amount) : 0), 0);
    return [
      title(ctx.s('titleText') || 'Project Proposal'),
      kvRows('meta', [['Prepared for', val(ctx, 'client')], ['Prepared by', val(ctx, 'preparedBy')], ['Date', val(ctx, 'date')], ['Valid until', val(ctx, 'validUntil')]]),
      section('bg-h', '1. Background'),
      textOf(ctx, 'bg', 'background'),
      section('obj-h', '2. Objectives'),
      listOr(ctx, 'obj', 'objectives'),
      section('scope-h', '3. Scope'),
      listOr(ctx, 'scope', 'scope'),
      ...opt(ctx, 'outOfScope', () => [para(ctx, 'oos-l', 'Not included in this proposal:'), lines(ctx, 'oos', 'outOfScope')]),
      section('ms-h', '4. Timeline'),
      itemsTable(ctx, 'milestones', 'milestones', { numbered: true }),
      section('bud-h', '5. Budget'),
      itemsTable(ctx, 'budget', 'budget', { foot: [{ label: 'Total', value: [{ text: usd(budget), bold: true }] }] }),
      ...opt(ctx, 'assumptions', () => [section('as-h', '6. Assumptions and risks'), lines(ctx, 'as', 'assumptions')]),
      section('next-h', ctx.has('assumptions') ? '7. Next steps' : '6. Next steps'),
      listOr(ctx, 'next', 'nextSteps'),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    if (trim(v.date) && trim(v.validUntil) && trim(v.validUntil) < trim(v.date)) issues.push({ level: 'error', field: 'validUntil', message: 'The proposal expires before its date' });
    if (!trim(v.outOfScope)) issues.push({ level: 'info', field: 'outOfScope', message: 'Listing what is out of scope prevents disputes later' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 9. Handover Document
 * ══════════════════════════════════════════════ */

export const usHandover: TemplateDef = {
  id: 'us-handover',
  retired: true,
  name: 'Role Handover',
  category: 'ops',
  country: 'US',
  locale: 'en',
  summary: '퇴사, 휴가, 보직 변경 때 쓰는 영문 업무 인수인계서. 정기 업무, 진행 중인 일, 연락처, 시스템과 문서 위치',
  about: ['정기 업무를 주기별로, 진행 중인 일은 다음 단계와 기한까지', '비밀번호를 적으면 경고하고 비밀번호 관리자를 쓰도록 안내', '마지막에 인계자, 인수자 확인 서명'],
  text: {
    en: { summary: 'Role handover covering recurring duties, work in progress, contacts, systems and where documents live', about: ['Recurring duties by frequency and open work with next steps', 'Warns if a password is written down', 'Sign-off by both people'] },
    ja: { summary: '退職、休暇、異動時の英文業務引継書。定例業務、進行中の案件、連絡先、システムと資料の場所', about: ['定例業務は頻度別、進行中は次の手順と期限まで', 'パスワードを書くと警告し、管理ツールの利用を案内', '引継者と後任者の確認署名'] },
  },
  risk: 'low',
  fields: [
    F.text('role', 'Role', { required: true, group: 'Handover', placeholder: 'Accounts Payable Specialist' }),
    F.text('fromPerson', 'Handed over by', { required: true, group: 'Handover' }),
    F.text('toPerson', 'Handed over to', { required: true, group: 'Handover' }),
    F.date('date', 'Handover date', { required: true, group: 'Handover' }),
    F.text('reason', 'Reason', { group: 'Handover', placeholder: 'Parental leave, Jan 5 - Apr 3' }),
    F.items('duties', 'Recurring duties', [col('task', 'Duty', 'text', { width: 42, required: true }), col('freq', 'Frequency', 'text', { width: 18, align: 'center' }), col('how', 'How / notes', 'text', { width: 40 })], { required: true, group: 'Duties', emptyRows: 4 }),
    F.items('open', 'Work in progress', [col('item', 'Item', 'text', { width: 32, required: true }), col('status', 'Status', 'text', { width: 22 }), col('next', 'Next step', 'text', { width: 30 }), col('due', 'Due', 'date', { width: 16 })], { group: 'In progress', emptyRows: 3 }),
    F.items('contacts', 'Key contacts', [col('name', 'Name', 'text', { width: 30, required: true }), col('role', 'Role', 'text', { width: 30 }), col('contact', 'Contact', 'text', { width: 40 })], { group: 'Contacts', emptyRows: 3 }),
    F.area('systems', 'Systems and access', { group: 'Resources', placeholder: 'NetSuite: AP clerk role, request access from IT\nBank portal: approver role, credentials in 1Password vault "Finance"' }),
    F.area('docs', 'Where documents live', { group: 'Resources' }),
    F.area('issues', 'Known issues', { group: 'Resources' }),
  ],
  build(ctx) {
    return [
      title('ROLE HANDOVER'),
      kvRows('meta', [['Role', val(ctx, 'role')], ['Handover date', val(ctx, 'date')], ['From', val(ctx, 'fromPerson')], ['To', val(ctx, 'toPerson')], ...kvIf(ctx, 'Reason', 'reason')]),
      section('duties-h', '1. Recurring duties'),
      itemsTable(ctx, 'duties', 'duties', { numbered: true }),
      section('open-h', '2. Work in progress'),
      itemsTable(ctx, 'open', 'open'),
      section('contacts-h', '3. Key contacts'),
      itemsTable(ctx, 'contacts', 'contacts'),
      section('sys-h', '4. Systems and access'),
      listOr(ctx, 'sys', 'systems'),
      ...opt(ctx, 'docs', () => [section('docs-h', '5. Documents'), lines(ctx, 'docs', 'docs')]),
      ...opt(ctx, 'issues', () => [section('issues-h', ctx.has('docs') ? '6. Known issues' : '5. Known issues'), lines(ctx, 'issues', 'issues')]),
      note(ctx, 'pw', 'Do not write passwords in this document. Share credentials through the company password manager.'),
      signature(ctx, 'date', [
        { title: 'HANDED OVER BY', lines: [['Name', 'fromPerson']] },
        { title: 'RECEIVED BY', lines: [['Name', 'toPerson']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    if (/pass(word)?\s*[:=]|pw\s*[:=]/i.test(trim(v.systems))) issues.push({ level: 'error', field: 'systems', message: 'Remove passwords from the document and share them through a password manager' });
    if (trim(v.fromPerson) && trim(v.fromPerson) === trim(v.toPerson)) issues.push({ level: 'warning', field: 'toPerson', message: 'The same person is handing over and receiving' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 10. Memo
 * ══════════════════════════════════════════════ */

export const usMemo: TemplateDef = {
  id: 'us-memo',
  name: 'Internal Memo',
  category: 'org',
  parts: ['TO, FROM, DATE and SUBJECT header', 'Bottom line', 'Details', 'Action required and deadline'],
  country: 'US',
  locale: 'en',
  summary: '사내 공지와 결정 전달용 영문 메모. TO, FROM, DATE, SUBJECT 머리글과 요점, 요청 사항, 기한',
  about: ['미국 회사에서 쓰는 MEMORANDUM 머리글 형식', '첫 문단에 결론부터 쓰도록 구성', '요청 사항과 기한을 따로 강조'],
  text: {
    en: { summary: 'Internal memo with TO, FROM, DATE and SUBJECT header, key points, required action and deadline', about: ['Standard MEMORANDUM header', 'Leads with the bottom line', 'Calls out the action and deadline'] },
    ja: { summary: '社内通知や決定事項を伝える英文メモ。TO、FROM、DATE、SUBJECTのヘッダー、要点、依頼事項と期限', about: ['米国企業で使うMEMORANDUM形式', '最初の段落に結論', '依頼事項と期限を強調'] },
  },
  risk: 'low',
  fields: [
    F.text('to', 'To', { required: true, group: 'Header', placeholder: 'All employees' }),
    F.text('from', 'From', { required: true, group: 'Header', placeholder: 'Jane Park, CEO' }),
    F.text('cc', 'CC', { group: 'Header' }),
    F.date('date', 'Date', { required: true, group: 'Header' }),
    F.text('subject', 'Subject', { required: true, group: 'Header', placeholder: 'New expense policy effective January 1' }),
    F.area('bottomLine', 'Bottom line', { required: true, group: 'Body', placeholder: 'One or two sentences on what is changing and why' }),
    F.area('details', 'Details', { group: 'Body' }),
    F.area('action', 'Action required', { group: 'Action' }),
    F.date('deadline', 'Deadline', { group: 'Action' }),
    F.text('contact', 'Questions to', { group: 'Action', placeholder: 'finance@saebyeok.example' }),
  ],
  build(ctx) {
    // 미국 메모 머리글: 표 대신 이름과 값을 나란히 쓰고 아래에 줄 하나
    const head: Array<[string, Inline[]]> = [['TO:', val(ctx, 'to')], ['FROM:', val(ctx, 'from')], ...kvIf(ctx, 'CC:', 'cc'), ['DATE:', val(ctx, 'date')], ['SUBJECT:', [{ ...ctx.v('subject'), bold: true }]]];
    return [
      title('MEMORANDUM'),
      { id: 'head', type: 'grid', cols: [14, 86], rows: [...head.map(([l, v]) => ({ cells: [{ runs: [{ text: l, bold: true }] }, { runs: v }], mm: 7.5 })), { cells: [{ span: 2, edge: 'b' }], mm: 2 }] },
      textOf(ctx, 'bottom', 'bottomLine'),
      section('details-h', 'Details'),
      listOr(ctx, 'details', 'details'),
      section('action-h', 'Action required'),
      listOr(ctx, 'action', 'action'),
      ...opt(ctx, 'deadline', () => [callout('deadline', 'Deadline', val(ctx, 'deadline'))]),
      ...opt(ctx, 'contact', () => [note(ctx, 'contact', 'Questions? Contact {{contact}}.')]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    if (trim(v.action) && !trim(v.deadline)) issues.push({ level: 'info', field: 'deadline', message: 'Add a deadline so people know when to act' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 11. Incident Report
 * ══════════════════════════════════════════════ */

const INCIDENT_TYPES: Array<[string, string]> = [['Injury or illness', 'Injury or illness'], ['Near miss', 'Near miss'], ['Property damage', 'Property damage'], ['Security', 'Security'], ['Other', 'Other']];

export const usIncidentReport: TemplateDef = {
  id: 'us-incident-report',
  name: 'Incident Report',
  category: 'ops',
  layout: 'form',
  parts: ['Incident details', 'People involved and witnesses', 'What happened, injuries and immediate actions', 'Root cause', 'Corrective actions', 'Signatures'],
  country: 'US',
  locale: 'en',
  summary: '사업장 사고와 아차사고를 기록하는 영문 사고 보고서. 경위, 부상, 즉시 조치, 원인, 재발 방지 대책',
  about: ['부상, 아차사고, 재산 피해, 보안 사고 유형 선택', '부상이면 OSHA 300 기록(7일)과 중대 사고 신고 기한을 안내', '재발 방지 대책은 담당자와 기한까지 표로'],
  text: {
    en: { summary: 'Workplace incident report with what happened, injuries, immediate actions, root cause and corrective actions', about: ['Injury, near miss, property damage or security', 'Shows OSHA 300 recording and severe-injury reporting deadlines', 'Corrective actions with owners and due dates'] },
    ja: { summary: '職場の事故やヒヤリハットを記録する英文事故報告書。経緯、負傷、応急措置、原因、再発防止策', about: ['負傷、ヒヤリハット、物損、セキュリティを選択', '負傷時はOSHA 300記録(7日)と重大事故の報告期限を案内', '再発防止策は担当者と期限つきの表で'] },
  },
  risk: 'high',
  fields: [
    F.select('type', 'Incident type', INCIDENT_TYPES, { group: 'Incident' }),
    F.text('when', 'Date and time', { required: true, group: 'Incident', placeholder: '2026-12-18 2:40 PM' }),
    F.text('where', 'Location', { required: true, group: 'Incident', placeholder: 'Warehouse, aisle 7' }),
    F.text('reportedBy', 'Reported by', { required: true, group: 'Incident' }),
    F.date('reportDate', 'Report date', { group: 'Incident' }),
    F.text('involved', 'People involved', { group: 'People' }),
    F.text('witnesses', 'Witnesses', { group: 'People' }),
    F.area('description', 'What happened', { required: true, group: 'Details', placeholder: 'Describe the events in order, using facts only' }),
    F.area('injuries', 'Injuries or damage', { group: 'Details' }),
    F.area('immediate', 'Immediate actions taken', { group: 'Details' }),
    F.area('rootCause', 'Root cause', { group: 'Analysis' }),
    F.items('actions', 'Corrective actions', [col('action', 'Corrective action', 'text', { width: 52, required: true }), col('owner', 'Owner', 'text', { width: 24 }), col('due', 'Due', 'date', { width: 24 })], { group: 'Analysis', emptyRows: 3 }),
  ],
  build(ctx) {
    return [
      title('INCIDENT REPORT'),
      form('meta', [
        formGroup('', [
          barRow('Incident details'),
          [['Incident type', val(ctx, 'type')], ['Date and time', val(ctx, 'when')]],
          [['Location', val(ctx, 'where')], ['Report date', val(ctx, 'reportDate')]],
          [['People involved', val(ctx, 'involved')], ['Witnesses', val(ctx, 'witnesses')]],
          barRow('Description'),
          [bodyCell(ctx, 'What happened', 'description', 24, '')],
          [bodyCell(ctx, 'Injuries or\ndamage', 'injuries', 14, '')],
          [bodyCell(ctx, 'Immediate\nactions', 'immediate', 14)],
          [bodyCell(ctx, 'Root cause', 'rootCause', 12, '')],
        ]),
      ]),
      itemsTable(ctx, 'actions', 'actions'),
      ...(ctx.s('type').startsWith('Injury') || !ctx.has('type')
        ? [note(ctx, 'osha', 'OSHA: log within 7 days. Report a death within 8 hours; a hospitalization, amputation or eye loss within 24 hours.')]
        : []),
      signature(ctx, null, [
        { title: 'REPORTED BY', lines: [['Name', 'reportedBy'], ['Date', '']] },
        { title: 'REVIEWED BY', lines: [['Name, title', ''], ['Date', '']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const type = trim(v.type) || 'Injury or illness';
    if (type.startsWith('Injury') && !trim(v.injuries)) issues.push({ level: 'warning', field: 'injuries', message: 'Describe the injury, the body part and the treatment given' });
    if (!rowsOf(v, 'actions').length) issues.push({ level: 'info', field: 'actions', message: 'Add at least one corrective action with an owner and due date' });
    return issues;
  },
};

export const US2 = [usEstimate, usPurchaseOrder, usReceipt, usOfferLetter, usContractor, usExpenseReport, usTimesheet, usProposal, usHandover, usMemo, usIncidentReport];

/* ── 예시 값(가상 회사와 인물) ───────────────────── */

export const US2_SAMPLES: Record<string, Values> = {
  'us-estimate': {
    estimateNo: 'EST-2041', date: '2026-12-22', validUntil: '2027-01-21', project: 'Office network upgrade',
    fromName: 'Bluebird IT Services LLC', fromAddr: '410 Congress Ave\nAustin, TX 78701', fromContact: 'quotes@bluebird.example',
    toName: 'Hanbit Design LLC', toAddr: '2200 Wilshire Blvd\nLos Angeles, CA 90057',
    items: [
      { desc: 'Wi-Fi 7 access point, installed', qty: '6', rate: '420' },
      { desc: 'Network switch, 24-port PoE', qty: '1', rate: '1150' },
      { desc: 'Cabling and labor (hours)', qty: '16', rate: '95' },
    ],
    taxRate: '8.25',
    terms: '50% deposit to schedule the work, balance due on completion\nPrices exclude permits and after-hours work',
    [REGION_KEY]: 'TX',
  },
  'us-purchase-order': {
    poNo: 'PO-7781', date: '2026-12-22', deliveryDate: '2027-01-08', shipVia: 'UPS Ground', terms: 'Net 30',
    buyerName: 'Saebyeok Solutions Inc.', buyerAddr: '100 Market St, Suite 300\nSan Francisco, CA 94105', buyerContact: 'Jane Park, purchasing@saebyeok.example',
    vendorName: 'Pacific Office Supply Co.', vendorAddr: '88 Harbor Way\nOakland, CA 94607',
    items: [
      { sku: 'CH-220', desc: 'Ergonomic office chair', qty: '8', rate: '289' },
      { sku: 'DK-140', desc: 'Standing desk, 60 in.', qty: '4', rate: '540' },
    ],
    taxRate: '8.625', shipping: '120', approver: 'Jane Park, COO',
    instructions: 'Deliver to the loading dock between 9 AM and 4 PM\nReference the PO number on all invoices and packing slips',
    [REGION_KEY]: 'CA',
  },
  'us-receipt': {
    receiptNo: 'R-30518', date: '2026-12-22', method: 'Credit card', reference: 'Visa ending 4242',
    fromName: 'Saebyeok Solutions Inc.', fromAddr: '100 Market St, Suite 300\nSan Francisco, CA 94105', toName: 'Hanbit Design LLC',
    items: [{ desc: 'Website UX design (10 pages)', qty: '1', rate: '4800' }, { desc: 'Hosting setup, one-time', qty: '1', rate: '350' }],
    invoiceRef: 'INV-1042',
  },
  'us-offer-letter': {
    company: 'Saebyeok Solutions Inc.', companyAddr: '100 Market St, Suite 300, San Francisco, CA 94105', date: '2026-12-22', signer: 'Jane Park, CEO',
    candidate: 'Morgan Lee', candidateAddr: '1500 Oak St, Apt 4, San Francisco, CA 94117',
    position: 'Senior Product Designer', manager: 'Alex Kim, Head of Design', startDate: '2027-01-19', location: 'San Francisco office, hybrid (3 days on site)',
    classification: 'Full-time, exempt', pay: '148000', payUnit: 'year', payFrequency: 'semi-monthly',
    extraComp: 'Sign-on bonus of $5,000, payable with your first paycheck',
    benefits: 'Medical, dental and vision coverage starting on your first day\n401(k) with 4% company match\n15 days of PTO plus 11 company holidays',
    contingencies: 'Satisfactory background check\nSigning the Confidential Information and Invention Assignment Agreement',
    respondBy: '2026-12-30',
    [REGION_KEY]: 'CA',
  },
  'us-contractor-agreement': {
    effective: '2026-12-22', endDate: '2027-03-31',
    client: 'Saebyeok Solutions Inc., a Delaware corporation', clientAddr: '100 Market St, Suite 300, San Francisco, CA 94105', clientSigner: 'Jane Park, CEO',
    contractor: 'Riley Chen', contractorAddr: '72 Pine St, Seattle, WA 98101',
    services: 'design and build a marketing website of up to 10 pages, including responsive layouts and CMS setup',
    deliverables: 'Wireframes by January 15, 2027\nVisual design by February 5, 2027\nLaunched site by March 1, 2027',
    feeType: 'fixed', fee: '18000', netDays: '30', venue: 'King County, Washington',
    [REGION_KEY]: 'WA',
  },
  'us-expense-report': {
    employee: 'Alex Kim', employeeId: 'E-1042', dept: 'Sales', period: 'Dec 8 - Dec 12, 2026', purpose: 'Client workshop in Austin, TX',
    items: [
      { date: '2026-12-08', category: 'Airfare', desc: 'SFO to AUS round trip', amount: '412.60' },
      { date: '2026-12-08', category: 'Lodging', desc: 'Hotel, 4 nights', amount: '796.00' },
      { date: '2026-12-10', category: 'Meals', desc: 'Client dinner, 4 people', amount: '238.40' },
      { date: '2026-12-11', category: 'Ground', desc: 'Rideshare to client office', amount: '46.20' },
    ],
    miles: '38', mileRate: '0.70', advance: '300', approver: 'Jane Park, VP Sales',
  },
  'us-timesheet': {
    employee: 'Sam Lee', employeeId: 'E-2087', manager: 'Chris Yoon', weekOf: '2026-12-14',
    days: [
      { day: 'Mon 12/14', in: '8:00 AM', out: '4:30 PM', break: '30', hours: '8' },
      { day: 'Tue 12/15', in: '8:00 AM', out: '6:30 PM', break: '30', hours: '10' },
      { day: 'Wed 12/16', in: '8:00 AM', out: '4:30 PM', break: '30', hours: '8' },
      { day: 'Thu 12/17', in: '8:00 AM', out: '5:30 PM', break: '30', hours: '9' },
      { day: 'Fri 12/18', in: '8:00 AM', out: '4:30 PM', break: '30', hours: '8' },
    ],
    rate: '24.50',
    [REGION_KEY]: 'CA',
  },
  'us-project-proposal': {
    titleText: 'Customer Portal Redesign', client: 'Hanbit Design LLC', preparedBy: 'Saebyeok Solutions Inc.', date: '2026-12-22', validUntil: '2027-01-31',
    background: 'Billing questions make up 40% of support tickets. Most come from customers who cannot find invoices or update payment methods in the current portal.',
    objectives: 'Cut billing-related tickets by 30% within three months of launch\nLaunch before the Q2 pricing change',
    scope: 'Redesign of the billing, invoices and account settings pages\nSelf-service payment method updates\nUsability testing with 8 customers',
    outOfScope: 'Changes to the billing system itself\nMobile app updates',
    milestones: [
      { milestone: 'Discovery and research', deliverable: 'Findings report', date: '2027-01-29' },
      { milestone: 'Design', deliverable: 'Clickable prototype', date: '2027-02-26' },
      { milestone: 'Build and launch', deliverable: 'Production release', date: '2027-03-31' },
    ],
    budget: [{ item: 'Discovery and research', amount: '12000' }, { item: 'Design', amount: '24000' }, { item: 'Development', amount: '48000' }],
    assumptions: 'Client provides API access to the billing system by January 15\nOne round of consolidated feedback per milestone',
    nextSteps: 'Approve scope and budget by January 10\nKickoff meeting the week of January 13',
  },
  'us-handover': {
    role: 'Accounts Payable Specialist', fromPerson: 'Morgan Lee', toPerson: 'Riley Chen', date: '2026-12-22', reason: 'Parental leave, Jan 5 - Apr 3',
    duties: [
      { task: 'Enter and code vendor invoices', freq: 'Daily', how: 'NetSuite, AP queue; code to the cost center on the PO' },
      { task: 'Weekly payment run', freq: 'Thursdays', how: 'Prepare batch by noon, CFO approves in bank portal' },
      { task: 'Vendor statement reconciliation', freq: 'Monthly', how: 'Top 20 vendors, checklist in the AP shared drive' },
    ],
    open: [
      { item: 'Duplicate payment to Pacific Office Supply', status: 'Refund requested', next: 'Confirm credit on Jan statement', due: '2027-01-15' },
      { item: '1099-NEC filing', status: 'W-9s collected', next: 'File by Jan 31', due: '2027-01-31' },
    ],
    contacts: [{ name: 'Jane Park', role: 'CFO, payment approver', contact: 'jane@saebyeok.example' }, { name: 'IT Help Desk', role: 'System access', contact: 'help@saebyeok.example' }],
    systems: 'NetSuite: AP clerk role, request access from IT\nBank portal: preparer role, credentials in the 1Password vault "Finance"',
    docs: 'AP shared drive > Procedures (step-by-step guides)\nAP shared drive > Vendors (W-9s and contracts)',
  },
  'us-memo': {
    to: 'All employees', from: 'Jane Park, CEO', cc: 'Leadership team', date: '2026-12-22', subject: 'New expense policy effective January 1',
    bottomLine: 'Starting January 1, all expenses will be submitted through Ramp instead of email, and reimbursements will be paid within 10 business days.',
    details: 'Card transactions sync automatically, so you only need to add a receipt and a short note\nOut-of-pocket expenses still need an itemized receipt for anything $75 or more\nThe meal limit for client meals stays at $75 per person',
    action: 'Activate your Ramp account from the invitation email\nSubmit any open 2026 expenses through the old process',
    deadline: '2026-12-31', contact: 'finance@saebyeok.example',
  },
  'us-incident-report': {
    type: 'Injury or illness', when: '2026-12-18 2:40 PM', where: 'Warehouse, aisle 7', reportedBy: 'Chris Yoon', reportDate: '2026-12-18',
    involved: 'Sam Lee (picker)', witnesses: 'Taylor Brooks',
    description: 'While pulling a carton from the top shelf, a second carton slid off and struck the employee on the left shoulder. The step ladder was not in use because it was at the other end of the aisle.',
    injuries: 'Bruising to the left shoulder. First aid given on site; employee was examined at an urgent care clinic and returned to light duty the next day.',
    immediate: 'Area cordoned off and cartons restacked\nIncident reported to the shift supervisor',
    rootCause: 'Top shelf was overloaded, and only one step ladder was available for a 120-foot aisle.',
    actions: [
      { action: 'Set a weight limit for top shelves and relabel', owner: 'Chris Yoon', due: '2027-01-08' },
      { action: 'Add two step ladders per aisle', owner: 'Facilities', due: '2027-01-05' },
    ],
  },
};
