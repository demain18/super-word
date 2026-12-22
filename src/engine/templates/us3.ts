/**
 * 미국 양식 3차(3종). 2026-12 검색 수요 조사에서 수요는 큰데 빠져 있던 양식(docs/TEMPLATES.md).
 * 문서는 영어, 기본 설명은 한국어(text.en, text.ja에 번역).
 */
import type { Block, Inline, Issue, TemplateDef, Values } from '../types';
import { daysBetween, parseNumber } from '../format';
import { usState } from '../regions';
import { F, bullets, callout, kvRows, note, para, section, signature as kitSignature, splitLines, title } from './kit';
import { governingState, regionOf, usd } from './us';

type Ctx = Parameters<TemplateDef['build']>[0];
const trim = (s: unknown) => String(s ?? '').trim();
const num = (s: unknown) => {
  const n = parseNumber(String(s ?? ''));
  return Number.isFinite(n) ? n : 0;
};
const val = (ctx: Ctx, id: string, label?: string): Inline[] => [ctx.v(id, label)];
const opt = (ctx: Ctx, field: string, blocks: () => Block[]): Block[] => (ctx.has(field) ? blocks() : []);

/** 서명란. 필드가 ''인 줄은 손으로 쓰는 빈 칸 */
function signature(ctx: Ctx, dateField: string | null, parties: Array<{ title: string; lines: Array<[string, string]>; self?: boolean }>): Block {
  const b = kitSignature(ctx, dateField, parties);
  if (b.type !== 'signature') return b;
  return { ...b, parties: b.parties.map((p, i) => ({ ...p, lines: p.lines.map((l, j) => (parties[i].lines[j][1] ? l : { ...l, value: [{ text: '' }] })) })) };
}

/** 공증 확인문(일반형). 주마다 문구가 조금 다르다 */
const notaryBlocks = (ctx: Ctx, who: string): Block[] => [
  section('notary-h', 'Notary acknowledgment'),
  {
    id: 'notary-state',
    type: 'paragraph',
    runs: [{ text: 'State of ' }, usState(ctx.region) ? { text: usState(ctx.region)!.name } : ctx.has('otherState') ? ctx.v('otherState') : { text: '____________' }, { text: ', County of ____________' }],
  },
  para(ctx, 'notary', `On ____________ before me, ______________________, a notary public, personally appeared ${who}, proved to me on the basis of satisfactory evidence to be the person whose name is subscribed to this instrument, and acknowledged that he, she or they executed it.`),
  para(ctx, 'notary-sign', 'Notary signature ______________________        (Seal)\nMy commission expires ____________'),
];

const stateName = (ctx: Ctx): Inline => governingState(ctx);

/** 차량 판매 후 판매자가 할 신고 */
const DMV_NOTE: Record<string, string> = {
  CA: 'California: the Seller must file a Notice of Transfer and Release of Liability (REG 138) with the DMV within 5 days.',
  TX: 'Texas: the Seller should file a Vehicle Transfer Notification with TxDMV within 30 days, and the Buyer has 30 days to title the vehicle.',
  FL: 'Florida: the Seller should file a Notice of Sale (HSMV 82050) within 30 days and remove the license plate.',
  NY: 'New York: the Seller keeps the license plates and should give the Buyer the signed title and a bill of sale.',
};

const PAY_TEXT: Record<string, string> = { cash: 'cash', check: 'check', transfer: 'bank transfer', other: 'the agreed method' };

/* ══════════════════════════════════════════════
 * 1. Bill of Sale
 * ══════════════════════════════════════════════ */

export const usBillOfSale: TemplateDef = {
  id: 'us-bill-of-sale',
  name: 'Bill of Sale',
  category: 'trade',
  country: 'US',
  locale: 'en',
  summary: '차량, 장비, 물건을 팔고 소유권을 넘길 때 쓰는 영문 매매증서. 차량이면 VIN과 주행거리 고지까지',
  about: [
    '차량을 고르면 연식, 제조사, 모델, VIN, 주행거리, 번호판, 타이틀 번호 칸이 나와요',
    '판매, 증여(gift), 교환(trade) 중에서 골라 문장이 바뀌어요',
    '남은 할부(lien)를 판매 대금으로 갚는 경우를 적을 수 있어요',
    '판매세와 등록비를 누가 낼지, 인도일과 함께 넘기는 물건을 적어요',
    '캘리포니아, 텍사스처럼 판매 후 신고 기한이 있는 주는 따로 안내합니다',
  ],
  text: {
    en: { summary: 'Bill of sale for a vehicle, equipment or other property, with VIN, odometer, liens, taxes and delivery', about: ['Vehicle adds year, make, model, VIN, odometer, plate and title number', 'Sale, gift or trade wording', 'Handles an existing lien paid off at sale', 'Says who pays sales tax and fees, and when the property is delivered', 'Flags state deadlines such as California and Texas transfer notices'] },
    ja: { summary: '車両、機器、物品の売買と所有権移転を記す英文売買証書。車両ならVINと走行距離の告知つき', about: ['車両を選ぶと年式、メーカー、モデル、VIN、走行距離の欄', 'VINが17桁でなければお知らせ', '現状有姿(as is)条項の有無を選択', '公証欄を追加できます'] },
  },
  risk: 'high',
  layout: 'contract',
  fields: [
    F.select('kind', 'Property type', [['vehicle', 'Vehicle'], ['equipment', 'Equipment'], ['general', 'Other personal property']], { group: 'Property' }),
    F.text('year', 'Year', { group: 'Property', showIf: (v) => (v.kind ?? 'vehicle') === 'vehicle' }),
    F.text('make', 'Make', { group: 'Property', showIf: (v) => (v.kind ?? 'vehicle') === 'vehicle' }),
    F.text('model', 'Model', { group: 'Property', showIf: (v) => (v.kind ?? 'vehicle') === 'vehicle' }),
    F.text('vin', 'VIN', { group: 'Property', showIf: (v) => (v.kind ?? 'vehicle') === 'vehicle' }),
    F.num('odometer', 'Odometer (miles)', { group: 'Property', showIf: (v) => (v.kind ?? 'vehicle') === 'vehicle' }),
    F.area('description', 'Description', { required: true, group: 'Property', placeholder: 'Silver sedan, includes two keys and winter tires' }),
    F.text('serial', 'Serial number', { group: 'Property', showIf: (v) => v.kind === 'equipment' }),
    F.text('plate', 'License plate', { group: 'Property', showIf: (v) => (v.kind ?? 'vehicle') === 'vehicle' }),
    F.text('titleNo', 'Title number', { group: 'Property', showIf: (v) => (v.kind ?? 'vehicle') === 'vehicle' }),
    F.area('included', 'Included items', { group: 'Property', placeholder: 'Two keys\nOwner\'s manual\nWinter tires' }),
    F.select('transfer', 'Transfer type', [['sale', 'Sale'], ['gift', 'Gift (no payment)'], ['trade', 'Trade for other property']], { group: 'Sale' }),
    F.text('tradeItem', 'Property received in trade', { group: 'Sale', showIf: (v) => v.transfer === 'trade' }),
    F.money('price', 'Sale price', { group: 'Sale', showIf: (v) => v.transfer !== 'gift' }),
    F.select('payMethod', 'Payment', [['cash', 'Cash'], ['check', 'Check'], ['transfer', 'Bank transfer'], ['other', 'Other']], { group: 'Sale' }),
    F.date('date', 'Sale date', { required: true, group: 'Sale' }),
    F.select('asIs', 'Condition', [['yes', 'Sold as is'], ['no', 'Seller gives warranties stated below']], { group: 'Sale' }),
    F.area('warranty', 'Warranties', { group: 'Sale', showIf: (v) => v.asIs === 'no' }),
    F.select('liens', 'Liens', [['none', 'Free of all liens'], ['payoff', 'Existing lien paid off from the price']], { group: 'Sale' }),
    F.text('lienHolder', 'Lienholder', { group: 'Sale', placeholder: 'Wells Fargo Auto', showIf: (v) => v.liens === 'payoff' }),
    F.select('taxPayer', 'Sales tax and fees paid by', [['buyer', 'Buyer'], ['seller', 'Seller'], ['split', 'Shared equally']], { group: 'Sale' }),
    F.date('deliveryDate', 'Delivery date', { group: 'Sale', hint: 'Leave blank if delivered on the sale date' }),
    F.text('seller', 'Seller name', { required: true, group: 'Seller' }),
    F.area('sellerAddr', 'Seller address', { group: 'Seller' }),
    F.text('sellerPhone', 'Seller phone', { group: 'Seller' }),
    F.text('sellerId', "Seller driver's license no.", { group: 'Seller', showIf: (v) => (v.kind ?? 'vehicle') === 'vehicle' }),
    F.text('buyer', 'Buyer name', { required: true, group: 'Buyer' }),
    F.area('buyerAddr', 'Buyer address', { group: 'Buyer' }),
    F.text('buyerPhone', 'Buyer phone', { group: 'Buyer' }),
    F.text('buyerId', "Buyer driver's license no.", { group: 'Buyer', showIf: (v) => (v.kind ?? 'vehicle') === 'vehicle' }),
    F.text('otherState', 'State', { group: 'Sale', hint: 'Used only when "Other state" is selected at the top', showIf: (v) => !usState(regionOf(v)) }),
    F.select('notarize', 'Notary block', [['no', 'No'], ['yes', 'Add']], { group: 'Signing' }),
  ],
  build(ctx) {
    const vehicle = (ctx.values.kind ?? 'vehicle') === 'vehicle';
    const price = num(ctx.values.price);
    const prop: Array<[string, Inline[]]> = vehicle
      ? [
          ['Year', val(ctx, 'year')],
          ['Make', val(ctx, 'make')],
          ['Model', val(ctx, 'model')],
          ['VIN', val(ctx, 'vin')],
          ['Odometer', ctx.has('odometer') ? [{ text: `${ctx.s('odometer')} miles`, field: 'odometer' }] : val(ctx, 'odometer')],
          ...(ctx.has('plate') ? [['Plate', val(ctx, 'plate')] as [string, Inline[]]] : []),
          ...(ctx.has('titleNo') ? [['Title no.', val(ctx, 'titleNo')] as [string, Inline[]]] : []),
        ]
      : [...(ctx.values.kind === 'equipment' ? [['Serial number', val(ctx, 'serial')] as [string, Inline[]]] : [])];
    const transfer = String(ctx.values.transfer ?? 'sale');
    const party = (who: 'seller' | 'buyer'): Inline[] => [
      ctx.v(who),
      ...(ctx.has(`${who}Addr`) ? [{ text: `\n${ctx.s(`${who}Addr`)}`, field: `${who}Addr` }] : []),
      ...(ctx.has(`${who}Phone`) ? [{ text: `\n${ctx.s(`${who}Phone`)}`, field: `${who}Phone` }] : []),
      ...(ctx.has(`${who}Id`) ? [{ text: `\nDL ${ctx.s(`${who}Id`)}`, field: `${who}Id` }] : []),
    ];
    const intro =
      transfer === 'gift'
        ? 'The Seller (donor) gives and transfers to the Buyer (recipient), as a gift and without payment, all rights, title and interest in the property described below.'
        : transfer === 'trade'
          ? 'In exchange for the property and any sum stated below, the Seller transfers to the Buyer all rights, title and interest in the property described below.'
          : 'For the sum stated below, the Seller sells and transfers to the Buyer all rights, title and interest in the property described in this bill of sale.';
    const tax = String(ctx.values.taxPayer ?? 'buyer');
    let n = 0;
    const h = (id: string, t: string) => section(id, `${++n}. ${t}`);
    return [
      title(transfer === 'gift' ? 'BILL OF SALE (GIFT)' : 'BILL OF SALE'),
      para(ctx, 'intro', intro),
      kvRows('parties', [['Seller', party('seller')], ['Buyer', party('buyer')]]),
      h('prop-h', 'Property'),
      ...(prop.length ? [kvRows('prop', prop)] : []),
      para(ctx, 'desc', '{{description|Description}}'),
      ...opt(ctx, 'included', () => [para(ctx, 'incl-i', 'The following items are included in the transfer:'), bullets(ctx, 'included', splitLines(ctx.s('included')))]),
      h('price-h', transfer === 'gift' ? 'Consideration' : 'Price and payment'),
      ...(transfer === 'gift'
        ? [para(ctx, 'pay', 'This transfer is a gift. No money or other consideration is paid, and the stated value for tax purposes is $0 unless the law requires otherwise.')]
        : [
            callout('price', transfer === 'trade' ? 'Cash paid in addition' : 'Sale price', price > 0 ? [{ text: usd(price), bold: true, field: 'price' }] : [{ text: transfer === 'trade' ? '$0' : '[Sale price]', placeholder: transfer !== 'trade', field: 'price' }]),
            ...(transfer === 'trade' ? [para(ctx, 'trade', 'The Buyer transfers to the Seller the following property in trade: {{tradeItem|property received in trade}}.')] : []),
            ...(price > 0 ? [para(ctx, 'pay', `The Buyer paid ${transfer === 'trade' ? 'this amount' : 'the full price'} by ${PAY_TEXT[String(ctx.values.payMethod ?? 'cash')] ?? 'cash'} on {{date|the sale date}}, and the Seller acknowledges receipt.`)] : []),
          ]),
      h('cond-h', 'Condition'),
      ctx.values.asIs === 'no'
        ? para(ctx, 'cond', 'The Seller gives only the following warranties: {{warranty|warranties}}')
        : para(ctx, 'cond', 'The property is sold "as is, where is," with no warranties of any kind, express or implied, including any warranty of merchantability or fitness for a particular purpose.'),
      h('title-h', 'Title and liens'),
      para(
        ctx,
        'title-b',
        ctx.values.liens === 'payoff'
          ? 'The Seller is the lawful owner of the property and has the right to transfer it. The property is subject to a lien held by {{lienHolder|the lienholder}}, which the Seller will pay off from the sale proceeds, and the Seller will deliver the lien release and clear title to the Buyer.'
          : 'The Seller states that the Seller is the lawful owner of the property, that it is free of all liens and encumbrances, and that the Seller has the right to sell it.'
      ),
      h('deliv-h', 'Delivery, taxes and fees'),
      para(
        ctx,
        'deliv',
        `The property will be delivered to the Buyer on ${ctx.has('deliveryDate') ? '{{deliveryDate}}' : '{{date|the sale date}}'}, and risk of loss passes to the Buyer on delivery. ${tax === 'seller' ? 'The Seller' : tax === 'split' ? 'The Seller and the Buyer, in equal shares,' : 'The Buyer'} will pay any sales or use tax, title and registration fees for this transfer.`
      ),
      ...(vehicle
        ? [h('odo-h', 'Odometer disclosure'), para(ctx, 'odo', 'The Seller certifies that, to the best of the Seller\'s knowledge, the odometer reading stated above reflects the actual mileage of the vehicle unless marked here: [ ] exceeds mechanical limits  [ ] not the actual mileage.')]
        : []),
      { id: 'law', type: 'paragraph', runs: [{ text: 'This bill of sale is governed by the laws of the State of ' }, stateName(ctx), { text: '.' }] },
      signature(ctx, 'date', [
        { title: 'SELLER', lines: [['Name', 'seller'], ['Date', '']] },
        { title: 'BUYER', lines: [['Name', 'buyer'], ['Date', '']] },
      ]),
      ...(ctx.values.notarize === 'yes' ? notaryBlocks(ctx, 'the Seller') : []),
      ...(vehicle ? [note(ctx, 'dmv', `Most states also require the signed title certificate to transfer a vehicle.${DMV_NOTE[regionOf(ctx.values)] ? ` ${DMV_NOTE[regionOf(ctx.values)]}` : ' Check your state DMV for its own bill of sale form and deadlines.'}`)] : []),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const vin = trim(v.vin).replace(/\s/g, '').toUpperCase();
    if ((v.kind ?? 'vehicle') === 'vehicle') {
      if (vin && (vin.length !== 17 || /[IOQ]/.test(vin))) issues.push({ level: 'warning', field: 'vin', message: 'A VIN has 17 characters and never uses the letters I, O or Q' });
      if (!vin) issues.push({ level: 'warning', field: 'vin', message: 'Add the VIN so the vehicle can be identified and titled' });
      if (!trim(v.odometer)) issues.push({ level: 'info', field: 'odometer', message: 'Federal law requires an odometer disclosure for most vehicles less than 20 years old' });
    }
    if (v.transfer !== 'gift' && !num(v.price) && v.transfer !== 'trade') issues.push({ level: 'warning', field: 'price', message: 'Enter the sale price, or choose Gift if no money is paid' });
    if (v.transfer === 'trade' && !trim(v.tradeItem)) issues.push({ level: 'warning', field: 'tradeItem', message: 'Describe the property the Seller receives in trade' });
    if (v.liens === 'payoff' && !trim(v.lienHolder)) issues.push({ level: 'warning', field: 'lienHolder', message: 'Name the lienholder so the Buyer knows who must release the title' });
    if ((v.kind ?? 'vehicle') === 'vehicle' && DMV_NOTE[regionOf(v)]) issues.push({ level: 'info', message: DMV_NOTE[regionOf(v)] });
    if (regionOf(v) === 'NJ' || regionOf(v) === 'PA') issues.push({ level: 'info', message: 'This state requires the vehicle title to be notarized or completed at a tag agent, so add the notary block if needed' });
    return issues;
  },
};

/** 주별 마지막 급여 지급 기한(자진 퇴사 기준) */
const FINAL_PAY: Record<string, string> = {
  CA: 'California: if you give at least 72 hours notice, final pay including accrued vacation is due on your last day; otherwise within 72 hours',
  NY: 'New York: final pay is due by the next regular payday',
  TX: 'Texas: if you resign, final pay is due by the next regular payday',
  IL: 'Illinois: final pay, including earned vacation, is due by the next regular payday',
  MA: 'Massachusetts: if you resign, final pay is due by the next regular payday, and earned vacation counts as wages',
  CO: 'Colorado: if you resign, final pay is due by the next regular payday, and earned vacation must be paid out',
  WA: 'Washington: final pay is due by the next regular payday',
};

/* ══════════════════════════════════════════════
 * 2. Resignation Letter
 * ══════════════════════════════════════════════ */

export const usResignation: TemplateDef = {
  id: 'us-resignation-letter',
  name: 'Resignation Letter',
  category: 'hr',
  country: 'US',
  locale: 'en',
  summary: '영문 사직서. 마지막 근무일, 인계 계획, 감사 인사, 남은 급여와 장비 반납 확인까지 정중한 형식으로',
  about: [
    '마지막 근무일과 통보 기간(보통 2주)을 확인하고, 즉시 사직도 고를 수 있어요',
    '짧게, 또는 감사와 인계 계획까지 길게 고를 수 있어요',
    '마지막 급여, 남은 휴가, 건강보험(COBRA), 401(k) 문의와 반납할 장비를 정리해요',
    '캘리포니아, 뉴욕처럼 주마다 다른 마지막 급여 지급 기한을 안내해요',
    '사유는 쓰지 않아도 됩니다',
  ],
  text: {
    en: { summary: 'Resignation letter with last day, transition plan, thanks, final pay, benefits and equipment return', about: ['Checks the notice period (usually two weeks), or resign effective immediately', 'Short or full version with thanks and handover', 'Asks about final pay, unused PTO, COBRA and 401(k), and lists equipment to return', 'Explains state final paycheck deadlines such as California and New York', 'A reason is optional'] },
    ja: { summary: '英文の退職届。最終出勤日、引継ぎ計画、感謝、最終給与と備品返却まで丁寧な形式で', about: ['最終出勤日と通知期間(通常2週間)を確認', '短い形式と、感謝と引継ぎを含む形式を選択', '最終給与、未消化PTO、備品返却の一文を追加可能', '理由は書かなくてもかまいません'] },
  },
  risk: 'low',
  layout: 'standard',
  fields: [
    F.select('tone', 'Version', [['full', 'Full, with thanks and transition'], ['short', 'Short and formal']], { group: 'Letter' }),
    F.date('date', 'Letter date', { required: true, group: 'Letter' }),
    F.select('timing', 'Timing', [['notice', 'With notice, on a set last day'], ['immediate', 'Effective immediately']], { group: 'Letter' }),
    F.date('lastDay', 'Last day of work', { group: 'Letter', showIf: (v) => v.timing !== 'immediate' }),
    F.text('reason', 'Reason (optional)', { group: 'Letter', placeholder: 'to accept a position that is closer to my family' }),
    F.area('transition', 'Transition plan', { group: 'Letter', placeholder: 'Document the month-end close checklist\nTrain my replacement on vendor payments', showIf: (v) => (v.tone ?? 'full') === 'full' }),
    F.select('finalPay', 'Final pay line', [['yes', 'Include'], ['no', 'Leave out']], { group: 'Letter' }),
    F.select('benefits', 'Benefits question', [['yes', 'Ask about COBRA and 401(k)'], ['no', 'Leave out']], { group: 'Letter' }),
    F.area('returnItems', 'Company property to return', { group: 'Letter', placeholder: 'Laptop and charger\nBadge' }),
    F.select('after', 'Help after leaving', [['no', 'Do not offer'], ['yes', 'Offer to answer questions']], { group: 'Letter' }),
    F.text('cc', 'Copy to', { group: 'Company', placeholder: 'Human Resources' }),
    F.text('name', 'Your name', { required: true, group: 'You' }),
    F.text('position', 'Your job title', { required: true, group: 'You' }),
    F.text('email', 'Personal email', { group: 'You' }),
    F.text('manager', 'Manager name', { required: true, group: 'Company' }),
    F.text('managerTitle', 'Manager title', { group: 'Company' }),
    F.text('company', 'Company', { required: true, group: 'Company' }),
  ],
  build(ctx) {
    const full = (ctx.values.tone ?? 'full') === 'full';
    const steps = splitLines(ctx.s('transition'));
    const now = ctx.values.timing === 'immediate';
    const items = splitLines(ctx.s('returnItems'));
    return [
      para(ctx, 'date', '{{date|Date}}'),
      para(ctx, 'to', '{{manager|Manager}}\n{{managerTitle|Title}}\n{{company|Company}}'),
      para(ctx, 'dear', 'Dear {{manager|Manager}},'),
      para(
        ctx,
        'notice',
        `Please accept this letter as formal notice of my resignation from my position as {{position|job title}} at {{company|the Company}}${now ? ', effective immediately.' : ctx.s('company').endsWith('.') ? '' : '.'}${now ? '' : ' My last day of work will be {{lastDay|last day}}.'}${ctx.has('reason') ? ' I am leaving {{reason}}.' : ''}`
      ),
      ...(now ? [para(ctx, 'sorry', 'I regret that I am unable to give the customary notice, and I will do what I can to make this change easier for the team.')] : []),
      ...(full
        ? [
            para(ctx, 'thanks', 'Thank you for the opportunities I have had during my time here. I am grateful for your support and for everything I have learned from the team.'),
            para(ctx, 'help', 'I want to make this transition as smooth as possible. Before I leave, I plan to:'),
            ...(steps.length ? [bullets(ctx, 'steps', steps)] : [bullets(ctx, 'steps', ['Finish or hand off my current work', 'Write down the status of open items for my replacement'])]),
          ]
        : []),
      ...(ctx.values.finalPay === 'no'
        ? []
        : [
            para(
              ctx,
              'final',
              `Please let me know about my final paycheck and any unused paid time off.${ctx.values.benefits === 'no' ? '' : ' I would also appreciate information about continuing my health coverage under COBRA and about my 401(k) account.'}`
            ),
          ]),
      ...(items.length ? [para(ctx, 'return-i', 'I will return the following company property on or before my last day:'), bullets(ctx, 'return', items)] : []),
      ...(ctx.values.after === 'yes' || ctx.has('email')
        ? [para(ctx, 'contact', `${ctx.values.after === 'yes' ? 'I am happy to answer questions about my work after I leave. ' : ''}${ctx.has('email') ? 'You can reach me at {{email}}.' : ''}`.trim())]
        : []),
      para(ctx, 'close', full ? 'I wish you and the company continued success.' : 'Thank you.'),
      para(ctx, 'sincerely', 'Sincerely,'),
      signature(ctx, null, [{ title: 'EMPLOYEE', lines: [['Name', 'name']] }]),
      ...opt(ctx, 'cc', () => [para(ctx, 'cc', 'cc: {{cc}}')]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const st = regionOf(v);
    if (FINAL_PAY[st]) issues.push({ level: 'info', message: FINAL_PAY[st] });
    if (v.timing === 'immediate') return issues;
    if (!trim(v.lastDay)) issues.push({ level: 'error', field: 'lastDay', message: 'Enter your last day of work, or choose Effective immediately' });
    const d = daysBetween(trim(v.date), trim(v.lastDay));
    if (Number.isFinite(d) && d < 0) issues.push({ level: 'error', field: 'lastDay', message: 'Last day is before the letter date' });
    else if (Number.isFinite(d) && d < 14) issues.push({ level: 'info', field: 'lastDay', message: 'Two weeks\' notice is customary. Check your offer letter or handbook for a required notice period' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 3. Power of Attorney
 * ══════════════════════════════════════════════ */

const POWERS: Array<[string, string]> = [
  ['real', 'Real property transactions'],
  ['personal', 'Tangible personal property transactions'],
  ['banking', 'Banking and other financial institution transactions'],
  ['business', 'Operating a business or entity'],
  ['tax', 'Tax matters'],
  ['claims', 'Claims and litigation'],
  ['benefits', 'Government benefits'],
  ['records', 'Records, reports and statements'],
];

/** 명시해야만 생기는 권한(Uniform Power of Attorney Act 201(a)) */
const HOT_POWERS: Array<[string, string]> = [
  ['trust', 'Create, amend, revoke or terminate a trust during my lifetime'],
  ['gifts', 'Make gifts'],
  ['survivorship', 'Create or change rights of survivorship'],
  ['beneficiary', 'Create or change a beneficiary designation'],
  ['delegate', 'Delegate authority granted under this power of attorney'],
  ['disclaim', 'Waive my right to be a beneficiary of a joint and survivor annuity or retirement plan'],
];

/** 법정 양식이 있거나 서명 요건이 다른 주 */
const POA_STATE_NOTE: Record<string, string> = {
  NY: 'New York requires its statutory short form (General Obligations Law 5-1513) with exact wording, and the agent must sign before a notary. Use this as a worksheet only',
  CA: 'California has a statutory form (Probate Code 4401). The document must be notarized or signed by two witnesses',
  TX: 'Texas has a statutory durable power of attorney form (Estates Code 752.051) and requires notarization',
  FL: 'Florida requires two witnesses and a notary, and each power over real property and banking must be stated clearly',
  IL: 'Illinois has a statutory short form for property and requires one witness and a notary',
  PA: 'Pennsylvania requires a signed notice from the principal and an acknowledgment signed by the agent',
  GA: 'Georgia has a statutory form (O.C.G.A. 10-6B-80) and requires a witness and a notary',
};

export const usPowerOfAttorney: TemplateDef = {
  id: 'us-power-of-attorney',
  name: 'Power of Attorney',
  category: 'trade',
  country: 'US',
  locale: 'en',
  summary: '대리인에게 재산, 은행, 사업, 세금 업무를 맡기는 영문 위임장. 일반, 한정, 지속(durable) 형식과 공증, 증인란',
  about: [
    '일반, 한정, 지속 위임을 골라요',
    '맡길 권한을 표준 항목에서 고르고, 증여나 신탁처럼 따로 명시해야 생기는 특별 권한을 나눠 적어요(UPOA 201조)',
    '공동 대리인이 함께 또는 따로 행동하게 정하고, 후임 대리인과 후견인 지명을 넣어요',
    '예전 위임장을 취소하는 조항과 대리인의 기록 보관 의무가 들어가요',
    '뉴욕, 캘리포니아처럼 법정 양식이 있는 주는 따로 안내하고, 공증과 증인란을 붙여요',
  ],
  text: {
    en: { summary: 'Power of attorney for property, banking, business and tax matters, as general, limited or durable, with special powers, co-agents, notary and witness lines', about: ['General, limited or durable', 'Standard powers plus special powers that must be granted expressly (UPOA 201)', 'Co-agents acting together or separately, successor agent and guardian nomination', 'Revokes prior powers and requires the agent to keep records', 'Flags states with statutory forms and adds notary and witness lines'] },
    ja: { summary: '代理人に財産、銀行、事業、税務を任せる英文委任状。一般、限定、持続型と公証、証人欄つき', about: ['一般、限定、持続型を選択', '標準の権限項目から選び、追加も可能', 'ニューヨーク、カリフォルニアなど法定書式のある州を案内', '公証欄と証人署名欄つき'] },
  },
  risk: 'high',
  layout: 'contract',
  fields: [
    F.select('kind', 'Type', [['durable', 'Durable (continues if I become incapacitated)'], ['general', 'General (ends if I become incapacitated)'], ['limited', 'Limited to specific acts']], { group: 'Type' }),
    F.text('principal', 'Principal name', { required: true, group: 'Principal' }),
    F.area('principalAddr', 'Principal address', { group: 'Principal' }),
    F.text('agent', 'Agent name', { required: true, group: 'Agent' }),
    F.area('agentAddr', 'Agent address', { group: 'Agent' }),
    F.text('coAgent', 'Co-agent', { group: 'Agent', hint: 'Leave blank for a single agent' }),
    F.select('coAct', 'Co-agents act', [['separately', 'Each may act alone'], ['jointly', 'Must act together']], { group: 'Agent', showIf: (v) => !!trim(v.coAgent) }),
    F.text('successor', 'Successor agent', { group: 'Agent', hint: 'Acts if the first agent cannot' }),
    F.area('powers', 'Powers granted', { group: 'Powers', default: 'real\nbanking\nbusiness\ntax\nrecords', hint: `One per line. Standard keys: ${POWERS.map(([k]) => k).join(', ')}, or write your own` }),
    F.area('hotPowers', 'Special powers', { group: 'Powers', hint: `Granted only if listed. One per line: ${HOT_POWERS.map(([k]) => k).join(', ')}`, showIf: (v) => v.kind !== 'limited' }),
    F.area('limits', 'Specific acts or limits', { group: 'Powers', placeholder: 'Sign the closing documents for the sale of 12 Oak Street, Austin, TX' }),
    F.select('effective', 'Effective', [['now', 'Immediately'], ['springing', 'When a physician certifies I am incapacitated']], { group: 'Term' }),
    F.date('endDate', 'Ends on', { group: 'Term', hint: 'Leave blank to continue until revoked' }),
    F.select('comp', 'Agent compensation', [['none', 'No compensation, expenses reimbursed'], ['reasonable', 'Reasonable compensation']], { group: 'Term' }),
    F.text('otherState', 'State', { group: 'Term', hint: 'Used only when "Other state" is selected at the top', showIf: (v) => !usState(regionOf(v)) }),
    F.select('guardian', 'Guardian nomination', [['yes', 'Nominate my agent'], ['no', 'Leave out']], { group: 'Term', hint: 'If a court must appoint a conservator or guardian' }),
    F.select('revokePrior', 'Earlier powers of attorney', [['yes', 'Revoke them'], ['no', 'Keep them in effect']], { group: 'Term' }),
    F.date('date', 'Signing date', { required: true, group: 'Signing' }),
  ],
  build(ctx) {
    const kind = String(ctx.values.kind ?? 'durable');
    const hot = splitLines(ctx.s('hotPowers')).map((k) => HOT_POWERS.find(([id]) => id === k.toLowerCase())?.[1] ?? k);
    const gifts = splitLines(ctx.s('hotPowers')).some((k) => k.toLowerCase() === 'gifts');
    let n = 0;
    const h = (id: string, t: string) => section(id, `${++n}. ${t}`);
    const keys = splitLines(ctx.s('powers'));
    const label = (k: string) => POWERS.find(([id]) => id === k.toLowerCase())?.[1] ?? k;
    return [
      title(kind === 'durable' ? 'DURABLE POWER OF ATTORNEY' : kind === 'limited' ? 'LIMITED POWER OF ATTORNEY' : 'GENERAL POWER OF ATTORNEY'),
      note(ctx, 'warn', 'IMPORTANT: This document gives the agent broad authority to act for you with your property. You may revoke it at any time in writing. If you do not understand it, ask a lawyer to explain it.'),
      h('appoint-h', 'Appointment'),
      para(ctx, 'appoint', `I, {{principal|Principal}}, of {{principalAddr|address}}, appoint {{agent|Agent}}, of {{agentAddr|address}}${ctx.has('coAgent') ? ', and {{coAgent}}' : ''}, as my ${ctx.has('coAgent') ? 'co-agents' : 'agent'} (attorney-in-fact) to act for me as stated below.`),
      ...(ctx.has('coAgent') ? [para(ctx, 'co', ctx.values.coAct === 'jointly' ? 'My co-agents must act together. If one of them cannot act, the other may act alone.' : 'Each of my co-agents may act alone without the consent of the other.')] : []),
      ...opt(ctx, 'successor', () => [para(ctx, 'succ', 'If my agent dies, resigns or cannot act, I appoint {{successor}} as my successor agent.')]),
      h('powers-h', 'Powers'),
      ...(kind === 'limited'
        ? [para(ctx, 'powers', 'My agent may act for me only for the following: {{limits|specific acts}}')]
        : [
            para(ctx, 'powers-i', 'My agent may act for me in the following matters, as fully as I could act myself:'),
            bullets(ctx, 'powers', keys.length ? keys.map(label) : ['[Powers granted]']),
            ...opt(ctx, 'limits', () => [para(ctx, 'limits', 'Special instructions and limits: {{limits}}')]),
            ...(hot.length
              ? [
                  para(ctx, 'hot-i', 'I also expressly grant my agent authority to do the following, which an agent may not do unless specifically authorized:'),
                  bullets(ctx, 'hot', hot),
                  ...(gifts ? [para(ctx, 'gift-limit', 'Unless I state otherwise, gifts to any one person in a calendar year may not exceed the federal gift tax annual exclusion amount.')] : []),
                ]
              : [para(ctx, 'no-hot', 'My agent may not make gifts, create or change trusts, or change beneficiary designations or rights of survivorship on my behalf.')]),
          ]),
      h('eff-h', 'Effective date and duration'),
      para(
        ctx,
        'eff',
        `${ctx.values.effective === 'springing' ? 'This power of attorney becomes effective when a licensed physician certifies in writing that I am incapacitated.' : 'This power of attorney is effective immediately.'}${kind === 'durable' ? ' It is durable and will not be affected by my later incapacity.' : ' It ends if I become incapacitated.'}${ctx.has('endDate') ? ' It ends on {{endDate}} unless I revoke it sooner.' : ' It continues until I revoke it.'}`
      ),
      h('comp-h', 'Compensation and records'),
      para(ctx, 'comp', ctx.values.comp === 'reasonable' ? 'My agent is entitled to reasonable compensation and reimbursement of reasonable expenses.' : 'My agent will serve without compensation but is entitled to reimbursement of reasonable expenses.'),
      para(ctx, 'records', 'My agent must keep a record of all receipts, payments and transactions made for me, and must give an accounting on my request or the request of my successor agent or personal representative.'),
      h('reliance-h', 'Reliance by third parties'),
      para(ctx, 'reliance', 'Any third party who receives a copy of this document may act under it. Revocation is not effective as to a third party until the third party learns of it.'),
      ...(ctx.values.guardian === 'no' ? [] : [h('guard-h', 'Nomination of guardian'), para(ctx, 'guard', 'If a court must appoint a conservator or guardian of my estate or person, I nominate my agent named above to serve.')]),
      ...(ctx.values.revokePrior === 'no' ? [] : [h('revoke-h', 'Prior powers of attorney'), para(ctx, 'revoke', 'I revoke all earlier general powers of attorney I have signed, except health care powers of attorney.')]),
      { id: 'law', type: 'paragraph', runs: [{ text: 'This power of attorney is governed by the laws of the State of ' }, stateName(ctx), { text: '.' }] },
      signature(ctx, 'date', [
        { title: 'PRINCIPAL', lines: [['Name', 'principal']] },
        { title: 'WITNESS 1', lines: [['Name', ''], ['Address', '']] },
        { title: 'WITNESS 2', lines: [['Name', ''], ['Address', '']] },
      ]),
      ...notaryBlocks(ctx, 'the Principal'),
      section('agent-h', 'Agent\'s acknowledgment'),
      para(ctx, 'agent-ack', 'By accepting this appointment, I agree to act in good faith, within the scope of authority granted, and in the principal\'s best interest, and to keep the principal\'s property separate from my own.'),
      { ...signature(ctx, null, [{ title: 'AGENT', lines: [['Name', 'agent'], ['Date', '']] }]), id: 'agent-sign' },
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const st = regionOf(v);
    if (POA_STATE_NOTE[st]) issues.push({ level: 'warning', message: POA_STATE_NOTE[st] });
    if (v.kind === 'limited' && !trim(v.limits)) issues.push({ level: 'error', field: 'limits', message: 'A limited power of attorney must say which acts the agent may do' });
    if (v.effective === 'springing' && v.kind === 'general') issues.push({ level: 'warning', field: 'effective', message: 'A power that starts on incapacity must be durable, or it would end at the moment it begins' });
    const hot = splitLines(trim(v.hotPowers)).map((k) => k.toLowerCase());
    if (hot.includes('gifts') && hot.includes('trust')) issues.push({ level: 'info', field: 'hotPowers', message: 'Gift and trust powers let the agent move your property to others. Grant them only to someone you trust completely' });
    if (trim(v.coAgent) && trim(v.coAgent) === trim(v.agent)) issues.push({ level: 'warning', field: 'coAgent', message: 'The co-agent is the same person as the agent' });
    if (trim(v.principal) && trim(v.principal) === trim(v.agent)) issues.push({ level: 'warning', field: 'agent', message: 'The agent should be a different person from the principal' });
    return issues;
  },
};

export const US3 = [usBillOfSale, usResignation, usPowerOfAttorney];

/* ── 예시 값(가상 인물과 회사) ───────────────────── */

export const US3_SAMPLES: Record<string, Values> = {
  'us-bill-of-sale': {
    kind: 'vehicle', year: '2019', make: 'Honda', model: 'Civic EX', vin: '2HGFC2F59KH512345', odometer: '48,210',
    description: 'Silver four-door sedan, includes two keys and a set of winter tires', price: '14500', payMethod: 'transfer', date: '2026-12-22', asIs: 'yes',
    seller: 'Daniel Kim', sellerAddr: '1840 Mission Street\nSan Francisco, CA 94103', sellerPhone: '(415) 555-0142', buyer: 'Maria Lopez', buyerAddr: '77 Grove Avenue\nOakland, CA 94611', buyerPhone: '(510) 555-0187', notarize: 'no',
    transfer: 'sale', plate: '8ABC123', included: 'Two keys\nOwner\'s manual\nSet of winter tires', liens: 'none', taxPayer: 'buyer', deliveryDate: '2026-12-23',
  },
  'us-resignation-letter': {
    tone: 'full', date: '2026-12-22', lastDay: '2027-01-08', transition: 'Document the month-end close checklist\nTrain Alex on vendor payments and approvals\nHand over open invoices with notes',
    timing: 'notice', benefits: 'yes', returnItems: 'Laptop and charger\nBuilding badge', after: 'yes', cc: 'Human Resources',
    finalPay: 'yes', name: 'Jordan Lee', position: 'Senior Accountant', email: 'jordan.lee@example.com', manager: 'Priya Shah', managerTitle: 'Controller', company: 'Northwind Labs, Inc.',
  },
  'us-power-of-attorney': {
    kind: 'durable', principal: 'Robert Chen', principalAddr: '410 Elm Street, Austin, TX 78701', agent: 'Linda Chen', agentAddr: '22 Cedar Lane, Austin, TX 78704', successor: 'Michael Chen',
    powers: 'real\nbanking\ntax\nrecords', hotPowers: 'gifts', limits: '', effective: 'now', comp: 'none', guardian: 'yes', revokePrior: 'yes', date: '2026-12-22',
  },
};
