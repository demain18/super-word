/**
 * 미국 양식 6차(거래, 사업 6종). 2026-12 미국 서식 사이트 인기 목록과 검색 수요로 골랐다(docs/TEMPLATES.md 6절, 7절).
 * 문서는 영어, 기본 설명은 한국어(text.en, text.ja에 번역).
 */
import type { Block, FieldDef, Inline, Issue, ItemRow, TemplateDef, Values } from '../types';
import { REGION_KEY, usState } from '../regions';
import { F, bodyCell, bullets, clause, col, form, formGroup, itemsTable, kvRows, lines, note, pageBreak, para, section, signature, stack, table, title } from './kit';
import { governingState, lineTotal, regionOf, usd } from './us';
import { lowIn, num, orderIssue, stateIssue, trim, val, type Ctx } from './us-law';

const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => trim(x)));
const opt = (ctx: Ctx, field: string, blocks: () => Block[]): Block[] => (ctx.has(field) ? blocks() : []);
const cents = (n: number) => Math.round(n * 100) / 100;
const sum = (rows: ItemRow[], f: (r: ItemRow) => number) => cents(rows.reduce((a, r) => a + (Number.isFinite(f(r)) ? f(r) : 0), 0));
const otherState = (group: string): FieldDef => F.text('otherState', 'Governing law state', { group, hint: 'Used only when "Other state" is selected at the top', showIf: (v) => !usState(regionOf(v)) });
/** 번호가 이어지는 조항. 본문은 문단이나 목록, 또는 이미 만든 블록 */
const writer = (ctx: Ctx) => {
  let n = 0;
  return (id: string, h: string, body: string | string[] | Inline[]): Block[] => [
    clause(id, `${++n}. ${h}`),
    typeof body === 'string' ? para(ctx, `${id}-b`, body) : typeof body[0] === 'string' ? bullets(ctx, `${id}-b`, body as string[], true) : { id: `${id}-b`, type: 'paragraph', runs: body as Inline[] },
  ];
};

/* ══════════════════════════════════════════════
 * 1. Service Agreement
 * ══════════════════════════════════════════════ */

export const usService: TemplateDef = {
  id: 'us-service-agreement',
  name: 'Service Agreement',
  category: 'trade',
  country: 'US',
  locale: 'en',
  layout: 'contract',
  summary: '미국 고객과 맺는 용역계약서. 업무 범위와 단계별 대금, 검수, 변경 요청, 결과물 권리, 책임 한도와 해지 조항까지',
  about: ['고정 금액, 시간당, 월정액 가운데 고르면 대금 조항이 바뀌어요', '단계별 지급표 합계가 총액과 다르면 알려 줘요', '결과물 권리를 고객에게 넘길지 사용권만 줄지 골라요', '검수 기간과 변경 요청 절차로 끝없는 수정을 막아요'],
  text: {
    en: { summary: 'Client service agreement with scope, payment schedule, acceptance, change requests, ownership, liability cap and termination', about: ['Fixed fee, hourly rate or monthly retainer', 'Warns when the payment schedule does not add up to the fee', 'Choose whether the client owns the work or receives a license', 'Acceptance period and change requests keep the scope under control'] },
    ja: { summary: 'アメリカの顧客と結ぶ業務委託契約書。業務範囲、段階別の支払い、検収、変更依頼、成果物の権利、責任の上限と解除まで', about: ['固定額、時間単価、月額から選ぶと報酬条項が変わります', '支払予定の合計が総額と違うとお知らせ', '成果物の権利を譲渡するか使用許諾にするか選択', '検収期間と変更手続きで際限のない修正を防ぎます'] },
  },
  risk: 'high',
  company: { name: 'provider', addr: 'providerAddr' },
  fields: [
    F.date('effective', 'Effective date', { required: true, group: 'Parties' }),
    F.text('provider', 'Service provider (you)', { required: true, group: 'Parties' }),
    F.text('providerAddr', 'Provider address', { group: 'Parties' }),
    F.text('providerSigner', 'Provider signer', { group: 'Parties', placeholder: 'Name, Title' }),
    F.text('client', 'Client', { required: true, group: 'Parties' }),
    F.text('clientAddr', 'Client address', { group: 'Parties' }),
    F.text('clientSigner', 'Client signer', { group: 'Parties', placeholder: 'Name, Title' }),
    F.area('services', 'Services', { required: true, group: 'Scope', hint: 'One service per line' }),
    F.area('exclusions', 'Not included', { group: 'Scope', placeholder: 'Photography\nHosting fees' }),
    F.num('acceptDays', 'Review period (days)', { group: 'Scope', default: '7' }),
    F.select('feeType', 'Fee type', [['fixed', 'Fixed fee'], ['hourly', 'Hourly rate'], ['monthly', 'Monthly retainer']], { group: 'Fees' }),
    F.money('fee', 'Amount', { required: true, group: 'Fees' }),
    F.items('schedule', 'Payment schedule', [col('stage', 'Payment', 'text', { width: 46, required: true }), col('due', 'Due', 'text', { width: 30 }), col('amount', 'Amount', 'money', { width: 24 })], { group: 'Fees', emptyRows: 3, showIf: (v) => (v.feeType ?? 'fixed') === 'fixed' }),
    F.num('netDays', 'Pay invoices within (days)', { group: 'Fees', default: '30' }),
    F.num('lateRate', 'Late charge (% per month)', { group: 'Fees', hint: 'Leave blank for none' }),
    F.date('endDate', 'End date', { group: 'Term', hint: 'Leave blank to continue until the services are complete' }),
    F.num('noticeDays', 'Termination notice (days)', { group: 'Term', default: '30' }),
    F.select('ownership', 'Ownership of the work', [['client', 'Client owns it after full payment'], ['license', 'Provider keeps it and grants a license']], { group: 'Term' }),
    F.text('venue', 'Courts located in', { group: 'Governing law', placeholder: 'King County' }),
    otherState('Governing law'),
  ],
  build(ctx) {
    const v = ctx.values;
    const art = writer(ctx);
    const type = String(v.feeType ?? 'fixed');
    const rows = ctx.items('schedule');
    const withTable = type === 'fixed' && (rows.length > 0 || !ctx.has('fee'));
    const pay =
      type === 'hourly'
        ? 'Client will pay Provider {{fee|the rate}} per hour for time spent on the Services. Provider will invoice monthly with a summary of the hours worked.'
        : type === 'monthly'
          ? 'Client will pay Provider {{fee|the monthly fee}} per month, invoiced on the first day of each month. The fee is prorated for a partial month.'
          : `Client will pay Provider a fixed fee of {{fee|the fee}} for the Services${withTable ? ', in the payments shown below' : ', invoiced when the Services are complete'}.`;
    return [
      title('SERVICE AGREEMENT'),
      para(ctx, 'intro', 'This Service Agreement (the "Agreement") is made as of {{effective|Effective Date}} between {{provider|Provider}}, located at {{providerAddr|address}} ("Provider"), and {{client|Client}}, located at {{clientAddr|address}} ("Client").'),
      ...art('services', 'Services', 'Provider will perform the following services (the "Services") with reasonable skill and care:'),
      lines(ctx, 'services-l', 'services'),
      ...opt(ctx, 'exclusions', () => [para(ctx, 'excl-i', 'The Services do not include:'), lines(ctx, 'excl', 'exclusions')]),
      ...art('fees', 'Fees and Payment', pay),
      ...(withTable ? [itemsTable(ctx, 'schedule', 'schedule', { foot: [{ label: 'Total', value: [{ text: usd(sum(rows, (r) => num(r.amount))), bold: true }] }] })] : []),
      para(ctx, 'pay-t', `Client will pay each undisputed invoice within {{netDays|30}} days of receipt.${num(v.lateRate) > 0 ? ' Late amounts bear a charge of {{lateRate}}% per month, or the highest rate the law allows if lower.' : ''} Fees do not include sales tax, which Client will pay where it applies.`),
      ...art('changes', 'Changes', 'Either party may request a change to the Services. A change takes effect only when both parties approve its effect on price and schedule in writing, including by email.'),
      ...art('client', 'Client Responsibilities', 'Client will provide the information, access, materials and decisions Provider reasonably needs, on time. Deadlines move by the length of any delay Client causes.'),
      ...art('accept', 'Review and Acceptance', 'Client will review each completed part of the Services within {{acceptDays|7}} days of delivery and describe in writing anything that does not meet this Agreement. Provider will correct it at no charge. Work that Client does not reject within that time is accepted.'),
      ...art(
        'own',
        'Ownership',
        v.ownership === 'license'
          ? 'Provider keeps all rights in the materials it creates. After full payment, Client receives a perpetual, non-exclusive license to use the delivered materials in its own business.'
          : 'After full payment, Provider assigns to Client all rights in the final materials created for Client. Provider keeps its existing tools, templates and know-how, and grants Client a perpetual license to use any of them included in the final materials.'
      ),
      ...art('conf', 'Confidentiality', 'Each party will keep the other\'s non-public information confidential, use it only for this Agreement, and protect it with reasonable care. This duty lasts for two years after this Agreement ends, and for trade secrets as long as they remain trade secrets.'),
      ...art('rel', 'Independent Contractor', 'Provider is an independent contractor. Provider controls how the Services are performed and is responsible for its own staff, tools, insurance and taxes.'),
      ...art('term', 'Term and Termination', [
        'This Agreement begins on {{effective|the Effective Date}} and continues until {{endDate|the Services are complete}}.',
        'Either party may end it on {{noticeDays|30}} days\' written notice, or immediately if the other party materially breaches it and does not correct the breach within 10 days after written notice.',
        'Client will pay for Services performed and approved expenses incurred before the termination date. Provider will refund any prepaid fee for Services not performed.',
      ]),
      ...art('liab', 'Warranty and Liability', [
        'Provider will correct Services that do not meet this Agreement if Client reports the problem within 30 days after delivery. Except as stated in this Agreement, Provider makes no other warranties.',
        'Neither party is liable for indirect or consequential losses, and each party\'s total liability is limited to the fees paid and payable under this Agreement. These limits do not apply to payment duties, breach of confidentiality, or losses that cannot be limited by law.',
      ]),
      ...art('law', 'Governing Law', [{ text: 'This Agreement is governed by the laws of the State of ' }, governingState(ctx), { text: '. The parties will first try to settle any dispute by good faith discussion. Any lawsuit will be brought in the courts located in ' }, ctx.v('venue', 'County, State'), { text: '.' }]),
      ...art('general', 'General', 'This Agreement is the entire agreement of the parties on its subject and may be changed only in writing. Neither party is responsible for delays caused by events beyond its reasonable control. Neither party may assign this Agreement without the other\'s consent, except to a buyer of its business. It may be signed electronically and in counterparts.'),
      signature(ctx, null, [
        { title: 'PROVIDER', self: true, lines: [['Company', 'provider'], ['Name, title', 'providerSigner'], ['Date', '']] },
        { title: 'CLIENT', lines: [['Company', 'client'], ['Name, title', 'clientSigner'], ['Date', '']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [...stateIssue(v), ...orderIssue(v, 'effective', 'endDate', 'The end date is before the effective date')];
    const rows = rowsOf(v, 'schedule');
    const total = sum(rows, (r) => num(r.amount));
    if ((v.feeType ?? 'fixed') === 'fixed' && rows.length && num(v.fee) > 0 && total !== num(v.fee)) issues.push({ level: 'error', field: 'schedule', message: `The payments add up to ${usd(total)}, but the fee is ${usd(num(v.fee))}` });
    if (num(v.lateRate) > 1.5) issues.push({ level: 'warning', field: 'lateRate', message: 'Late charges above 1.5% per month may exceed the limit in some states' });
    if (num(v.netDays) > 60) issues.push({ level: 'info', field: 'netDays', message: 'Payment terms over 60 days are unusual for services' });
    issues.push({ level: 'info', message: 'Some services, such as home improvement, need a license or a special contract form in many states' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 2. LLC Operating Agreement
 * ══════════════════════════════════════════════ */

const VOTE: Record<string, string> = { majority: 'Members holding more than 50% of the ownership', twothirds: 'Members holding at least two-thirds of the ownership', all: 'all Members' };

/** 지분율. 하나도 안 적었으면 출자액 비율로 계산하고, 마지막 사람에게 반올림 차이를 준다 */
export function ownership(rows: ItemRow[]): number[] {
  if (rows.some((r) => trim(r.share))) return rows.map((r) => num(r.share));
  const total = rows.reduce((a, r) => a + num(r.capital), 0);
  if (!(total > 0)) return rows.map(() => 0);
  const list = rows.map((r) => Math.round((num(r.capital) / total) * 10000) / 100);
  const gap = 100 - list.reduce((a, b) => a + b, 0);
  return list.map((x, i) => (i === list.length - 1 ? cents(x + gap) : x));
}

export const usOperating: TemplateDef = {
  id: 'us-llc-operating-agreement',
  name: 'LLC Operating Agreement',
  category: 'org',
  country: 'US',
  locale: 'en',
  layout: 'contract',
  summary: '미국 LLC 운영계약서. 구성원과 출자, 지분율 계산, 경영 방식과 의결, 이익 배분, 지분 양도, 해산까지',
  about: ['출자액을 넣으면 지분율을 계산하고 합계가 100%인지 확인해요', '구성원 직접 경영과 관리자 경영 가운데 골라요', '1인 LLC와 여러 명이 함께하는 LLC 모두 쓸 수 있어요', '뉴욕의 서면 계약 기한처럼 주별로 챙길 일을 알려 줘요'],
  text: {
    en: { summary: 'LLC operating agreement with members, contributions, ownership, voting, distributions, transfers and dissolution', about: ['Calculates ownership from contributions and checks that it totals 100%', 'Member-managed or manager-managed', 'Works for single-member and multi-member LLCs', 'Points out state steps such as the New York written agreement deadline'] },
    ja: { summary: 'アメリカのLLC運営契約書。メンバーと出資、持分の計算、経営方式と議決、利益分配、持分譲渡、解散まで', about: ['出資額から持分を計算し、合計100%を確認', 'メンバー経営とマネージャー経営から選択', '1人のLLCと複数メンバーのLLCの両方に対応', 'ニューヨークの書面契約の期限など州ごとの注意点をお知らせ'] },
  },
  risk: 'high',
  company: { name: 'llc', addr: 'llcAddr' },
  fields: [
    F.text('llc', 'LLC name', { required: true, group: 'Company', placeholder: 'Harbor Studio LLC' }),
    F.text('llcAddr', 'Principal office', { group: 'Company' }),
    F.date('effective', 'Effective date', { required: true, group: 'Company' }),
    F.date('filed', 'Articles filed on', { group: 'Company' }),
    F.text('purpose', 'Business purpose', { group: 'Company', placeholder: 'design and branding services' }),
    F.text('agent', 'Registered agent and address', { group: 'Company' }),
    F.items('members', 'Members', [col('name', 'Member', 'text', { width: 28, required: true }), col('addr', 'Address', 'text', { width: 36 }), col('capital', 'Contribution', 'money', { width: 20 }), col('share', 'Ownership (%)', 'number', { width: 16 })], { required: true, group: 'Members', emptyRows: 2, hint: 'Leave every ownership box blank to calculate from contributions' }),
    F.select('management', 'Management', [['members', 'By the members'], ['manager', 'By a manager']], { group: 'Management' }),
    F.text('manager', 'Manager', { group: 'Management', showIf: (v) => v.management === 'manager' }),
    F.select('major', 'Major decisions need', [['majority', 'More than 50%'], ['twothirds', 'Two-thirds'], ['all', 'All members']], { group: 'Management' }),
    F.money('limit', 'Spending that needs a vote', { group: 'Management', hint: 'Any single amount above this' }),
    F.select('tax', 'Federal tax treatment', [['partnership', 'Partnership (two or more members)'], ['disregarded', 'Disregarded entity (one member)'], ['scorp', 'S corporation'], ['ccorp', 'C corporation']], { group: 'Money' }),
    F.text('rep', 'Partnership representative', { group: 'Money', showIf: (v) => (v.tax ?? 'partnership') === 'partnership' }),
    F.select('payout', 'Distributions', [['each quarter', 'Each quarter'], ['each year', 'Each year'], ['when approved', 'When approved']], { group: 'Money' }),
    F.num('offerDays', 'Right of first refusal (days)', { group: 'Transfers', default: '30' }),
    otherState('Company'),
  ],
  build(ctx) {
    const v = ctx.values;
    const art = writer(ctx);
    const rows = ctx.items('members');
    const single = rows.length === 1;
    const shares = ownership(rows);
    const byManager = v.management === 'manager';
    const tax = String(v.tax ?? 'partnership');
    const vote = single ? 'the Member' : VOTE[String(v.major ?? 'majority')] ?? VOTE.majority;
    const law = governingState(ctx);
    const total = cents(shares.reduce((a, b) => a + b, 0));
    const parties = rows.length
      ? rows.map((r) => ({ title: 'MEMBER', lines: [{ label: 'Name', value: [{ text: trim(r.name), field: 'members' }] }, { label: 'Date', value: [{ text: '' }] }] }))
      : [0, 1].map(() => ({ title: 'MEMBER', lines: [{ label: 'Name', value: [{ text: '' }] }, { label: 'Date', value: [{ text: '' }] }] }));
    return [
      title('LLC OPERATING AGREEMENT'),
      { id: 'intro', type: 'paragraph', runs: [...ctx.t('This Operating Agreement (the "Agreement") of {{llc|LLC name}}, a limited liability company organized under the laws of the State of '), law, ...ctx.t(` (the "Company"), is made as of {{effective|Effective Date}} by the ${single ? 'sole member' : 'members'} listed in Exhibit A (${single ? 'the "Member"' : 'each a "Member"'}).`)] },
      ...art('form', 'Formation and Purpose', [
        `The Company was formed by filing its articles or certificate of formation with the state${ctx.has('filed') ? ' on {{filed}}' : ''}. Its principal office is at {{llcAddr|address}}.`,
        'The purpose of the Company is {{purpose|business purpose}} and any other lawful business.',
        ...(ctx.has('agent') ? ['The registered agent is {{agent}}.'] : []),
      ]),
      ...art('capital', 'Members and Contributions', [
        `${single ? 'The Member has' : 'The Members have'} contributed the amounts and ${single ? 'holds' : 'hold'} the ownership shown in Exhibit A.`,
        'No Member must make further contributions or lend money to the Company. New contributions and new Members require a written amendment of Exhibit A.',
        'The Company will keep a separate capital account for each Member. No interest is paid on contributions, and no Member may withdraw a contribution except as this Agreement allows.',
      ]),
      ...art('manage', 'Management', byManager
        ? ['The Company is managed by {{manager|Manager}} (the "Manager"), who may carry on its ordinary business and sign for it.', `The Manager serves until resignation or removal. ${single ? 'The Member' : 'Members holding more than 50% of the ownership'} may remove or replace the Manager by written notice.`]
        : [`The Company is managed by its ${single ? 'Member' : 'Members'}. ${single ? 'The Member may' : 'Each Member may'} carry on its ordinary business and sign for it.`, ...(single ? [] : ['Unless this Agreement says otherwise, decisions are made by Members holding more than 50% of the ownership. Members vote in proportion to ownership.'])]),
      ...art('major', 'Major Decisions', `The following need the written approval of ${vote}:`),
      bullets(ctx, 'major-l', [
        'selling, merging or dissolving the Company, or selling most of its assets;',
        'admitting a new Member or changing this Agreement;',
        'borrowing money, giving a guarantee or pledging Company property;',
        ...(ctx.has('limit') || !ctx.has('llc') ? ['any single expense or contract above {{limit|amount}}; and'] : ['any contract outside the ordinary course of business; and']),
        'any transaction between the Company and a Member or a Member\'s family or business.',
      ]),
      ...lowIn(art('money', 'Profits, Losses and Distributions', [
        'Profits and losses are allocated to the Members in proportion to ownership, subject to the tax rules that apply.',
        `Available cash, after expenses, debts and reasonable reserves, is distributed in proportion to ownership ${v.payout === 'when approved' ? 'when approved by those who manage the Company' : '{{payout|each quarter}}'}. No distribution may be made if it would leave the Company unable to pay its debts.`,
        ...(tax === 'partnership' || tax === 'scorp' ? ['If cash allows, the Company will distribute enough each year for the Members to pay income tax on their share of its profits.'] : []),
      ]), 'payout'),
      ...art(
        'tax',
        'Tax and Records',
        `The Company will be treated for federal income tax as ${tax === 'disregarded' ? 'an entity disregarded as separate from its owner' : tax === 'scorp' ? 'an S corporation and will file the election in time' : tax === 'ccorp' ? 'a C corporation and will file the election in time' : 'a partnership'}.${tax === 'partnership' ? ' {{rep|Name}} is the partnership representative and will keep the Members informed of any tax audit.' : ''} The Company will keep complete books, a separate bank account and copies of its tax returns, and any Member may inspect them on reasonable notice.`
      ),
      ...art('liab', 'Limited Liability and Indemnity', [
        'No Member or Manager is personally liable for the debts of the Company only because of that role.',
        'The Company will indemnify a Member or Manager against losses from acts done in good faith for the Company, but not from fraud, willful misconduct, gross negligence or a knowing violation of law.',
      ]),
      ...art('transfer', 'Transfers and Departure', single
        ? ['The Member may transfer all or part of the ownership at any time by written assignment. If the Member dies or loses capacity, the Member\'s legal representative may act for the Company and name a new Member.']
        : [
            'A Member may not sell, give or pledge ownership without the approval required for major decisions.',
            'Before selling to an outsider, a Member must offer the ownership to the other Members in writing on the same terms. They have {{offerDays|30}} days to accept, in proportion to their ownership.',
            'If a Member dies, becomes bankrupt or withdraws, the Company or the other Members may buy that ownership at fair value. If the parties cannot agree on the value within 60 days, an independent appraiser will set it, and the Company will pay the appraiser.',
          ]),
      ...art('end', 'Dissolution', `The Company dissolves on the written approval of ${vote} or as the law requires. Its assets are used first to pay debts and the costs of closing, then to return contributions not yet repaid, and any balance goes to the ${single ? 'Member' : 'Members in proportion to ownership'}.`),
      ...art('law', 'General', [{ text: 'This Agreement is governed by the laws of the State of ' }, law, { text: '. It replaces any earlier operating agreement and binds the heirs and permitted successors of each Member. If any part is unenforceable, the rest remains in effect. It may be signed electronically.' }]),
      { id: 'signature', type: 'signature', parties: [...parties, ...(byManager ? [{ title: 'MANAGER', lines: [{ label: 'Name', value: val(ctx, 'manager') }, { label: 'Date', value: [{ text: '' }] }] }] : [])] },
      pageBreak('ex-p'),
      clause('ex-h', 'Exhibit A. Members, Contributions and Ownership'),
      table(
        'members',
        ['Member', 'Address', 'Contribution', 'Ownership'],
        rows.length ? rows.map((r, i) => [[{ text: trim(r.name), field: 'members' }], [{ text: trim(r.addr), field: 'members' }], num(r.capital) > 0 ? usd(num(r.capital)) : '', shares[i] > 0 ? `${shares[i]}%` : '']) : [['', '', '', ''], ['', '', '', ''], ['', '', '', '']],
        { widths: [28, 38, 18, 16], align: ['left', 'left', 'right', 'right'], foot: rows.length ? [{ label: `Total contributions ${usd(sum(rows, (r) => num(r.capital)))}`, value: [{ text: total > 0 ? `${total}%` : '', bold: true }] }] : [{ label: 'Total', value: [{ text: '' }] }] }
      ),
      note(ctx, 'ex-n', 'Contributions may be cash, property or services. Describe and value any contribution other than cash. Update and sign this exhibit whenever ownership changes.'),
    ];
  },
  validate(v) {
    const issues: Issue[] = [...stateIssue(v)];
    const st = regionOf(v);
    const rows = rowsOf(v, 'members');
    const total = cents(ownership(rows).reduce((a, b) => a + b, 0));
    if (rows.length && total === 0) issues.push({ level: 'error', field: 'members', message: 'Enter contributions or ownership percentages' });
    else if (rows.length && Math.abs(total - 100) > 0.01) issues.push({ level: 'error', field: 'members', message: `Ownership adds up to ${total}%. It must be 100%` });
    const tax = String(v.tax ?? 'partnership');
    if (rows.length === 1 && tax === 'partnership') issues.push({ level: 'error', field: 'tax', message: 'An LLC with one member cannot be taxed as a partnership. Choose disregarded entity, or a corporation' });
    if (rows.length > 1 && tax === 'disregarded') issues.push({ level: 'error', field: 'tax', message: 'An LLC with two or more members cannot be a disregarded entity' });
    if (tax === 'scorp') issues.push({ level: 'warning', field: 'tax', message: 'An S corporation has limits on who can own it and must pay distributions strictly by ownership. Ask a tax adviser before the election' });
    if (v.management === 'manager' && !trim(v.manager)) issues.push({ level: 'error', field: 'manager', message: 'Enter the manager' });
    if (rows.length === 2 && v.major !== 'all' && ownership(rows).every((x) => x === 50)) issues.push({ level: 'warning', field: 'major', message: 'With a 50/50 split neither member can decide alone. Agree in advance how to break a tie' });
    if (st === 'NY') issues.push({ level: 'warning', message: 'New York requires a written operating agreement within 90 days after the articles are filed, and a newspaper notice of formation within 120 days' });
    issues.push(...orderIssue(v, 'filed', 'effective', 'The agreement is dated before the articles were filed. Check both dates').map((x) => ({ ...x, level: 'info' as const })));
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 3. Letter of Intent
 * ══════════════════════════════════════════════ */

const DEAL: Record<string, string> = {
  assets: 'the purchase of the business assets described below',
  equity: 'the purchase of ownership interests in the business described below',
  venture: 'a joint business venture as described below',
  other: 'the transaction described below',
};

export const usIntent: TemplateDef = {
  id: 'us-letter-of-intent',
  name: 'Letter of Intent',
  category: 'trade',
  country: 'US',
  locale: 'en',
  layout: 'contract',
  summary: '영문 인수, 협력 의향서(LOI). 거래 내용과 금액, 실사, 독점 협상 기간, 구속력 있는 조항과 없는 조항 구분까지',
  about: ['구속력이 없는 조건과 있는 조건(비밀유지, 독점 협상)을 나눠 적어요', '자산 인수, 지분 인수, 공동 사업 가운데 골라요', '계약금과 잔금을 계산해 표로 보여 줘요', '독점 협상과 실사 기간이 거래 종결일과 맞는지 확인해요'],
  text: {
    en: { summary: 'Business letter of intent with proposed price, due diligence, exclusivity and a clear split between binding and non-binding terms', about: ['Separates non-binding terms from binding ones such as confidentiality and exclusivity', 'Asset purchase, ownership purchase or joint venture', 'Calculates the balance due at closing', 'Checks the due diligence period against the closing date'] },
    ja: { summary: '英文の買収、提携の意向書(LOI)。取引内容と金額、デューデリジェンス、独占交渉期間、拘束力の有無の区分まで', about: ['拘束力のない条件とある条件(秘密保持、独占交渉)を区別', '資産買収、持分買収、共同事業から選択', '手付金と残金を計算して表に表示', '調査期間とクロージング日の整合を確認'] },
  },
  risk: 'high',
  company: { name: 'sender', addr: 'senderAddr' },
  fields: [
    F.date('date', 'Letter date', { required: true, group: 'Parties' }),
    F.text('sender', 'Your company', { required: true, group: 'Parties' }),
    F.area('senderAddr', 'Your address', { group: 'Parties' }),
    F.text('signer', 'Your signer', { group: 'Parties', placeholder: 'Name, Title' }),
    F.text('recipient', 'Other party', { required: true, group: 'Parties' }),
    F.area('recipientAddr', 'Other party address', { group: 'Parties' }),
    F.text('recipientSigner', 'Other party signer', { group: 'Parties', placeholder: 'Name, Title' }),
    F.select('deal', 'Transaction', [['assets', 'Purchase of business assets'], ['equity', 'Purchase of ownership'], ['venture', 'Joint venture'], ['other', 'Other']], { group: 'Deal' }),
    F.area('subject', 'What is included', { required: true, group: 'Deal', placeholder: 'Equipment, inventory, lease and customer list of the bakery at 12 Main Street' }),
    F.money('price', 'Price or contribution', { group: 'Deal' }),
    F.money('deposit', 'Deposit', { group: 'Deal', hint: 'Leave blank for none' }),
    F.area('terms', 'Other key terms', { group: 'Deal', placeholder: 'The seller will help with the handover for 30 days' }),
    F.area('conditions', 'Conditions', { group: 'Process', placeholder: 'Landlord consent to transfer the lease\nFinancing approval' }),
    F.num('ddDays', 'Due diligence (days)', { group: 'Process', default: '30' }),
    F.date('closing', 'Target closing date', { group: 'Process' }),
    F.num('exclusiveDays', 'Exclusivity (days)', { group: 'Process', hint: 'Leave blank for none' }),
    F.date('expires', 'Reply by', { required: true, group: 'Process' }),
    otherState('Process'),
  ],
  build(ctx) {
    const v = ctx.values;
    const art = writer(ctx);
    const [price, deposit] = [num(v.price), num(v.deposit)];
    const exclusive = num(v.exclusiveDays) > 0;
    return [
      title('LETTER OF INTENT'),
      { id: 'head', type: 'paragraph', runs: stack(ctx, 'sender', 'senderAddr') },
      para(ctx, 'date', '{{date|Date}}'),
      { id: 'to', type: 'paragraph', runs: stack(ctx, 'recipient', 'recipientAddr') },
      para(ctx, 'open', `This letter states the terms on which {{sender|Your company}} ("we") and {{recipient|Other party}} ("you") intend to negotiate ${DEAL[String(v.deal ?? 'assets')] ?? DEAL.other} (the "Transaction").`),
      section('part-a', 'Part A. Proposed terms (not binding)'),
      ...art('subject', 'Transaction', '{{subject|What is included}}'),
      ...art('price', 'Price and Payment', 'The proposed price is as follows, subject to the due diligence below:'),
      kvRows('price-t', [
        ['Total price', [{ ...ctx.v('price', 'Amount'), bold: true }]],
        ['Deposit', ctx.has('price') && !ctx.has('deposit') ? [{ text: 'None', field: 'deposit' }] : val(ctx, 'deposit', 'Amount')],
        ['Due at closing', price > 0 ? [{ text: usd(cents(price - deposit)) }] : [{ text: '' }]],
        ['Target closing', val(ctx, 'closing', 'Date')],
      ]),
      ...opt(ctx, 'terms', () => [...art('terms', 'Other Key Terms', 'The parties also expect that:'), lines(ctx, 'terms-l', 'terms')]),
      ...art('cond', 'Conditions', 'The Transaction depends on a signed final agreement and on the following:'),
      bullets(ctx, 'cond-l', [...(ctx.has('conditions') ? ctx.s('conditions').split('\n').map((s) => s.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean) : []), 'Our satisfactory review of the financial, legal and business records.', 'Any approvals the parties need from owners, lenders or public authorities.']),
      section('part-b', 'Part B. Binding terms'),
      ...art('access', 'Due Diligence', 'For {{ddDays|30}} days after you accept this letter, you will give us and our advisers reasonable access to the records and property related to the Transaction.'),
      ...(exclusive ? art('exclusive', 'Exclusivity', 'For {{exclusiveDays}} days after you accept this letter, you will not seek, discuss or accept another offer for the subject of the Transaction.') : []),
      ...art('conf', 'Confidentiality', 'Each party will keep this letter, the negotiations and all non-public information it receives confidential, will use it only to evaluate the Transaction, and will return or destroy it on request if the Transaction does not close.'),
      ...art('costs', 'Costs', 'Each party pays its own costs, whether or not the Transaction closes.'),
      ...(deposit > 0 ? art('dep', 'Deposit', 'The deposit of {{deposit}} is payable only under the final agreement or a signed escrow agreement. It is fully refundable if no final agreement is signed.') : []),
      ...art('nonbinding', 'No Other Obligation', `Only Part B of this letter is binding. Part A is a statement of intent and does not create a duty to complete the Transaction or to negotiate on particular terms. Either party may end the negotiations at any time by written notice${exclusive ? ', without ending the exclusivity period early' : ''}.`),
      ...art('law', 'Governing Law and Expiration', [{ text: 'Part B is governed by the laws of the State of ' }, governingState(ctx), { text: '. This letter expires if you do not sign and return it by ' }, ctx.v('expires', 'reply date'), { text: '.' }]),
      signature(ctx, null, [
        { title: 'SENT BY', self: true, lines: [['Company', 'sender'], ['Name, title', 'signer'], ['Date', '']] },
        { title: 'ACCEPTED BY', lines: [['Company', 'recipient'], ['Name, title', 'recipientSigner'], ['Date', '']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [...stateIssue(v), ...orderIssue(v, 'date', 'expires', 'The reply date is before the letter date'), ...orderIssue(v, 'expires', 'closing', 'The closing date is before the reply date')];
    if (num(v.deposit) > num(v.price) && num(v.price) > 0) issues.push({ level: 'error', field: 'deposit', message: 'The deposit is larger than the price' });
    const [a, b] = [Date.parse(trim(v.expires)), Date.parse(trim(v.closing))];
    if (Number.isFinite(a) && Number.isFinite(b) && b >= a && (b - a) / 86400000 < num(v.ddDays)) issues.push({ level: 'warning', field: 'closing', message: 'Due diligence may still be open on the closing date' });
    if (num(v.exclusiveDays) > 90) issues.push({ level: 'info', field: 'exclusiveDays', message: 'Exclusivity is usually 30 to 90 days' });
    if (v.deal === 'equity') issues.push({ level: 'info', field: 'deal', message: 'Selling ownership interests can involve securities law. Ask a lawyer before the final agreement' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 4. Business Plan
 * ══════════════════════════════════════════════ */

const YEARS = ['Year 1', 'Year 2', 'Year 3'];
export const planYear = (r: ItemRow) => {
  const gross = cents(num(r.revenue) - num(r.cost));
  return { gross, margin: num(r.revenue) > 0 ? Math.round((gross / num(r.revenue)) * 100) : 0, net: cents(gross - num(r.expense)) };
};
const signed = (n: number) => (n < 0 ? `(${usd(-n)})` : usd(n));

export const usBusinessPlan: TemplateDef = {
  id: 'us-business-plan',
  name: 'Business Plan',
  category: 'biz',
  country: 'US',
  locale: 'en',
  layout: 'report',
  summary: '미국 중소기업청(SBA) 구성에 맞춘 영문 사업계획서. 요약, 시장 분석, 마케팅, 자금 요청, 3년 손익 전망까지',
  about: ['SBA가 안내하는 표준 사업계획서의 장 순서를 따랐어요', '매출, 원가, 운영비로 매출총이익과 영업이익을 계산해요', '자금 용도 합계가 요청 금액과 맞는지 확인해요', '은행 대출과 투자 검토에 함께 쓸 수 있어요'],
  text: {
    en: { summary: 'Business plan in the SBA order: executive summary, market analysis, organization, marketing, funding request and 3-year projections', about: ['Follows the section order the SBA describes for a traditional plan', 'Calculates gross profit, margin and operating profit', 'Checks that the use of funds matches the amount requested', 'Works for bank loans and investors'] },
    ja: { summary: '米国中小企業庁(SBA)の構成に沿った英文の事業計画書。要約、市場分析、マーケティング、資金要請、3年の損益見通しまで', about: ['SBAが案内する標準的な章の順序', '売上、原価、経費から粗利益と営業利益を計算', '資金使途の合計と要請額が合うか確認', '銀行融資と投資の検討に使えます'] },
  },
  risk: 'low',
  company: { name: 'company', addr: 'addr', email: 'email' },
  fields: [
    F.text('company', 'Business name', { required: true, group: 'Business' }),
    F.text('tagline', 'One-line description', { required: true, group: 'Business', placeholder: 'A neighborhood bakery with online preorders' }),
    F.text('owner', 'Owner or founder', { group: 'Business' }),
    F.text('structure', 'Legal structure', { group: 'Business', placeholder: 'LLC, formed in 2026' }),
    F.text('addr', 'Location', { group: 'Business' }),
    F.text('email', 'Contact', { group: 'Business' }),
    F.date('date', 'Date', { group: 'Business' }),
    F.area('summary', 'Executive summary', { required: true, group: 'Plan', hint: 'Write this last: what you sell, to whom, why you will win and what you need' }),
    F.area('problem', 'Customer problem', { group: 'Plan' }),
    F.area('advantage', 'Your advantage', { group: 'Plan' }),
    F.area('market', 'Target market and size', { group: 'Market', hint: 'Give the source of each number' }),
    F.items('rivals', 'Competitors', [col('name', 'Competitor', 'text', { width: 26, required: true }), col('strength', 'What they do well', 'text', { width: 37 }), col('gap', 'How you differ', 'text', { width: 37 })], { group: 'Market', emptyRows: 3 }),
    F.items('team', 'Team', [col('name', 'Name', 'text', { width: 24, required: true }), col('role', 'Role', 'text', { width: 24 }), col('background', 'Experience', 'text', { width: 52 })], { group: 'Team', emptyRows: 3 }),
    F.items('products', 'Products or services', [col('name', 'Product or service', 'text', { width: 34, required: true }), col('price', 'Price', 'text', { width: 20, align: 'right' }), col('detail', 'Description', 'text', { width: 46 })], { group: 'Products', emptyRows: 3 }),
    F.area('marketing', 'Marketing and sales', { group: 'Marketing' }),
    F.items('milestones', 'Milestones', [col('when', 'When', 'text', { width: 22, required: true }), col('goal', 'Goal', 'text', { width: 48 }), col('measure', 'Measure', 'text', { width: 30 })], { group: 'Marketing', emptyRows: 3 }),
    F.money('request', 'Funding requested', { group: 'Funding' }),
    F.text('repayment', 'Type and repayment', { group: 'Funding', placeholder: 'Five-year bank loan, repaid monthly from operating cash' }),
    F.items('funds', 'Use of funds', [col('use', 'Use', 'text', { width: 60, required: true }), col('amount', 'Amount', 'money', { width: 22 })], { group: 'Funding', emptyRows: 4 }),
    F.items('years', 'Financial projections', [col('year', 'Period', 'text', { width: 14, required: true }), col('revenue', 'Revenue', 'money', { width: 17 }), col('cost', 'Cost of sales', 'money', { width: 17 }), col('expense', 'Operating expenses', 'money', { width: 18 })], { group: 'Financials', emptyRows: 3 }),
    F.area('assumptions', 'Key assumptions', { group: 'Financials' }),
  ],
  build(ctx) {
    const funds = ctx.items('funds');
    const total = sum(funds, (r) => num(r.amount));
    const years = ctx.items('years');
    const box = (id: string, field: string, tall: number, label = '') => form(id, [formGroup('', [[bodyCell(ctx, label, field, tall, label ? '-' : '')]])]);
    return [
      { id: 'cover', type: 'cover', title: 'BUSINESS PLAN', sub: [ctx.v('tagline', 'One-line description')], lines: [{ label: 'Prepared by', value: val(ctx, 'owner') }, { label: 'Date', value: val(ctx, 'date') }, { label: 'Contact', value: val(ctx, 'email') }], org: [ctx.v('company', 'Business name')] },
      section('h-1', '1. Executive summary'),
      box('summary', 'summary', 42),
      section('h-2', '2. Company description'),
      form('company', [formGroup('', [[['Business', val(ctx, 'company')], ['Structure', val(ctx, 'structure')]], [['Location', val(ctx, 'addr')]], [bodyCell(ctx, 'Customer\nproblem', 'problem', 26)], [bodyCell(ctx, 'Our\nadvantage', 'advantage', 26)]])]),
      section('h-3', '3. Market analysis'),
      box('market', 'market', 30),
      itemsTable(ctx, 'rivals', 'rivals'),
      section('h-4', '4. Organization and management'),
      itemsTable(ctx, 'team', 'team'),
      section('h-5', '5. Products and services'),
      itemsTable(ctx, 'products', 'products'),
      section('h-6', '6. Marketing and sales'),
      form('marketing', [formGroup('', [[bodyCell(ctx, '', 'marketing', 26)]])]),
      itemsTable(ctx, 'milestones', 'milestones'),
      section('h-7', '7. Funding request'),
      kvRows('request', [['Amount requested', [{ ...ctx.v('request', 'Amount'), bold: true }]], ['Type and repayment', val(ctx, 'repayment')]], 1),
      itemsTable(ctx, 'funds', 'funds', { extra: [{ label: 'Share', width: 18, value: (r) => (total > 0 ? `${Math.round((num(r.amount) / total) * 100)}%` : '') }], foot: [{ label: 'Total', at: 1, value: [{ text: usd(total), bold: true }] }] }),
      section('h-8', '8. Financial projections'),
      years.length
        ? itemsTable(ctx, 'years', 'years', { extra: [{ label: 'Gross profit', width: 18, value: (r) => `${signed(planYear(r).gross)}\n(${planYear(r).margin}%)` }, { label: 'Operating profit', width: 18, value: (r) => signed(planYear(r).net) }] })
        : table('years', ['Period', 'Revenue', 'Cost of sales', 'Operating expenses', 'Gross profit', 'Operating profit'], YEARS.map((y) => [y, '', '', '', '', '']), { widths: [14, 17, 17, 18, 18, 18], align: ['left', 'right', 'right', 'right', 'right', 'right'] }),
      form('assume', [formGroup('', [[bodyCell(ctx, 'Key\nassumptions', 'assumptions', 24)]])]),
      note(ctx, 'fin-n', 'Operating profit is before interest and income tax. Projections are estimates, and actual results may differ.'),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const total = sum(rowsOf(v, 'funds'), (r) => num(r.amount));
    if (num(v.request) > 0 && total > 0 && total !== num(v.request)) issues.push({ level: 'warning', field: 'funds', message: `The use of funds adds up to ${usd(total)}, but the request is ${usd(num(v.request))}` });
    const years = rowsOf(v, 'years');
    if (years.length && years.every((r) => planYear(r).net < 0)) issues.push({ level: 'warning', field: 'years', message: 'Every period shows a loss. Lenders will ask when the business breaks even' });
    if (years.some((r) => num(r.revenue) > 0 && !trim(r.expense))) issues.push({ level: 'warning', field: 'years', message: 'Enter operating expenses for each period' });
    if (years.length && !trim(v.assumptions)) issues.push({ level: 'info', field: 'assumptions', message: 'Explain how you reached the revenue numbers' });
    if (trim(v.market) && !/\d/.test(trim(v.market))) issues.push({ level: 'info', field: 'market', message: 'Add a market size number and its source' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 5. Work Order
 * ══════════════════════════════════════════════ */

const PRIORITY: Array<[string, string]> = [['', 'Choose one'], ['standard', 'Standard'], ['urgent', 'Urgent'], ['emergency', 'Emergency']];

export function workTotals(v: Values) {
  const labor = sum(rowsOf(v, 'labor'), lineTotal);
  const parts = sum(rowsOf(v, 'parts'), lineTotal);
  const base = v.taxOn === 'all' ? labor + parts : parts;
  const tax = cents((base * num(v.taxRate)) / 100);
  return { labor, parts, tax, total: cents(labor + parts + tax) };
}

export const usWorkOrder: TemplateDef = {
  id: 'us-work-order',
  name: 'Work Order',
  category: 'ops',
  country: 'US',
  locale: 'en',
  layout: 'form',
  parts: ['Order number, schedule and priority', 'Company, customer and job location', 'Work requested', 'Labor and materials', 'Totals', 'Customer authorization and completion'],
  summary: '영문 작업 지시서. 고객과 현장, 요청 작업, 인건비와 자재비 계산, 작업 전 승인과 완료 확인 서명까지',
  about: ['인건비와 자재비를 따로 넣으면 소계, 세금, 합계를 계산해요', '세금을 자재에만 매길지 전체에 매길지 골라요', '긴급도와 방문 일정, 담당 기사를 한눈에 볼 수 있어요', '작업 전 승인과 완료 확인 서명을 나눠 받아요'],
  text: {
    en: { summary: 'Work order with customer, job location, work requested, labor and materials totals, authorization and completion sign-off', about: ['Calculates labor, materials, tax and total', 'Apply tax to materials only or to everything', 'Shows priority, schedule and technician at a glance', 'Separate signatures for authorization and completion'] },
    ja: { summary: '英文の作業指示書。顧客と現場、依頼作業、人件費と材料費の計算、作業前の承認と完了確認の署名まで', about: ['人件費と材料費から小計、税、合計を計算', '課税対象を材料のみか全体か選択', '優先度、訪問予定、担当者をひと目で確認', '作業前の承認と完了確認の署名欄を分けて用意'] },
  },
  risk: 'low',
  company: { name: 'company', addr: 'companyAddr', tel: 'companyTel' },
  fields: [
    F.text('orderNo', 'Work order No.', { required: true, group: 'Order', placeholder: 'WO-2041' }),
    F.date('date', 'Order date', { required: true, group: 'Order' }),
    F.text('scheduled', 'Scheduled for', { group: 'Order', placeholder: 'Jan 6, 2027, 9 AM' }),
    F.text('tech', 'Assigned to', { group: 'Order' }),
    F.select('priority', 'Priority', PRIORITY, { group: 'Order', default: '' }),
    F.text('company', 'Your company', { required: true, group: 'Company' }),
    F.area('companyAddr', 'Company address', { group: 'Company' }),
    F.text('companyTel', 'Company phone', { group: 'Company' }),
    F.text('customer', 'Customer', { required: true, group: 'Customer' }),
    F.area('customerAddr', 'Customer address', { group: 'Customer' }),
    F.text('customerTel', 'Customer phone', { group: 'Customer' }),
    F.area('site', 'Job location', { group: 'Customer', hint: 'If different from the customer address' }),
    F.area('work', 'Work requested', { required: true, group: 'Work' }),
    F.items('labor', 'Labor', [col('desc', 'Labor', 'text', { width: 48, required: true }), col('qty', 'Hours', 'number', { width: 14 }), col('rate', 'Rate', 'money', { width: 18 })], { group: 'Work', emptyRows: 2 }),
    F.items('parts', 'Materials', [col('desc', 'Materials', 'text', { width: 48, required: true }), col('qty', 'Qty', 'number', { width: 14 }), col('rate', 'Unit price', 'money', { width: 18 })], { group: 'Work', emptyRows: 3 }),
    F.num('taxRate', 'Sales tax (%)', { group: 'Work' }),
    F.select('taxOn', 'Tax applies to', [['parts', 'Materials only'], ['all', 'Labor and materials']], { group: 'Work' }),
    F.area('notes', 'Technician notes', { group: 'Completion' }),
  ],
  build(ctx) {
    const t = workTotals(ctx.values);
    const empty = !ctx.items('labor').length && !ctx.items('parts').length;
    const money = (n: number) => [{ text: empty ? '' : usd(n) }];
    const cur = trim(ctx.values.priority);
    const extra = [{ label: 'Amount', width: 20, value: (r: ItemRow) => (Number.isFinite(lineTotal(r)) ? usd(lineTotal(r)) : '') }];
    return [
      title('WORK ORDER'),
      form('meta', [
        formGroup('', [
          [['Order No.', val(ctx, 'orderNo')], ['Order date', val(ctx, 'date')]],
          [['Assigned to', val(ctx, 'tech')], ['Scheduled', val(ctx, 'scheduled', 'Date and time')]],
          [['Priority', [{ text: PRIORITY.filter(([id]) => id).map(([id, l]) => `${id === cur ? '☑' : '☐'}\u00a0${l}`).join('   '), field: 'priority' }]]],
        ]),
      ]),
      table('parties', ['Company', 'Customer', 'Job location'], [[stack(ctx, 'company', 'companyAddr', 'companyTel'), stack(ctx, 'customer', 'customerAddr', 'customerTel'), ctx.has('customer') && !ctx.has('site') ? [{ text: 'Same as customer address', field: 'site' }] : val(ctx, 'site')]], { widths: [34, 33, 33], top: true }),
      form('work', [formGroup('', [[bodyCell(ctx, 'Work\nrequested', 'work', 20)]])]),
      { ...itemsTable(ctx, 'labor', 'labor', { extra }), join: true } as Block,
      itemsTable(ctx, 'parts', 'parts', {
        extra,
        foot: [...(t.tax > 0 ? [{ label: `Sales tax (${num(ctx.values.taxRate)}%)`, value: money(t.tax) }] : []), { label: empty ? 'Total' : `Total (labor ${usd(t.labor)}, materials ${usd(t.parts)}${t.tax > 0 ? ', tax' : ''})`, value: [{ ...money(t.total)[0], bold: true }] }],
      }),
      ...opt(ctx, 'notes', () => [form('notes', [formGroup('', [[bodyCell(ctx, 'Technician\nnotes', 'notes')]])])]),
      note(ctx, 'auth', 'The customer authorizes the work above. Extra work or cost needs approval first.'),
      signature(ctx, null, [
        { title: 'AUTHORIZED BEFORE WORK', lines: [['Name', 'customer'], ['Date', '']] },
        { title: 'COMPLETED AND ACCEPTED', lines: [['Name', ''], ['Date', '']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    if (!rowsOf(v, 'labor').length && !rowsOf(v, 'parts').length) issues.push({ level: 'info', field: 'labor', message: 'Add labor or materials to calculate the total' });
    if (num(v.taxRate) > 15) issues.push({ level: 'warning', field: 'taxRate', message: 'Sales tax should be between 0% and 15%' });
    const st = usState(regionOf(v));
    if (!trim(v.taxRate) && st) issues.push({ level: 'info', field: 'taxRate', message: `The ${st.name} base sales tax rate is ${st.salesTax}%. States differ on whether labor is taxed` });
    if (rowsOf(v, 'labor').some((r) => trim(r.qty) && !trim(r.rate))) issues.push({ level: 'warning', field: 'labor', message: 'Enter an hourly rate for every labor line' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 6. Packing Slip
 * ══════════════════════════════════════════════ */

export const usPackingSlip: TemplateDef = {
  id: 'us-packing-slip',
  name: 'Packing Slip',
  category: 'trade',
  country: 'US',
  locale: 'en',
  layout: 'form',
  parts: ['Order and shipment details', 'Ship from, ship to', 'Items ordered, shipped and backordered', 'Packages and weight', 'Return instructions'],
  summary: '상자에 넣는 영문 포장 명세서. 주문 수량과 발송 수량, 미발송 수량 계산, 배송 정보와 반품 안내까지',
  about: ['주문 수량에서 발송 수량을 빼 미발송 수량을 계산해요', '선물 배송에도 쓸 수 있게 가격은 넣지 않아요', '발송 수량이 주문보다 많으면 알려 줘요', '상자 수, 무게, 운송장 번호까지 한 장에 담아요'],
  text: {
    en: { summary: 'Packing slip with quantities ordered, shipped and backordered, tracking, package count and return instructions', about: ['Calculates backordered quantities', 'Leaves out prices, so it also works for gifts', 'Warns when more is shipped than ordered', 'Package count, weight and tracking on one page'] },
    ja: { summary: '荷物に同梱する英文の納品明細。注文数、出荷数、未出荷数の計算、配送情報と返品案内まで', about: ['注文数から出荷数を引いて未出荷数を計算', 'ギフト配送にも使えるよう価格は記載しません', '出荷数が注文数を超えるとお知らせ', '箱数、重量、追跡番号を1枚に'] },
  },
  risk: 'low',
  company: { name: 'fromName', addr: 'fromAddr', tel: 'fromTel' },
  fields: [
    F.text('orderNo', 'Order No.', { required: true, group: 'Shipment', placeholder: 'SO-5518' }),
    F.date('orderDate', 'Order date', { group: 'Shipment' }),
    F.date('shipDate', 'Ship date', { required: true, group: 'Shipment' }),
    F.text('shipVia', 'Ship via', { group: 'Shipment', placeholder: 'Ground' }),
    F.text('tracking', 'Tracking No.', { group: 'Shipment' }),
    F.text('poNo', 'Customer PO No.', { group: 'Shipment' }),
    F.text('fromName', 'Ship from', { required: true, group: 'Addresses' }),
    F.area('fromAddr', 'Ship-from address', { group: 'Addresses' }),
    F.text('fromTel', 'Phone or email', { group: 'Addresses' }),
    F.text('toName', 'Ship to', { required: true, group: 'Addresses' }),
    F.area('toAddr', 'Ship-to address', { required: true, group: 'Addresses' }),
    F.items('items', 'Items', [col('sku', 'Item #', 'text', { width: 16 }), col('desc', 'Description', 'text', { width: 44, required: true }), col('ordered', 'Ordered', 'number', { width: 13 }), col('shipped', 'Shipped', 'number', { width: 13 })], { required: true, group: 'Items', emptyRows: 6 }),
    F.num('packages', 'Packages', { group: 'Items' }),
    F.text('weight', 'Total weight', { group: 'Items', placeholder: '18.5 lb' }),
    F.text('packedBy', 'Packed by', { group: 'Items' }),
    F.area('message', 'Message or returns', { group: 'Other', placeholder: 'Returns are accepted within 30 days. Include this slip in the box.' }),
  ],
  build(ctx) {
    const rows = ctx.items('items');
    const units = (k: string) => rows.reduce((a, r) => a + num(r[k]), 0);
    const left = rows.reduce((a, r) => a + Math.max(0, num(r.ordered) - num(r.shipped)), 0);
    return [
      title('PACKING SLIP'),
      kvRows('meta', [['Order No.', val(ctx, 'orderNo')], ['Order date', val(ctx, 'orderDate')], ['Ship date', val(ctx, 'shipDate')], ['Ship via', val(ctx, 'shipVia')], ['Tracking No.', val(ctx, 'tracking')], ['Customer PO', val(ctx, 'poNo')]]),
      table('parties', ['Ship from', 'Ship to'], [[stack(ctx, 'fromName', 'fromAddr', 'fromTel'), stack(ctx, 'toName', 'toAddr')]], { widths: [50, 50], top: true }),
      itemsTable(ctx, 'items', 'items', {
        fill: true,
        extra: [{ label: 'Backordered', width: 17, value: (r) => (trim(r.ordered) && trim(r.shipped) ? String(Math.max(0, num(r.ordered) - num(r.shipped))) : '') }],
        foot: [{ label: `Total units: ordered ${units('ordered')}, shipped ${units('shipped')}, to follow`, value: [{ text: `${left}`, bold: true }] }],
      }),
      form('pack', [formGroup('', [[['Packages', val(ctx, 'packages')], ['Total weight', val(ctx, 'weight')]], [['Packed by', val(ctx, 'packedBy')], ['Checked by', [{ text: '' }]]], [bodyCell(ctx, 'Message or\nreturns', 'message', 18, '')]])]),
      note(ctx, 'check', 'Please check the contents against this slip and report missing or damaged items to the sender within 5 business days. Backordered items ship separately. This is not an invoice.'),
    ];
  },
  validate(v) {
    const issues: Issue[] = [...orderIssue(v, 'orderDate', 'shipDate', 'The ship date is before the order date')];
    rowsOf(v, 'items').forEach((r, i) => {
      if (trim(r.ordered) && num(r.shipped) > num(r.ordered)) issues.push({ level: 'warning', field: 'items', message: `Row ${i + 1}: more shipped than ordered` });
      if (!trim(r.shipped)) issues.push({ level: 'warning', field: 'items', message: `Row ${i + 1}: enter the quantity shipped` });
    });
    if (!trim(v.tracking)) issues.push({ level: 'info', field: 'tracking', message: 'Add the tracking number if you have one' });
    return issues;
  },
};

export const US6 = [usService, usOperating, usIntent, usBusinessPlan, usWorkOrder, usPackingSlip];

/* ── 예시 값(가상 인물과 회사) ───────────────────── */

export const US6_SAMPLES: Record<string, Values> = {
  'us-service-agreement': {
    [REGION_KEY]: 'WA',
    effective: '2026-12-22', provider: 'Harbor Studio LLC', providerAddr: '410 Dock Street, Seattle, WA 98101', providerSigner: 'Alex Kim, Owner', client: 'Lakeside Dental Group, Inc.', clientAddr: '2300 Lake Avenue, Bellevue, WA 98004', clientSigner: 'Morgan Hale, Office Manager',
    services: 'Design and build a website of up to 12 pages\nWrite page text from materials the Client provides\nTrain two staff members to update the site', exclusions: 'Photography\nHosting and domain fees', acceptDays: '7',
    feeType: 'fixed', fee: '14500', schedule: [{ stage: 'Deposit', due: 'On signing', amount: '4500' }, { stage: 'Design approved', due: 'About February 5, 2027', amount: '5000' }, { stage: 'Site launched', due: 'About March 19, 2027', amount: '5000' }],
    netDays: '15', lateRate: '1', endDate: '2027-04-30', noticeDays: '14', ownership: 'client', venue: 'King County',
  },
  'us-llc-operating-agreement': {
    [REGION_KEY]: 'WA',
    llc: 'Harbor Studio LLC', llcAddr: '410 Dock Street, Seattle, WA 98101', effective: '2026-12-22', filed: '2026-12-01', purpose: 'design and branding services', agent: 'Alex Kim, 410 Dock Street, Seattle, WA 98101',
    members: [{ name: 'Alex Kim', addr: '410 Dock Street, Seattle, WA 98101', capital: '30000', share: '' }, { name: 'Sam Lee', addr: '92 Fir Lane, Tacoma, WA 98402', capital: '20000', share: '' }],
    management: 'members', major: 'twothirds', limit: '10000', tax: 'partnership', rep: 'Alex Kim', payout: 'each quarter', offerDays: '30',
  },
  'us-letter-of-intent': {
    [REGION_KEY]: 'MA',
    date: '2026-12-22', sender: 'Harbor Coffee Roasters LLC', senderAddr: '88 Wharf Street\nSalem, MA 01970', signer: 'Casey Nolan, Owner', recipient: 'Oak Hill Bakery, Inc.', recipientAddr: '12 Main Street\nSalem, MA 01970', recipientSigner: 'Robin Hale, President',
    deal: 'assets', subject: 'All equipment, fixtures, inventory, recipes and the trade name of the bakery at 12 Main Street, and the transfer of its store lease. Bank accounts and debts are not included.', price: '185000', deposit: '18500',
    terms: 'The seller will help with the handover for 30 days after closing\nThe buyer will offer jobs to current store staff', conditions: 'Landlord consent to transfer the lease\nApproval of the buyer\'s bank loan', ddDays: '45', closing: '2027-03-31', exclusiveDays: '60', expires: '2027-01-08',
  },
  'us-business-plan': {
    company: 'Harbor Coffee Roasters LLC', tagline: 'Small-batch coffee for neighborhood cafes and offices', owner: 'Casey Nolan', structure: 'LLC, formed in 2026', addr: '88 Wharf Street, Portland, ME 04101', email: 'casey@harborcoffee.example', date: '2026-12-22',
    summary: 'Harbor Coffee Roasters supplies freshly roasted coffee to independent cafes and offices within 40 miles of Portland. We roast to order twice a week and deliver within 48 hours, which national suppliers do not offer at our volume.\nEleven cafes buy from us today. We are asking for a $120,000 loan to add a second roaster and a delivery van, which will triple our capacity by the end of Year 1.',
    problem: 'Cafes receive beans that were roasted weeks earlier\nMinimum orders from large roasters tie up cash and storage', advantage: 'Roasted to order, delivered within 48 hours\nNo minimum order, with weekly invoicing\nFree brewing training for staff',
    market: 'Our own count shows 140 independent cafes and about 600 offices with 20 or more staff in the delivery area.\nA cafe buys about $1,400 of coffee a month, so the cafe segment alone is worth about $2.35 million a year.',
    rivals: [{ name: 'National distributors', strength: 'Low prices, wide range', gap: 'Fresher beans, no minimum order' }, { name: 'Local roasting cafes', strength: 'Strong local brand', gap: 'We do not compete with our customers' }],
    team: [{ name: 'Casey Nolan', role: 'Owner, head roaster', background: 'Nine years in roasting, former production lead' }, { name: 'Robin Diaz', role: 'Sales and delivery', background: 'Six years in food service sales' }],
    products: [{ name: 'Wholesale beans', price: '$11.50 per lb', detail: 'Three blends and a rotating single origin' }, { name: 'Office plan', price: '$95 per month', detail: 'Two deliveries a month and equipment check' }],
    marketing: 'Visit every cafe in the delivery area with a free one-week trial\nOffer one month free to cafes that refer another customer\nRun monthly tastings at the roastery',
    milestones: [{ when: 'March 2027', goal: 'Second roaster running', measure: '1,200 lb per week capacity' }, { when: 'September 2027', goal: 'Office plan in three towns', measure: '60 offices' }, { when: 'December 2027', goal: 'Break even', measure: '38 cafes' }],
    request: '120000', repayment: 'Seven-year bank loan, repaid monthly from operating cash',
    funds: [{ use: 'Second roaster and installation', amount: '58000' }, { use: 'Delivery van', amount: '32000' }, { use: 'Working capital for green coffee', amount: '30000' }],
    years: [{ year: 'Year 1', revenue: '310000', cost: '171000', expense: '158000' }, { year: 'Year 2', revenue: '540000', cost: '286000', expense: '196000' }, { year: 'Year 3', revenue: '720000', cost: '374000', expense: '238000' }],
    assumptions: 'Two new cafes a month in Year 1, average $1,300 a month each\nGreen coffee stays within 10% of the December 2026 price',
  },
  'us-work-order': {
    orderNo: 'WO-2041', date: '2026-12-22', scheduled: 'Jan 6, 2027, 9 AM', tech: 'Chris Yoon', priority: 'standard', company: 'Pine State Heating Co.', companyAddr: '45 Mill Road\nBangor, ME 04401', companyTel: '(207) 555-0175', customer: 'Robin Hale', customerAddr: '12 Main Street\nPortland, ME 04101', customerTel: '(207) 555-0133', site: 'Basement utility room, side entrance',
    work: 'Find the cause of low heat on the first floor\nReplace the circulator pump if it has failed, then bleed the radiators',
    labor: [{ desc: 'Diagnosis and repair', qty: '3', rate: '95' }], parts: [{ desc: 'Circulator pump', qty: '1', rate: '218.50' }, { desc: 'Flange gasket kit', qty: '2', rate: '9.75' }], taxRate: '5.5', taxOn: 'parts',
  },
  'us-packing-slip': {
    orderNo: 'SO-5518', orderDate: '2026-12-18', shipDate: '2026-12-22', shipVia: 'Ground', tracking: '7734 0021 9950', poNo: 'PO-7781', fromName: 'Lakeside Supply Co.', fromAddr: '1200 Harbor Drive\nSeattle, WA 98101', fromTel: 'orders@lakeside.example', toName: 'Northwind Labs, Inc.', toAddr: 'Receiving, 500 Pine Street\nSan Francisco, CA 94108',
    items: [{ sku: 'LS-100', desc: 'Adjustable desk lamp, black', ordered: '12', shipped: '12' }, { sku: 'LS-214', desc: 'Cable tray, 40 inch', ordered: '24', shipped: '18' }, { sku: 'LS-330', desc: 'Monitor arm, single', ordered: '6', shipped: '6' }],
    packages: '3', weight: '64.2 lb', packedBy: 'T. Brooks', message: 'Six cable trays will ship on January 5.\nReturns are accepted within 30 days. Include this slip in the box.',
  },
};
