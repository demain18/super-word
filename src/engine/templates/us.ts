/**
 * 미국 양식. 문서는 영어, 화면 설명(summary, about)은 한국어.
 * 상단 바에서 고른 주(ctx.region)를 준거법과 판매세 안내에 쓴다.
 */
import type { Block, Inline, Issue, ItemRow, TemplateDef, Values } from '../types';
import { parseNumber } from '../format';
import { localePack } from '../locale';
import { OTHER_STATE, REGION_KEY, usState } from '../regions';
import { F, col, itemsTable, kvRows, lines, note, para, section, signature, splitLines, textOf, title, table, bullets } from './kit';

const L = localePack('en');
export const usd = (n: number) => L.formatMoney(n);
const trim = (s: unknown) => String(s ?? '').trim();
type Ctx = Parameters<TemplateDef['build']>[0];
const val = (ctx: Ctx, id: string): Inline[] => [ctx.v(id)];
const listOr = (ctx: Ctx, id: string, field: string, ordered = false): Block => (ctx.has(field) ? lines(ctx, id, field, ordered) : textOf(ctx, id, field));
const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => trim(x)));
export const regionOf = (v: Values) => (typeof v[REGION_KEY] === 'string' ? (v[REGION_KEY] as string) : '');

/** 준거법 주 이름. 상단 바의 주, 기타면 입력 칸 */
export function governingState(ctx: Ctx): Inline {
  const st = usState(ctx.region);
  if (st) return { text: st.name };
  return ctx.v('otherState', 'State');
}

/* ══════════════════════════════════════════════
 * 1. Invoice
 * ══════════════════════════════════════════════ */

export const lineTotal = (r: ItemRow) => {
  const q = parseNumber(r.qty);
  const p = parseNumber(r.rate);
  return Number.isFinite(q) && Number.isFinite(p) ? Math.round(q * p * 100) / 100 : NaN;
};

export const usInvoice: TemplateDef = {
  id: 'us-invoice',
  name: 'Invoice',
  category: 'trade',
  country: 'US',
  locale: 'en',
  summary: '미국 거래처에 보내는 영문 청구서. 품목별 금액과 판매세, 합계, 지급 조건과 송금 정보를 담습니다',
  about: [
    '수량 × 단가로 줄 금액과 Subtotal, Sales tax, Total due를 자동 계산',
    '지급 조건(Net 30 등)을 고르면 문서에 그대로 표기',
    '상단에서 고른 주의 기본 판매세율을 안내해 줘요',
    '판매세는 주와 시군마다 다르고 서비스는 비과세인 경우가 많습니다',
  ],
  text: {
    en: {
      summary: 'Invoice with line items, sales tax, totals, payment terms and remittance details',
      about: ['Line amounts, subtotal, sales tax and total due are calculated for you', 'Payment terms such as Net 30 appear on the invoice', 'Shows the base sales tax rate of the state you chose', 'Sales tax varies by state and city, and services are often exempt'],
    },
    ja: {
      summary: 'アメリカの取引先向け英文請求書。明細、売上税、合計、支払条件、送金情報',
      about: ['数量 × 単価で小計、売上税、合計を自動計算', 'Net 30などの支払条件をそのまま記載', '選んだ州の基本売上税率をご案内', '売上税は州や市で異なり、役務は非課税のことが多いです'],
    },
  },
  risk: 'low',
  fields: [
    F.text('invoiceNo', 'Invoice No.', { required: true, group: 'Details', placeholder: 'INV-1042' }),
    F.date('date', 'Invoice date', { required: true, group: 'Details' }),
    F.date('dueDate', 'Due date', { group: 'Details' }),
    F.select('terms', 'Payment terms', [['Net 30', 'Net 30'], ['Net 15', 'Net 15'], ['Net 60', 'Net 60'], ['Due on receipt', 'Due on receipt']], { group: 'Details' }),
    F.text('poNo', 'PO No.', { group: 'Details' }),
    F.text('fromName', 'From (your business)', { required: true, group: 'From' }),
    F.area('fromAddr', 'Address', { group: 'From', placeholder: '100 Market St, Suite 300\nSan Francisco, CA 94105' }),
    F.email('fromEmail', 'Email', { group: 'From' }),
    F.text('fromPhone', 'Phone', { group: 'From', placeholder: '(415) 555-0134' }),
    F.text('toName', 'Bill to', { required: true, group: 'Bill to' }),
    F.area('toAddr', 'Bill-to address', { group: 'Bill to' }),
    F.email('toEmail', 'Bill-to email', { group: 'Bill to' }),
    F.items(
      'items',
      'Line items',
      [
        col('desc', 'Description', 'text', { width: 46, required: true }),
        col('qty', 'Qty', 'number', { width: 12 }),
        col('rate', 'Rate', 'money', { width: 20 }),
      ],
      { required: true, group: 'Line items', emptyRows: 4 }
    ),
    F.num('taxRate', 'Sales tax (%)', { group: 'Amounts', hint: 'Leave blank if not taxable. County and city rates may add to the state rate' }),
    F.money('discount', 'Discount', { group: 'Amounts' }),
    F.area('payment', 'Payment instructions', { group: 'Payment', placeholder: 'ACH: Bank of America, Routing 000000000, Account 0000000000\nOr pay by check to the address above' }),
    F.area('notes', 'Notes', { group: 'Payment', placeholder: 'Thank you for your business.' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const rows = ctx.items('items');
    const subtotal = rows.reduce((a, r) => a + (Number.isFinite(lineTotal(r)) ? lineTotal(r) : 0), 0);
    const discount = Math.max(0, parseNumber(String(v.discount ?? '')) || 0);
    const rate = parseNumber(String(v.taxRate ?? ''));
    const taxable = Math.max(0, subtotal - discount);
    const tax = Number.isFinite(rate) && rate > 0 ? Math.round(taxable * rate) / 100 : 0;
    const total = taxable + tax;
    const foot = [
      { label: 'Subtotal', value: [{ text: usd(subtotal) }] as Inline[] },
      ...(discount > 0 ? [{ label: 'Discount', value: [{ text: `-${usd(discount)}` }] as Inline[] }] : []),
      ...(tax > 0 ? [{ label: `Sales tax (${rate}%)`, value: [{ text: usd(tax) }] as Inline[] }] : []),
      { label: 'Total due', value: [{ text: usd(total), bold: true }] as Inline[] },
    ];
    const addr = (name: string, a: string, e: string, extra?: string): Inline[] => {
      const out: Inline[] = [{ ...ctx.v(name), bold: true }];
      if (ctx.has(a)) out.push({ text: `\n${ctx.s(a)}`, field: a });
      if (extra && ctx.has(extra)) out.push({ text: `\n${ctx.s(extra)}`, field: extra });
      if (ctx.has(e)) out.push({ text: `\n${ctx.s(e)}`, field: e });
      return out;
    };
    return [
      title('INVOICE'),
      kvRows('meta', [
        ['Invoice No.', val(ctx, 'invoiceNo')],
        ['Invoice date', val(ctx, 'date')],
        ['Payment terms', val(ctx, 'terms')],
        ['Due date', val(ctx, 'dueDate')],
        ...(ctx.has('poNo') ? ([['PO No.', val(ctx, 'poNo')]] as Array<[string, Inline[]]>) : []),
      ]),
      table('parties', ['From', 'Bill to'], [[addr('fromName', 'fromAddr', 'fromEmail', 'fromPhone'), addr('toName', 'toAddr', 'toEmail')]], { widths: [50, 50] }),
      itemsTable(ctx, 'items', 'items', {
        foot,
        extra: [{ label: 'Amount', width: 22, value: (r) => (Number.isFinite(lineTotal(r)) ? usd(lineTotal(r)) : '') }],
      }),
      ...(ctx.has('payment') ? [section('pay-h', 'Payment instructions'), lines(ctx, 'payment', 'payment')] : []),
      ...(ctx.has('notes') ? [section('notes-h', 'Notes'), textOf(ctx, 'notes', 'notes')] : []),
      note(ctx, 'late', 'Please include the invoice number with your payment. Questions about this invoice can be sent to {{fromEmail|the email above}}.'),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const st = usState(regionOf(v));
    if (!trim(v.taxRate) && st) {
      issues.push({ level: 'info', field: 'taxRate', message: `The ${st.name} base sales tax rate is ${st.salesTax}%. County and city rates may apply, and services are often exempt` });
    }
    const r = parseNumber(String(v.taxRate ?? ''));
    if (Number.isFinite(r) && (r < 0 || r > 15)) issues.push({ level: 'warning', field: 'taxRate', message: 'Sales tax should be between 0% and 15%' });
    if (trim(v.date) && trim(v.dueDate) && trim(v.dueDate) < trim(v.date)) issues.push({ level: 'error', field: 'dueDate', message: 'Due date is before the invoice date' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 2. Meeting Minutes
 * ══════════════════════════════════════════════ */

export const usMeetingMinutes: TemplateDef = {
  id: 'us-meeting-minutes',
  name: 'Meeting Minutes',
  category: 'work',
  country: 'US',
  locale: 'en',
  summary: '영문 회의록. 참석자, 안건, 논의, 결정 사항, 담당과 기한이 있는 Action items를 정리합니다',
  about: ['참석자를 쉼표로 적으면 인원을 자동으로 세요', '논의와 결정을 나눠 적어 결정만 빠르게 찾을 수 있게', 'Action items마다 담당과 기한을 표로', '담당이 빠진 항목을 알려 줘요'],
  text: {
    en: { summary: 'Minutes with attendees, agenda, discussion, decisions and action items with owners and due dates', about: ['Counts attendees for you', 'Discussion and decisions kept apart', 'Action items with owner and due date', 'Flags items without an owner'] },
    ja: { summary: '英文の議事録。出席者、議題、議論、決定事項、担当と期限つきのアクション', about: ['出席者数を自動で数えます', '議論と決定を分けて整理', 'アクションごとに担当と期限', '担当のない項目をお知らせ'] },
  },
  risk: 'low',
  fields: [
    F.text('titleText', 'Meeting', { required: true, group: 'Meeting', placeholder: 'Q1 Launch Planning' }),
    F.text('when', 'Date and time', { required: true, group: 'Meeting', placeholder: '2026-12-22 10:00 AM PT' }),
    F.text('where', 'Location', { group: 'Meeting', placeholder: 'Conference Room B, Zoom' }),
    F.text('facilitator', 'Facilitator', { group: 'Meeting' }),
    F.text('attendees', 'Attendees', { required: true, group: 'Meeting', placeholder: 'Jane Park, Alex Kim, Sam Lee' }),
    F.text('absent', 'Absent', { group: 'Meeting' }),
    F.text('noteTaker', 'Minutes taken by', { group: 'Meeting' }),
    F.area('agenda', 'Agenda', { required: true, group: 'Content' }),
    F.area('discussion', 'Discussion', { group: 'Content' }),
    F.area('decisions', 'Decisions', { group: 'Content' }),
    F.items('actions', 'Action items', [col('task', 'Action', 'text', { width: 56, required: true }), col('owner', 'Owner', 'text', { width: 20, align: 'center' }), col('due', 'Due', 'date', { width: 24 })], { group: 'Follow-up', emptyRows: 3 }),
    F.text('nextMeeting', 'Next meeting', { group: 'Follow-up' }),
  ],
  build(ctx) {
    const people = ctx.s('attendees').split(/[,\n]/).map((x) => x.trim()).filter(Boolean).length;
    const agenda = splitLines(ctx.s('agenda'));
    return [
      title('MEETING MINUTES'),
      kvRows('meta', [
        ['Meeting', val(ctx, 'titleText')],
        ['Date and time', val(ctx, 'when')],
        ['Location', val(ctx, 'where')],
        ['Facilitator', val(ctx, 'facilitator')],
        ['Attendees', people ? [{ text: `${ctx.s('attendees')} (${people})`, field: 'attendees' }] : val(ctx, 'attendees')],
        ['Absent', ctx.has('absent') ? val(ctx, 'absent') : [{ text: 'None' }]],
        ['Minutes taken by', val(ctx, 'noteTaker')],
      ]),
      section('h-1', '1. Agenda'),
      agenda.length ? bullets(ctx, 'agenda', agenda, true) : textOf(ctx, 'agenda', 'agenda'),
      section('h-2', '2. Discussion'),
      listOr(ctx, 'discussion', 'discussion'),
      section('h-3', '3. Decisions'),
      listOr(ctx, 'decisions', 'decisions', true),
      section('h-4', '4. Action items'),
      itemsTable(ctx, 'actions', 'actions', { numbered: true }),
      section('h-5', '5. Next meeting'),
      textOf(ctx, 'next', 'nextMeeting'),
      note(ctx, 'confirm', 'Please send any corrections to these minutes to the note taker within two business days.'),
    ];
  },
  validate(v) {
    return rowsOf(v, 'actions').flatMap((r, i): Issue[] => (trim(r.task) && !trim(r.owner) ? [{ level: 'warning', field: 'actions', message: `Action item ${i + 1}: owner is missing` }] : []));
  },
};

/* ══════════════════════════════════════════════
 * 3. Weekly Status Report
 * ══════════════════════════════════════════════ */

const STATUS: Array<[string, string]> = [
  ['On track', 'On track'],
  ['At risk', 'At risk'],
  ['Off track', 'Off track'],
];

export const usWeeklyReport: TemplateDef = {
  id: 'us-weekly-report',
  retired: true,
  name: 'Weekly Status Report',
  category: 'work',
  country: 'US',
  locale: 'en',
  summary: '영문 주간 보고서. 전체 상태(On track 등), 이번 주 성과, 다음 주 계획, 리스크와 요청을 한 장에 정리합니다',
  about: ['전체 상태를 On track, At risk, Off track 중에서 골라 맨 위에 표시', '업무별 진척률 평균과 완료 건수를 자동 계산', '다음 주 계획에 기한을 붙여 다음 보고 때 바로 비교', '진척률이 0~100을 벗어나면 알려 줘요'],
  text: {
    en: { summary: 'One-page weekly report with overall status, accomplishments, next week, risks and asks', about: ['Overall status shown at the top', 'Average progress and completed count', 'Next-week plan with due dates', 'Flags progress outside 0 to 100'] },
    ja: { summary: '英文の週次報告。全体ステータス、今週の成果、来週の予定、リスクと依頼を1枚に', about: ['全体ステータスを先頭に表示', '進捗の平均と完了件数を自動計算', '来週の予定に期限を付けて比較', '進捗が0〜100から外れるとお知らせ'] },
  },
  risk: 'low',
  fields: [
    F.text('name', 'Prepared by', { required: true, group: 'Details' }),
    F.text('team', 'Team', { group: 'Details' }),
    F.text('period', 'Week of', { required: true, group: 'Details', placeholder: 'Dec 15 - Dec 19, 2026' }),
    F.select('status', 'Overall status', STATUS, { group: 'Details' }),
    F.area('summary', 'Summary', { group: 'Summary', placeholder: 'Two to three sentences on where things stand' }),
    F.items('done', 'Accomplishments', [col('task', 'Work item', 'text', { width: 34, required: true }), col('result', 'Result', 'text', { width: 50 }), col('progress', '% done', 'number', { width: 16, align: 'center' })], { required: true, group: 'This week', emptyRows: 4 }),
    F.items('plan', 'Next week', [col('task', 'Planned work', 'text', { width: 50, required: true }), col('due', 'Due', 'date', { width: 22 }), col('owner', 'Owner', 'text', { width: 28 })], { group: 'Next week', emptyRows: 3 }),
    F.area('risks', 'Risks and blockers', { group: 'Other' }),
    F.area('asks', 'Asks', { group: 'Other', placeholder: 'Decisions or help needed from leadership' }),
  ],
  build(ctx) {
    const done = ctx.items('done');
    const ps = done.map((r) => parseNumber(r.progress)).filter((n) => Number.isFinite(n));
    const avg = ps.length ? Math.round(ps.reduce((a, b) => a + b, 0) / ps.length) : NaN;
    const finished = ps.filter((n) => n >= 100).length;
    return [
      title('WEEKLY STATUS REPORT'),
      kvRows('meta', [
        ['Prepared by', val(ctx, 'name')],
        ['Team', val(ctx, 'team')],
        ['Week of', val(ctx, 'period')],
        ['Overall status', [{ ...ctx.v('status'), bold: true }]],
        ['Progress', Number.isFinite(avg) ? [{ text: `${finished} of ${done.length} complete, ${avg}% average`, bold: true }] : [{ text: '[Calculated]', placeholder: true }]],
      ]),
      ...(ctx.has('summary') ? [section('h-0', 'Summary'), textOf(ctx, 'summary', 'summary')] : []),
      section('h-1', '1. Accomplishments this week'),
      itemsTable(ctx, 'done', 'done', { numbered: true }),
      section('h-2', '2. Plan for next week'),
      itemsTable(ctx, 'plan', 'plan', { numbered: true }),
      section('h-3', '3. Risks and blockers'),
      listOr(ctx, 'risks', 'risks'),
      ...(ctx.has('asks') ? [section('h-4', '4. Asks'), lines(ctx, 'asks', 'asks')] : []),
    ];
  },
  validate(v) {
    return rowsOf(v, 'done').flatMap((r, i): Issue[] => {
      const n = parseNumber(r.progress);
      return Number.isFinite(n) && (n < 0 || n > 100) ? [{ level: 'warning', field: 'done', message: `Row ${i + 1}: % done should be 0 to 100` }] : [];
    });
  },
};

/* ══════════════════════════════════════════════
 * 4. Mutual NDA
 * ══════════════════════════════════════════════ */

export const usNda: TemplateDef = {
  id: 'us-nda',
  name: 'Mutual NDA',
  category: 'hr',
  country: 'US',
  locale: 'en',
  summary: '미국 거래처와 쓰는 상호 비밀유지계약서. 상단에서 고른 주의 법을 준거법으로, 연방 영업비밀보호법(DTSA) 면책 고지를 포함합니다',
  about: [
    '상단 바에서 고른 주가 준거법과 관할 법원 조항에 들어가요',
    '연방 DTSA(18 U.S.C. § 1833(b)) 내부고발자 면책 고지 포함',
    '계약 기간과 종료 후 비밀유지 기간을 따로 정합니다',
    '서명 전에 해당 주 변호사 검토를 권장합니다',
  ],
  text: {
    en: { summary: 'Mutual NDA governed by the state you choose, with the federal DTSA whistleblower notice', about: ['The state chosen at the top goes into governing law and venue', 'Includes the DTSA notice under 18 U.S.C. § 1833(b)', 'Separate term and survival period', 'Have a lawyer licensed in that state review before signing'] },
    ja: { summary: 'アメリカの取引先向け相互NDA。選んだ州法を準拠法とし、連邦DTSAの免責通知を含みます', about: ['上部で選んだ州が準拠法と管轄に入ります', '18 U.S.C. § 1833(b)のDTSA通知を収録', '契約期間と終了後の存続期間を別々に設定', '署名前に現地弁護士の確認をおすすめします'] },
  },
  risk: 'high',
  fields: [
    F.date('effective', 'Effective date', { required: true, group: 'Agreement' }),
    F.text('partyA', 'Party A (legal name)', { required: true, group: 'Parties', placeholder: 'Saebyeok Solutions Inc., a Delaware corporation' }),
    F.text('partyAAddr', 'Party A address', { group: 'Parties' }),
    F.text('partyASigner', 'Party A signer', { group: 'Parties', placeholder: 'Name, Title' }),
    F.text('partyB', 'Party B (legal name)', { required: true, group: 'Parties' }),
    F.text('partyBAddr', 'Party B address', { group: 'Parties' }),
    F.text('partyBSigner', 'Party B signer', { group: 'Parties', placeholder: 'Name, Title' }),
    F.area('purpose', 'Purpose', { required: true, group: 'Terms', placeholder: 'evaluating a potential software development partnership' }),
    F.num('term', 'Term (years)', { group: 'Terms', default: '2' }),
    F.num('survival', 'Confidentiality survives (years after term)', { group: 'Terms', default: '3' }),
    F.text('venue', 'Courts located in', { group: 'Governing law', placeholder: 'San Francisco County' }),
    F.text('otherState', 'Governing law state', { group: 'Governing law', hint: 'Used only when "Other state" is selected at the top', showIf: (v) => !usState(regionOf(v)) }),
  ],
  build(ctx) {
    const law = governingState(ctx);
    const art = (n: number, h: string, body: string | string[]): Block[] => [
      section(`a-${n}`, `${n}. ${h}`),
      Array.isArray(body) ? bullets(ctx, `a-${n}-b`, body, true) : para(ctx, `a-${n}-b`, body),
    ];
    return [
      title('MUTUAL NONDISCLOSURE AGREEMENT'),
      para(
        ctx,
        'intro',
        'This Mutual Nondisclosure Agreement (the "Agreement") is entered into as of {{effective|Effective Date}} (the "Effective Date") by and between {{partyA|Party A}}, located at {{partyAAddr|address}}, and {{partyB|Party B}}, located at {{partyBAddr|address}} (each a "Party" and together the "Parties").'
      ),
      ...art(1, 'Purpose', 'The Parties wish to exchange certain information for the purpose of {{purpose}} (the "Purpose").'),
      ...art(
        2,
        'Confidential Information',
        '"Confidential Information" means any non-public business, technical, or financial information disclosed by one Party (the "Discloser") to the other (the "Recipient"), in any form, that is marked confidential or that a reasonable person would understand to be confidential given its nature and the circumstances of disclosure.'
      ),
      ...art(3, 'Exclusions', [
        'is or becomes publicly available through no fault of the Recipient;',
        'was known to the Recipient without restriction before receipt from the Discloser;',
        'is independently developed by the Recipient without use of the Confidential Information; or',
        'is rightfully received from a third party without a duty of confidentiality.',
      ]),
      ...art(
        4,
        'Obligations',
        'The Recipient will use Confidential Information only for the Purpose, will protect it with at least the same care it uses for its own similar information and no less than reasonable care, and will disclose it only to its employees, contractors, and advisors who need to know it for the Purpose and are bound by confidentiality obligations at least as protective as this Agreement.'
      ),
      ...art(
        5,
        'Compelled Disclosure',
        'If the Recipient is required by law or court order to disclose Confidential Information, it will, where legally permitted, give the Discloser prompt notice and reasonable assistance so the Discloser may seek a protective order, and will disclose only the portion legally required.'
      ),
      ...art(
        6,
        'Term',
        'This Agreement remains in effect for {{term|2}} years from the Effective Date. The Recipient\'s obligations survive for {{survival|3}} years after expiration or termination, and for trade secrets, for as long as the information remains a trade secret under applicable law.'
      ),
      ...art(7, 'Return or Destruction', 'Upon the Discloser\'s written request, the Recipient will promptly return or destroy all Confidential Information, except copies retained in routine backups or as required by law, which remain subject to this Agreement.'),
      ...art(8, 'No License; No Warranty', 'All Confidential Information remains the property of the Discloser. No license or other right is granted except as expressly stated. Confidential Information is provided "as is" without warranty of any kind.'),
      ...art(9, 'Remedies', 'Unauthorized use or disclosure may cause irreparable harm for which monetary damages are inadequate. The Discloser may seek injunctive relief in addition to any other remedies available at law or in equity.'),
      ...art(
        10,
        'Defend Trade Secrets Act Notice',
        'Under 18 U.S.C. § 1833(b), an individual will not be held criminally or civilly liable under any federal or state trade secret law for disclosing a trade secret (a) in confidence to a federal, state, or local government official, directly or indirectly, or to an attorney, solely for the purpose of reporting or investigating a suspected violation of law, or (b) in a complaint or other document filed under seal in a lawsuit or other proceeding.'
      ),
      section('a-11', '11. Governing Law and Venue'),
      {
        id: 'a-11-b',
        type: 'paragraph',
        runs: [
          { text: 'This Agreement is governed by the laws of the State of ' },
          law,
          { text: ', without regard to its conflict of laws rules. Each Party consents to the exclusive jurisdiction of the state and federal courts located in ' },
          ctx.v('venue', 'County, State'),
          { text: '.' },
        ],
      },
      ...art(
        12,
        'General',
        'This Agreement is the entire agreement of the Parties on its subject and supersedes all prior discussions. It may be amended only in a writing signed by both Parties, may be signed in counterparts, and electronic signatures are binding. Neither Party may assign this Agreement without the other\'s written consent, except to a successor of its business.'
      ),
      para(ctx, 'witness', 'IN WITNESS WHEREOF, the Parties have executed this Agreement as of the Effective Date.'),
      signature(ctx, null, [
        { title: 'PARTY A', lines: [['Company', 'partyA'], ['Name, Title', 'partyASigner'], ['Date', 'effective']] },
        { title: 'PARTY B', lines: [['Company', 'partyB'], ['Name, Title', 'partyBSigner'], ['Date', 'effective']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const region = regionOf(v);
    if (!usState(region) && !trim(v.otherState)) {
      issues.push({ level: 'error', field: 'otherState', message: region === OTHER_STATE ? 'Enter the governing law state' : 'Choose a state at the top right or enter the governing law state' });
    }
    if (region === 'CA') {
      issues.push({ level: 'info', message: 'California voids most non-compete agreements. Do not add non-compete or non-solicitation terms to this NDA' });
    }
    const t = parseNumber(String(v.term ?? ''));
    if (Number.isFinite(t) && (t <= 0 || t > 10)) issues.push({ level: 'warning', field: 'term', message: 'Terms are usually 1 to 5 years' });
    return issues;
  },
};

export const US = [usInvoice, usMeetingMinutes, usWeeklyReport, usNda];

/* ── 예시 값(가상 회사와 인물) ───────────────────── */

export const US_SAMPLES: Record<string, Values> = {
  'us-invoice': {
    invoiceNo: 'INV-1042', date: '2026-12-22', dueDate: '2027-01-21', terms: 'Net 30', poNo: 'PO-7781',
    fromName: 'Saebyeok Solutions Inc.', fromAddr: '100 Market St, Suite 300\nSan Francisco, CA 94105', fromEmail: 'billing@saebyeok.example', fromPhone: '(415) 555-0134',
    toName: 'Hanbit Design LLC', toAddr: '2200 Wilshire Blvd\nLos Angeles, CA 90057', toEmail: 'ap@hanbit.example',
    items: [
      { desc: 'Website UX design (10 pages)', qty: '10', rate: '480' },
      { desc: 'Front-end development', qty: '36', rate: '125' },
      { desc: 'Hosting setup, one-time', qty: '1', rate: '350' },
    ],
    payment: 'ACH to Saebyeok Solutions Inc.\nBank: First Example Bank, Routing 000000000, Account 0000000000',
    notes: 'Thank you for your business.',
  },
  'us-meeting-minutes': {
    titleText: 'Q1 Launch Planning', when: '2026-12-22 10:00 AM PT', where: 'Conference Room B and Zoom', facilitator: 'Jane Park', attendees: 'Jane Park, Alex Kim, Sam Lee, Chris Yoon', noteTaker: 'Alex Kim',
    agenda: 'Confirm launch date\nPricing tiers\nLaunch marketing plan',
    discussion: 'Payment testing wraps up the second week of January, so a January 20 launch is feasible\nStart with three credit packs and revisit subscriptions after launch',
    decisions: 'Public launch on January 20, 2027\nLaunch with 1, 5, and 20 credit packs',
    actions: [
      { task: 'Draft launch announcement and coupon email', owner: 'Sam Lee', due: '2027-01-05' },
      { task: 'Report payment test results', owner: 'Alex Kim', due: '2027-01-09' },
    ],
    nextMeeting: 'January 5, 2027, 10:00 AM PT',
  },
  'us-weekly-report': {
    name: 'Alex Kim', team: 'Engineering', period: 'Dec 15 - Dec 19, 2026', status: 'On track',
    summary: 'Payments integration is complete and the template rebuild is ahead of schedule. One open risk on test accounts.',
    done: [
      { task: 'Payments integration', result: 'Sandbox checkout and webhooks done', progress: '100' },
      { task: 'Preview pagination', result: 'Page breaks shown in preview', progress: '80' },
      { task: 'Template quality pass', result: 'HR templates rebuilt', progress: '60' },
    ],
    plan: [
      { task: 'Finish remaining templates', due: '2026-12-31', owner: 'Alex Kim' },
      { task: 'Auto-download after payment', due: '2026-12-26', owner: 'Sam Lee' },
    ],
    risks: 'Test payments write to the production database; we need a dedicated test account',
  },
  'us-nda': {
    effective: '2026-12-22',
    partyA: 'Saebyeok Solutions Inc., a Delaware corporation', partyAAddr: '100 Market St, Suite 300, San Francisco, CA 94105', partyASigner: 'Jane Park, CEO',
    partyB: 'Hanbit Design LLC, a California limited liability company', partyBAddr: '2200 Wilshire Blvd, Los Angeles, CA 90057', partyBSigner: 'Chris Yoon, Managing Member',
    purpose: 'evaluating a potential website redesign and development partnership',
    venue: 'San Francisco County, California',
    [REGION_KEY]: 'CA',
  },
};
