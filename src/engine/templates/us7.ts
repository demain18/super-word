/**
 * 미국 양식 7차(주거 임대차 2종). 임대차계약서와 퇴거 통지서.
 * 주마다 법이 달라 CA, NY, TX, FL은 확인한 기준과 법정 문구를 넣고(us-rent-law.ts), 나머지 주는 기간을 직접 적게 한다.
 */
import type { Block, FieldDef, Inline, Issue, ItemRow, TemplateDef, Values } from '../types';
import { REGION_KEY, usState } from '../regions';
import { localePack } from '../locale';
import { F, bullets, clause, col, itemsTable, kvRows, lines, pageBreak, para, section, signature, table, title } from './kit';
import { regionOf, usd } from './us';
import { num, orderIssue, stateIssue, trim, type Ctx } from './us-law';
import { CA_TEXT, DEPOSIT_RETURN, FL_TEXT, LEAD_WARNING, NY_FLOOD, earliest, noticeRule, serviceWays, type Lived, type NoticeKind } from './us-rent-law';
import { GOOD_CAUSE } from './us-good-cause';

const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => trim(x)));
const when = (iso: string) => localePack('en').formatDate(iso);
const strong = (id: string, text: string, pt?: number): Block => ({ id, type: 'paragraph', runs: [{ text, bold: true, pt }] });
const writer = (ctx: Ctx) => {
  let n = 0;
  return (id: string, h: string, body: string | string[]): Block[] => [clause(id, `${++n}. ${h}`), typeof body === 'string' ? para(ctx, `${id}-b`, body) : bullets(ctx, `${id}-b`, body, true)];
};

const homeFields = (group: string): FieldDef[] => [
  F.text('street', 'Rental home street address', { required: true, group }),
  F.text('unit', 'Unit', { group }),
  F.text('city', 'City', { required: true, group }),
  F.text('zip', 'ZIP code', { group }),
  F.text('otherState', 'State', { group, hint: 'Used only when "Other state" is selected at the top', showIf: (v) => !usState(regionOf(v)) }),
];
const stateOf = (ctx: Ctx) => usState(ctx.region)?.name ?? '{{otherState|State}}';
const homeOf = (ctx: Ctx) => `{{street|Street address}}${ctx.has('unit') ? ', Unit {{unit}}' : ''}, {{city|City}}, ${stateOf(ctx)} {{zip|ZIP code}}`;

/* 뉴욕 Good Cause 고지 */
const letterOf = (s: string) => s.slice(0, 1);
const SHORT_EXEMPT = ['Not adopted outside New York City', 'Small landlord', 'Owner-occupied, 10 or fewer units', 'Rent or evictions already regulated', 'Income-restricted housing', 'Condominium or cooperative', 'Built or certified within 30 years', 'Seasonal use', 'Care or retirement facility', 'Manufactured home', 'Hotel or transient use', 'Dormitory', 'Religious facility', 'Rent above the high-rent threshold'];
const SHORT_CAUSE = ['Sublet, owner of the lease returning', 'Housing tied to a job that ended', 'Unpaid rent', 'Lease violation not fixed after notice', 'Nuisance or damage', 'Occupancy violates the law', 'Illegal use', 'Refused access', 'Landlord or family will live there', 'Demolition', 'Leaving the rental market', 'Refused reasonable renewal terms'];
const coverField = (group: string, show?: FieldDef['showIf']) =>
  F.select('cover', 'Covered by just cause or good cause rules', [['yes', 'Yes'], ['no', 'No, exempt']], { group, hint: 'California Civil Code 1946.2 or the New York Good Cause Eviction Law', showIf: (v) => ['CA', 'NY'].includes(regionOf(v)) && (show?.(v) ?? true) });
const exemptField = (group: string, show?: FieldDef['showIf']) =>
  F.select('exempt', 'Why the home is exempt', GOOD_CAUSE.exempt.map((x, i) => [letterOf(x), SHORT_EXEMPT[i]]), { group, showIf: (v) => regionOf(v) === 'NY' && v.cover === 'no' && (show?.(v) ?? true) });

/** RPL 231-c가 정한 고지문. 해당하는 칸에 X를 찍는다 */
function goodCause(ctx: Ctx, cause: string): Block[] {
  const v = ctx.values;
  const exempt = v.cover === 'no';
  const mark = (on: boolean): Inline[] => [{ text: on ? 'X' : '', bold: true }];
  const grid = (id: string, list: string[], on: (l: string) => boolean) => table(id, ['Mark', 'Answer'], list.map((x) => [mark(on(letterOf(x))), x]), { widths: [9, 91], align: ['center', 'left'], top: true });
  return [
    pageBreak('gc-break'),
    section('gc', GOOD_CAUSE.title),
    para(ctx, 'gc-intro', GOOD_CAUSE.intro),
    strong('gc-fill', 'NOTICE (THIS SHOULD BE FILLED OUT BY YOUR LANDLORD)'),
    kvRows('gc-unit', [['Street', ctx.t('{{street|Street address}}')], ['Unit or apartment', ctx.has('unit') ? ctx.t('{{unit}}') : [{ text: '' }]], ['City/Town/Village', ctx.t('{{city|City}}')], ['State', [{ text: 'New York' }]], ['ZIP code', ctx.t('{{zip|ZIP code}}')]], 1),
    strong('gc-q1', GOOD_CAUSE.q1),
    grid('gc-a1', ['YES', 'NO'], (l) => l === (exempt ? 'N' : 'Y')),
    strong('gc-q2', GOOD_CAUSE.q2),
    grid('gc-a2', GOOD_CAUSE.exempt, (l) => exempt && l === (String(v.exempt ?? 'A'))),
    strong('gc-q3', GOOD_CAUSE.q3),
    grid('gc-a3', GOOD_CAUSE.rise, (l) => !exempt && l === 'A'),
    para(ctx, 'gc-why', `${GOOD_CAUSE.why} ${exempt ? 'Not applicable.' : 'Not applicable. The rent is not being increased above the threshold.'}`),
    strong('gc-q4', GOOD_CAUSE.q4),
    grid('gc-a4', GOOD_CAUSE.cause, (l) => l === (exempt ? 'A' : cause)),
  ];
}

/* ══════════════════════════════════════════════
 * 1. Residential Lease Agreement
 * ══════════════════════════════════════════════ */

const isFixed = (v: Values) => (v.term ?? 'fixed') === 'fixed';

export const usLease: TemplateDef = {
  id: 'us-lease-agreement',
  name: 'Residential Lease Agreement',
  category: 'trade',
  country: 'US',
  locale: 'en',
  layout: 'contract',
  summary: '미국 주택 임대차계약서. 임대료와 보증금, 수리와 출입, 해지 조항에 주별 법정 고지문과 납 페인트 고지, 입주 점검표까지',
  about: ['캘리포니아, 뉴욕, 텍사스, 플로리다는 주법이 정한 고지문이 저절로 들어가요', '보증금과 연체료가 주 한도를 넘으면 알려 줘요', '1978년 전에 지은 집이면 납 페인트 고지서를 붙여요', '입주와 퇴거 때 함께 쓰는 점검표를 넣을 수 있어요'],
  text: {
    en: { summary: 'Lease with rent, deposit, repair and entry terms, state notices, lead paint disclosure and move-in checklist', about: ['Adds the notices required in California, New York, Texas and Florida', 'Warns when the deposit or late fee passes the state limit', 'Attaches the lead paint disclosure for homes built before 1978', 'Optional checklist for move-in and move-out'] },
    ja: { summary: 'アメリカの住宅賃貸借契約書。賃料、敷金、修繕、立ち入り、解除の条項に、州別の法定告知、鉛塗料の開示、入居点検表まで', about: ['カリフォルニア、ニューヨーク、テキサス、フロリダは法定告知を自動で追加', '敷金や延滞料が州の上限を超えるとお知らせ', '1978年より前の住宅には鉛塗料の開示書を添付', '入居時と退去時に使う点検表を追加できます'] },
  },
  risk: 'high',
  company: { name: 'landlord', addr: 'landlordAddr', tel: 'landlordPhone' },
  fields: [
    F.date('signed', 'Lease date', { required: true, group: 'Parties' }),
    F.text('landlord', 'Landlord', { required: true, group: 'Parties' }),
    F.text('landlordAddr', 'Landlord address for notices', { required: true, group: 'Parties' }),
    F.phone('landlordPhone', 'Landlord phone', { group: 'Parties' }),
    F.text('manager', 'Property manager', { group: 'Parties', hint: 'Name, address and phone, if someone else manages the home' }),
    F.text('tenants', 'Tenants', { required: true, group: 'Parties', hint: 'Every adult who will sign' }),
    F.text('occupants', 'Other occupants', { group: 'Parties', hint: 'Children and anyone else who will live there' }),
    ...homeFields('Home'),
    F.text('included', 'Included with the home', { group: 'Home', placeholder: 'refrigerator, stove, one parking space' }),
    F.select('built', 'Year built', [['after', '1978 or later'], ['before', 'Before 1978']], { group: 'Home' }),
    F.area('leadKnown', 'Known lead paint or reports', { group: 'Home', hint: 'Leave blank if you know of none', showIf: (v) => v.built === 'before' }),
    F.select('term', 'Lease term', [['fixed', 'Fixed term'], ['monthly', 'Month to month']], { group: 'Term and rent' }),
    F.date('start', 'Start date', { required: true, group: 'Term and rent' }),
    F.date('end', 'End date', { group: 'Term and rent', required: true, showIf: isFixed }),
    F.money('rent', 'Monthly rent', { required: true, group: 'Term and rent' }),
    F.num('dueDay', 'Rent due on day', { group: 'Term and rent', default: '1' }),
    F.text('payHow', 'Payment methods', { group: 'Term and rent', placeholder: 'check, money order or bank transfer' }),
    F.text('payTo', 'Pay rent to', { group: 'Term and rent', hint: 'Name, phone, address, and office hours if rent can be paid in person' }),
    F.money('lateFee', 'Late fee', { group: 'Term and rent', hint: 'Leave blank for none' }),
    F.num('grace', 'Late after (days)', { group: 'Term and rent', default: '5' }),
    F.money('deposit', 'Security deposit', { group: 'Deposit' }),
    F.text('bank', 'Deposit held at', { group: 'Deposit', hint: 'Bank name and address' }),
    F.area('ownerPays', 'Utilities Landlord pays', { group: 'Rules', placeholder: 'Water\nTrash' }),
    F.select('pets', 'Pets', [['no', 'Not allowed'], ['ask', 'With written approval'], ['yes', 'Allowed']], { group: 'Rules' }),
    F.select('smoking', 'Smoking', [['no', 'Not allowed anywhere on the property'], ['out', 'Outdoors only']], { group: 'Rules' }),
    F.select('insure', 'Renter\'s insurance', [['ask', 'Recommended'], ['must', 'Required']], { group: 'Rules' }),
    F.area('extra', 'Other terms', { group: 'Rules', hint: 'One term per line' }),
    coverField('Disclosures'),
    exemptField('Disclosures'),
    F.select('flood', 'In a flood hazard area', [['no', 'Not that Landlord knows of'], ['yes', 'Yes'], ['moderate', 'Moderate risk (500-year floodplain)']], { group: 'Disclosures' }),
    F.area('floodPast', 'Past flooding in the home', { group: 'Disclosures', hint: 'What happened and when. Leave blank if none is known' }),
    F.select('floodClaim', 'Flood claims or aid', [['none', 'None'], ['claim', 'Insurance claim filed'], ['aid', 'Federal or other aid received'], ['both', 'Both']], { group: 'Disclosures' }),
    F.date('sprinkler', 'Sprinkler last inspected', { group: 'Disclosures', hint: 'Leave blank if the home has no working sprinkler system', showIf: (v) => regionOf(v) === 'NY' }),
    F.select('checklist', 'Move-in checklist', [['yes', 'Include'], ['no', 'Leave out']], { group: 'Disclosures' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const st = ctx.region;
    const art = writer(ctx);
    const fixed = isFixed(v);
    const past = ctx.has('floodPast');
    const claim = String(v.floodClaim ?? 'none');
    const zone = String(v.flood ?? 'no');
    const box = (on: boolean) => (on ? '[X]' : '[  ]');
    const aware = zone === 'yes' ? 'The home is in a special flood hazard area (100-year floodplain).' : zone === 'moderate' ? 'The home is in a moderate risk flood hazard area (500-year floodplain).' : 'Landlord does not know of the home being in a floodplain or flood hazard area.';
    const pastText = past ? 'Known past flooding: {{floodPast}}.' : 'Landlord does not know of any past flood damage to the home.';
    const claimText = claim === 'none' ? '' : ` ${claim === 'aid' ? 'Aid was received' : claim === 'claim' ? 'An insurance claim was filed' : 'An insurance claim was filed and aid was received'} for flood damage.`;
    const apart = st === 'TX' || (st === 'FL');
    const entry = st === 'TX' || st === 'NY' ? 'at reasonable times after reasonable notice, normally 24 hours' : 'at reasonable times after at least 24 hours\' written notice';
    const notices: Block[] = [];
    if (st === 'CA')
      notices.push(
        strong('ca-cover', v.cover === 'no' ? CA_TEXT.exempt : CA_TEXT.covered, 12),
        para(ctx, 'ca-megan', CA_TEXT.megan),
        bullets(ctx, 'ca-flood', [`Flood hazard: ${aware}`, ...CA_TEXT.flood])
      );
    if (st === 'NY')
      notices.push(
        strong('ny-sprinkler', ctx.has('sprinkler') ? `Sprinkler system: The home has a maintained and operative sprinkler system. Last maintenance and inspection: ${when(ctx.s('sprinkler'))}.` : 'Sprinkler system: There is no maintained and operative sprinkler system in the home.'),
        para(ctx, 'ny-flood', `Flood disclosure: ${aware} ${pastText}${claimText}`),
        para(ctx, 'ny-flood2', NY_FLOOD),
        para(ctx, 'ny-gc', 'The New York State Good Cause Eviction Law notice is attached and is part of this Lease.')
      );
    if (st === 'TX')
      notices.push(
        strong('tx-repair', 'TENANT\'S REPAIR REMEDIES: If Landlord does not repair a condition that materially affects the physical health or safety of an ordinary tenant after proper notice and a reasonable time, and Tenant is not behind in rent, Tenant may have the right under Sections 92.056 and 92.0561 of the Texas Property Code to end this Lease, to have the condition repaired and deduct the cost from rent, and to seek a court order and damages.'),
        para(ctx, 'tx-family', 'Tenants may have special statutory rights to terminate the lease early in certain situations involving family violence or a military deployment or transfer.'),
        para(ctx, 'tx-assault', 'Tenants may have special statutory rights to terminate the lease early in certain situations involving certain sexual offenses or stalking.'),
        para(ctx, 'tx-flood', 'The flood notice required by Section 92.0135 of the Texas Property Code is given in a separate document with this Lease.')
      );
    if (st === 'FL') notices.push(para(ctx, 'fl-radon', FL_TEXT.radon), ...FL_TEXT.deposit.map((x, i) => para(ctx, `fl-dep-${i}`, x)), para(ctx, 'fl-flood', 'The flood disclosure required by section 83.512, Florida Statutes, is given in a separate document with this Lease.'));
    if (!['CA', 'NY', 'TX', 'FL'].includes(st)) notices.push(para(ctx, 'gen-flood', `Flood disclosure: ${aware} ${pastText}${claimText}`));
    if (v.built === 'before') notices.push(para(ctx, 'lead-ref', 'The home was built before 1978. The attached lead-based paint disclosure is part of this Lease.'));
    const sign = (id: string): Block => ({ ...signature(ctx, null, [
      { title: 'LANDLORD', self: true, lines: [['Name', 'landlord'], ['Date', '']] },
      { title: 'TENANT', lines: [['Name', 'tenants'], ['Date', '']] },
    ]), id });
    const lead: Block[] = v.built !== 'before' ? [] : [
      pageBreak('lead-break'),
      section('lead', 'Lead-Based Paint Disclosure'),
      para(ctx, 'lead-home', `Home: ${homeOf(ctx)}`),
      strong('lead-w', 'Lead Warning Statement'),
      para(ctx, 'lead-warn', LEAD_WARNING),
      strong('lead-l', 'Landlord\'s Disclosure'),
      para(ctx, 'lead-known', ctx.has('leadKnown') ? 'Known lead-based paint, lead-based paint hazards, and records or reports given to Tenant: {{leadKnown}}.' : 'Landlord has no knowledge of lead-based paint or lead-based paint hazards in the home, and has no reports or records about them.'),
      strong('lead-t', 'Tenant\'s Acknowledgment'),
      para(ctx, 'lead-ack', 'Tenant has received copies of all information listed above and the pamphlet Protect Your Family From Lead in Your Home. Tenant initials: ________'),
      para(ctx, 'lead-agent', 'Agent, if any: Agent has informed Landlord of Landlord\'s obligations under 42 U.S.C. 4852d and is aware of the duty to ensure compliance. Agent signature and date: ________________________'),
      para(ctx, 'lead-cert', 'The parties have reviewed the information above and certify that, to the best of their knowledge, what they have stated is true and accurate.'),
      sign('lead-sign'),
    ];
    const flood: Block[] = !apart ? [] : [
      pageBreak('flood-break'),
      section('flood', st === 'TX' ? 'Flood Notice' : 'FLOOD DISCLOSURE'),
      para(ctx, 'flood-home', `Home: ${homeOf(ctx)}`),
      ...(st === 'TX'
        ? [
            para(ctx, 'flood-1', `{{landlord|Landlord}} ${box(zone === 'yes')} is or ${box(zone !== 'yes')} is not aware that the dwelling you are renting is located in a 100-year floodplain. If neither box is checked, you should assume the dwelling is in a 100-year floodplain. Even if the dwelling is not in a 100-year floodplain, the dwelling may still be susceptible to flooding. The Federal Emergency Management Agency (FEMA) maintains a flood map on its Internet website that is searchable by address, at no cost, to determine if a dwelling is located in a flood hazard area. Most tenant insurance policies do not cover damages or loss incurred in a flood. You should seek insurance coverage that would cover losses caused by a flood.`),
            para(ctx, 'flood-2', `{{landlord|Landlord}} ${box(past)} is or ${box(!past)} is not aware that the dwelling you are renting has flooded at least once within the last five years.${past ? ' Details: {{floodPast}}.' : ''}`),
          ]
        : [
            para(ctx, 'flood-1', 'Flood Insurance: Renters\' insurance policies do not include coverage for damage resulting from floods. Tenant is encouraged to discuss the need to purchase separate flood insurance coverage with Tenant\'s insurance agent.'),
            bullets(ctx, 'flood-2', [
              `Landlord has ${box(past)} has no ${box(!past)} knowledge of any flooding that has damaged the dwelling unit during Landlord's ownership of the dwelling unit.${past ? ' Details: {{floodPast}}.' : ''}`,
              `Landlord has ${box(['claim', 'both'].includes(claim))} has not ${box(!['claim', 'both'].includes(claim))} filed a claim with an insurance provider relating to flood damage in the dwelling unit, including, but not limited to, a claim with the National Flood Insurance Program.`,
              `Landlord has ${box(['aid', 'both'].includes(claim))} has not ${box(!['aid', 'both'].includes(claim))} received assistance for flood damage to the dwelling unit, including, but not limited to, assistance from the Federal Emergency Management Agency.`,
              'For the purposes of this disclosure, the term "flooding" means a general or temporary condition of partial or complete inundation of the dwelling unit caused by any of the following: (a) the overflow of inland or tidal waters; (b) the unusual and rapid accumulation of runoff or surface waters from any established water source, such as a river, stream, or drainage ditch; (c) sustained periods of standing water resulting from rainfall.',
            ], true),
          ]),
      para(ctx, 'flood-ack', 'Tenant received this document at or before signing the Lease.'),
      sign('flood-sign'),
    ];
    const bugs: Block[] = st !== 'CA' ? [] : [
      pageBreak('bug-break'),
      section('bug', 'Information about Bed Bugs'),
      ...CA_TEXT.bugs.map(([h, t], i): Block => ({ id: `bug-${i}`, type: 'paragraph', runs: [{ text: `${h}: `, bold: true }, { text: t }] })),
      strong('bug-s', 'Common signs and symptoms of a possible bed bug infestation:'),
      bullets(ctx, 'bug-l', CA_TEXT.bugSigns),
      para(ctx, 'bug-more', 'For more information, see the Internet Web sites of the United States Environmental Protection Agency and the National Pest Management Association.'),
      para(ctx, 'bug-report', 'Report suspected bed bugs to Landlord promptly and in writing at {{landlordAddr|address}}, or call {{landlordPhone|phone}}. Prompt reporting and cooperation with inspection and treatment keep an infestation from spreading.'),
    ];
    const check: Block[] = v.checklist === 'no' ? [] : [
      pageBreak('check-break'),
      section('check', 'Move-in and Move-out Checklist'),
      para(ctx, 'check-i', 'Walk through the home together, write down any damage, and keep a signed copy with dated photos.'),
      table('check-t', ['Area', 'Condition at move-in', 'Condition at move-out'], ['Entry, doors and locks', 'Living room walls and floor', 'Kitchen counters and cabinets', 'Stove and oven', 'Refrigerator', 'Sinks and plumbing', 'Bathroom', 'Bedroom 1', 'Bedroom 2', 'Closets', 'Windows and screens', 'Lights and outlets', 'Heating and cooling', 'Smoke and carbon monoxide alarms', 'Washer and dryer', 'Outdoor areas and parking', 'Keys and remotes (number)'].map((x) => [x, '', '']), { widths: [32, 34, 34] }),
      sign('check-sign'),
    ];
    return [
      title('RESIDENTIAL LEASE AGREEMENT'),
      para(ctx, 'intro', 'This Lease is made on {{signed|Lease date}} between {{landlord|Landlord}} ("Landlord") and {{tenants|Tenants}} ("Tenant"). If more than one person signs as Tenant, each is responsible for all duties under this Lease.'),
      kvRows('terms', [
        ['Home', ctx.t(homeOf(ctx))],
        ['Term', ctx.t(fixed ? '{{start|Start date}} to {{end|End date}}' : 'Month to month from {{start|Start date}}')],
        ['Monthly rent', ctx.t('{{rent|Amount}}')],
        ['Security deposit', ctx.t(ctx.has('deposit') || !ctx.has('rent') ? '{{deposit|Amount}}' : 'None')],
      ], 1),
      ...art('home', 'Home and Occupants', `Landlord rents the home to Tenant as a private residence${ctx.has('included') ? ', together with {{included}}' : ''}. ${ctx.has('occupants') ? 'Besides Tenant, these people will live there: {{occupants}}.' : 'Only Tenant and Tenant\'s minor children will live there.'} Anyone else needs Landlord\'s written consent, except people the law allows to live with Tenant.`),
      ...art('term', 'Term', fixed ? 'The Lease begins on {{start|the start date}} and ends on {{end|the end date}}. If Tenant stays after that date with Landlord\'s consent, the Lease continues month to month on the same terms until either party ends it with the notice the law requires.' : 'The Lease begins on {{start|the start date}} and continues month to month until either party ends it with the written notice the law requires.'),
      ...art('rent', 'Rent', [
        'Tenant will pay {{rent|the rent}} each month, in advance, on day {{dueDay|1}} of the month. Rent for a partial month is prorated by the day.',
        'Pay by {{payHow|payment methods}} to {{payTo|name, phone and address}}.',
        ...(num(v.lateFee) > 0 ? ['If rent is not received within {{grace|5}} days after it is due, Tenant will pay a late fee of {{lateFee}} for that month. The fee is a reasonable estimate of the cost of late payment.'] : []),
        'Rent may go up only after the term ends, or during a month-to-month tenancy, and only with the written notice and within the limits the law sets.',
      ]),
      ...(ctx.has('deposit') || !ctx.has('rent') ? art('deposit', 'Security Deposit', [
        `Tenant will pay a security deposit of {{deposit|amount}} before moving in.${ctx.has('bank') ? ' Landlord will hold it at {{bank}}.' : ''} It is not rent, and Tenant may not use it as the last month's rent without Landlord's written consent.`,
        `Landlord may deduct only unpaid rent, the cost of repairing damage beyond ordinary wear and tear, ${st === 'NY' ? 'unpaid utility charges due to Landlord, and the cost of moving and storing Tenant\'s belongings' : 'cleaning needed to return the home to its move-in condition, and other amounts the law allows'}.`,
        DEPOSIT_RETURN[st] ?? `Landlord will return the deposit with an itemized statement of any deductions within the time the law of ${stateOf(ctx)} requires.`,
      ]) : []),
      ...art('util', 'Utilities', ctx.has('ownerPays') ? 'Landlord pays for the utilities and services listed below. Tenant pays for all others.' : 'Tenant pays for all utilities and services used in the home.'),
      ...(ctx.has('ownerPays') ? [lines(ctx, 'util-l', 'ownerPays')] : []),
      ...art('care', 'Condition and Repairs', [
        'Landlord will keep the home fit to live in, follow building and health codes, and make needed repairs within a reasonable time after notice.',
        'Tenant will keep the home clean, use appliances and fixtures properly, tell Landlord promptly in writing about anything that needs repair, and pay for damage Tenant or guests cause beyond ordinary wear and tear.',
        'Tenant will not paint, remodel or change locks without Landlord\'s written consent, and will not disable smoke or carbon monoxide alarms.',
      ]),
      ...art('entry', 'Landlord\'s Entry', `Landlord may enter to inspect, make repairs or show the home ${entry}, and without notice in an emergency.`),
      ...art('rules', 'Use of the Home', [
        'Tenant will follow the law and will not disturb neighbors or damage the property.',
        v.pets === 'yes' ? 'Pets are allowed. Tenant is responsible for any damage or disturbance they cause.' : v.pets === 'ask' ? 'Pets need Landlord\'s written approval. Assistance animals are not pets and are handled as the law requires.' : 'Pets are not allowed. Assistance animals are not pets and are handled as the law requires.',
        v.smoking === 'out' ? 'Smoking is allowed outdoors only, away from doors and windows.' : 'Smoking and vaping are not allowed anywhere on the property, indoors or outdoors.',
        v.insure === 'must' ? 'Tenant will keep renter\'s insurance during the Lease and give Landlord proof of it. Landlord\'s insurance does not cover Tenant\'s belongings.' : 'Landlord\'s insurance does not cover Tenant\'s belongings. Landlord recommends renter\'s insurance.',
        'Tenant may not sublet the home or transfer this Lease without Landlord\'s written consent, except as the law allows.',
      ]),
      ...art('default', 'Default', 'If Tenant does not pay rent or breaks this Lease, Landlord may give the written notice the law requires and, if the problem is not fixed in time, ask a court to end the tenancy. Landlord will not lock Tenant out, remove belongings or shut off utilities. If Tenant leaves early, Tenant owes rent until the term ends or the home is rented again, whichever is first, and Landlord will make reasonable efforts to rent it again.'),
      ...art('out', 'Moving Out', 'When the Lease ends, Tenant will remove all belongings, clean the home, return the keys and give Landlord a forwarding address in writing.'),
      ...art('notice', 'Notices and Management', `Notices must be in writing. Notices to Tenant go to the home. Notices and legal papers for Landlord go to {{landlord|Landlord}}, {{landlordAddr|address}}, {{landlordPhone|phone}}.${ctx.has('manager') ? ' The home is managed by {{manager}}.' : ''}`),
      ...art('law', 'General', `The law of ${stateOf(ctx)} governs this Lease. If a term conflicts with the law, the law applies and the rest of the Lease stays in effect. Nothing in this Lease waives a right the law gives Tenant. This Lease is the full agreement and may be changed only in writing signed by both parties. Each party will receive a signed copy.`),
      ...(ctx.has('extra') ? [...art('extra', 'Other Terms', 'The parties also agree:'), lines(ctx, 'extra-l', 'extra')] : []),
      ...(notices.length ? [...art('disc', 'Required Notices', 'Landlord gives Tenant these notices:'), ...notices] : []),
      para(ctx, 'close', 'By signing, the parties agree to this Lease and Tenant confirms receiving its attachments.'),
      signature(ctx, null, [
        { title: 'LANDLORD', self: true, lines: [['Name', 'landlord'], ['Date', '']] },
        { title: 'TENANT', lines: [['Name', 'tenants'], ['Date', '']] },
      ]),
      ...lead,
      ...flood,
      ...bugs,
      ...(st === 'NY' ? goodCause(ctx, 'B') : []),
      ...check,
    ];
  },
  validate(v) {
    const st = regionOf(v);
    const issues: Issue[] = [...stateIssue(v), ...(isFixed(v) ? orderIssue(v, 'start', 'end', 'The end date is before the start date') : [])];
    const add = (level: Issue['level'], message: string, field?: string) => issues.push({ level, field, message });
    const [rent, dep, fee, grace] = [num(v.rent), num(v.deposit), num(v.lateFee), num(v.grace ?? 5)];
    const day = num(v.dueDay ?? 1);
    if (day < 1 || day > 28) add('warning', 'Pick a due day from 1 to 28 so it exists in every month', 'dueDay');
    if (rent > 0 && dep > rent) {
      if (st === 'NY') add('error', 'New York limits the security deposit to one month\'s rent', 'deposit');
      if (st === 'CA' && dep > rent * 2) add('error', 'California never allows a deposit above two months\' rent', 'deposit');
      else if (st === 'CA') add('warning', 'California limits the deposit to one month\'s rent. Two months is allowed only for small landlords (up to two properties and four units), and not from a service member', 'deposit');
    }
    if (rent > 0 && fee > 0) {
      const pct = (fee / rent) * 100;
      if (st === 'NY' && fee > Math.min(50, rent * 0.05)) add('error', `New York limits late fees to the lower of $50 or 5% of the rent (${usd(Math.min(50, rent * 0.05))} here)`, 'lateFee');
      if (st === 'NY' && grace < 5) add('error', 'New York allows a late fee only when rent is more than five days late', 'grace');
      if (st === 'TX' && grace < 2) add('error', 'Texas allows a late fee only after rent is unpaid for two full days', 'grace');
      if (st === 'TX' && pct > 10) add('warning', 'Texas presumes a late fee reasonable up to 12% of the rent (10% in buildings with more than four units)', 'lateFee');
      if (!['NY', 'TX'].includes(st) && pct > 5) add('warning', 'Late fees above about 5% of the rent are often challenged. Keep the fee close to your actual cost', 'lateFee');
    }
    if (st === 'CA' && trim(v.payHow) && !/check|money order|cheque/i.test(trim(v.payHow))) add('error', 'California requires at least one way to pay that is neither cash nor electronic, such as a check', 'payHow');
    if (['CA', 'FL', 'NY'].includes(st) && dep > 0 && st !== 'CA' && !trim(v.bank)) add('warning', st === 'NY' ? 'New York: tell the tenant in writing the bank name, address and amount when the deposit is in a bank' : 'Florida landlords with five or more units must tell the tenant where the deposit is held', 'bank');
    if (st === 'CA') add('info', 'California: exempt status applies only to certain homes, such as a separately owned house whose owner is not a corporation. Some homes also need notices about mold, pest control, asbestos or a nearby military site');
    if (st === 'NY') add('info', 'New York City homes also need the window guard, lead paint and bed bug history forms, and rent-stabilized homes need the DHCR lease rider');
    if (st === 'TX') add('info', 'Texas: apartment complexes must also give their parking rules. An owner may charge a late fee only if it is in this written lease');
    if (st === 'FL') add('info', 'Florida: sending notices by e-mail or charging an early termination fee needs a separate signed addendum');
    if (!['CA', 'NY', 'TX', 'FL'].includes(st)) add('warning', 'State-specific notices and limits are built in only for California, New York, Texas and Florida. Check the deposit, late fee and disclosure rules for this state before signing');
    if (v.built === 'before') add('info', 'Give the tenant the EPA pamphlet Protect Your Family From Lead in Your Home and keep the signed disclosure for three years');
    add('info', 'City and county rent rules can add stricter limits');
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 2. Eviction Notice
 * ══════════════════════════════════════════════ */

const kindOf = (v: Values) => String(v.kind ?? 'pay') as NoticeKind;
const livedOf = (v: Values) => String(v.lived ?? 'under1') as Lived;
const kindIs = (...k: NoticeKind[]) => (v: Values) => k.includes(kindOf(v));

export const usEviction: TemplateDef = {
  id: 'us-eviction-notice',
  name: 'Eviction Notice',
  category: 'trade',
  country: 'US',
  locale: 'en',
  layout: 'contract',
  summary: '미국 퇴거 통지서. 임대료 연체, 계약 위반, 즉시 퇴거, 임대차 종료 네 가지를 주별 기간과 문구로 쓰고 전달 확인서까지',
  about: ['상황 네 가지 가운데 고르면 제목과 본문이 바뀌어요', '전달일부터 주법의 최소 기간을 세어 너무 이른 기한을 막아 줘요', '뉴욕 Good Cause 고지문과 캘리포니아 법정 문구가 들어가요', '언제 어떻게 전달했는지 남기는 확인서가 붙어요'],
  text: {
    en: { summary: 'Notice for unpaid rent, a lease violation or ending a tenancy, with state notice periods and proof of service', about: ['Choose one of four situations and the wording changes', 'Counts the state minimum from the delivery date and stops a deadline that is too early', 'Includes the New York Good Cause notice and the California statement', 'Proof of service page for how and when it was delivered'] },
    ja: { summary: 'アメリカの退去通知書。家賃滞納、契約違反、即時退去、賃貸借の終了の四種類を州別の期間と文言で作成。送達確認書つき', about: ['四つの状況から選ぶと題名と本文が変わります', '送達日から州の最低期間を数え、早すぎる期限を防ぎます', 'ニューヨークのGood Cause告知とカリフォルニアの法定文言を収録', 'いつどう渡したかを残す送達確認書つき'] },
  },
  risk: 'high',
  company: { name: 'landlord', addr: 'landlordAddr', tel: 'landlordPhone' },
  fields: [
    F.select('kind', 'Reason for the notice', [['pay', 'Unpaid rent'], ['cure', 'Lease violation that can be fixed'], ['quit', 'Serious violation, no chance to fix'], ['end', 'Ending or not renewing the tenancy']], { group: 'Notice' }),
    F.date('served', 'Delivery date', { required: true, group: 'Notice', hint: 'The day you will deliver this notice' }),
    F.num('days', 'Days to respond', { group: 'Notice', hint: 'Leave blank to use the minimum for California, New York, Texas or Florida' }),
    F.date('deadline', 'Deadline date', { required: true, group: 'Notice', hint: 'Last day to pay, fix the problem or move out' }),
    F.text('tenants', 'Tenants', { required: true, group: 'Parties', hint: 'Every tenant named in the lease' }),
    F.text('landlord', 'Landlord', { required: true, group: 'Parties' }),
    F.text('landlordAddr', 'Landlord address', { required: true, group: 'Parties' }),
    F.phone('landlordPhone', 'Landlord phone', { required: true, group: 'Parties' }),
    F.text('signer', 'Signed by', { group: 'Parties', placeholder: 'Name, Title' }),
    ...homeFields('Home'),
    F.text('county', 'County', { group: 'Home' }),
    F.date('lease', 'Lease date', { group: 'Home' }),
    F.items('due', 'Unpaid rent', [col('period', 'Rent period', 'text', { width: 44, required: true }), col('date', 'Due date', 'date', { width: 28 }), col('amount', 'Unpaid rent', 'money', { width: 28 })], { group: 'Details', required: true, emptyRows: 2, hint: 'Rent only. Leave out late fees, utilities and other charges', showIf: kindIs('pay') }),
    F.text('payTo', 'Pay to', { group: 'Details', hint: 'Person who accepts the rent, if not the landlord', showIf: kindIs('pay') }),
    F.text('payHours', 'Hours for payment in person', { group: 'Details', placeholder: 'Monday to Friday, 9 a.m. to 5 p.m.', showIf: kindIs('pay') }),
    F.text('term', 'Lease section', { group: 'Details', placeholder: 'Section 8, Pets', showIf: kindIs('cure', 'quit') }),
    F.area('facts', 'What happened', { group: 'Details', required: true, hint: 'Dates and facts, in full sentences', showIf: kindIs('cure', 'quit') }),
    F.area('fix', 'How to fix it', { group: 'Details', required: true, showIf: kindIs('cure') }),
    F.select('lived', 'Time the tenant has lived there', [['under1', 'Less than 1 year'], ['one', '1 year to 2 years'], ['two', 'More than 2 years']], { group: 'Details', showIf: kindIs('end') }),
    F.area('reason', 'Reason for ending', { group: 'Details', showIf: kindIs('end') }),
    F.money('reloc', 'Relocation assistance', { group: 'Details', hint: 'If the law requires it. In California, one month\'s rent for a no-fault reason', showIf: kindIs('end') }),
    F.select('relocHow', 'Relocation assistance paid by', [['pay', 'Payment to the tenant'], ['waive', 'Waiving the final month\'s rent']], { group: 'Details', showIf: (v) => kindOf(v) === 'end' && num(v.reloc) > 0 }),
    coverField('Good cause', kindIs('pay', 'end')),
    exemptField('Good cause', kindIs('pay', 'end')),
    F.select('cause', 'Good cause for not renewing', GOOD_CAUSE.cause.slice(2).map((x, i) => [letterOf(x), SHORT_CAUSE[i]]), { group: 'Good cause', showIf: (v) => regionOf(v) === 'NY' && v.cover !== 'no' && kindOf(v) === 'end' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const st = ctx.region;
    const kind = kindOf(v);
    const rule = noticeRule(st, kind, livedOf(v));
    const days = ctx.has('days') || !rule ? '{{days|number of}}' : String(rule.days);
    const court = rule?.court ? ', not counting Saturdays, Sundays and court holidays,' : '';
    const home = homeOf(ctx);
    const rows = ctx.items('due');
    const total = Math.round(rows.reduce((a, r) => a + num(r.amount), 0) * 100) / 100;
    const sumText = rows.length ? usd(total) : '{{due|total}}';
    const quit = st === 'CA' ? 'QUIT' : 'VACATE';
    const names: Record<NoticeKind, string> = {
      pay: st === 'NY' ? 'RENT DEMAND' : `NOTICE TO PAY RENT OR ${quit}`,
      cure: st === 'NY' ? 'NOTICE TO CURE' : `NOTICE TO CURE VIOLATION OR ${quit}`,
      quit: `NOTICE TO ${quit}`,
      end: 'NOTICE OF TERMINATION OF TENANCY',
    };
    const facts: Block[] = [section('facts-h', 'Lease Violation'), ...(ctx.has('term') ? [para(ctx, 'facts-t', 'Lease section: {{term}}')] : []), para(ctx, 'facts', '{{facts|What happened, with dates}}')];
    const body: Block[] = [];
    if (kind === 'pay') {
      const payee = ctx.has('payTo') ? '{{payTo}}' : '{{landlord|Landlord}}';
      body.push(
        para(ctx, 'ask', st === 'FL'
          ? `You are hereby notified that you are indebted to me in the sum of ${sumText} for the rent and use of the premises ${home}, {{county|County}} County, Florida, now occupied by you and that I demand payment of the rent or possession of the premises within ${days} days (excluding Saturday, Sunday, and legal holidays) from the date of delivery of this notice, to wit: on or before {{deadline|date}}.`
          : `You owe ${sumText} in rent for the home. Within ${days} days${court} after this notice is delivered to you, on or before {{deadline|date}}, you must either pay this amount in full or move out and return possession of the home to Landlord.`),
        section('due-h', 'Unpaid Rent'),
        itemsTable(ctx, 'due', 'due', { foot: [{ label: 'Total rent due', value: [{ text: usd(total), bold: true }] }] }),
        section('pay-h', 'How to Pay'),
        kvRows('pay', [['Pay to', ctx.t(payee)], ['Phone', ctx.t('{{landlordPhone|Phone}}')], ['Address', ctx.t('{{landlordAddr|Address}}')], ['In person', ctx.has('payHours') || !ctx.has('landlord') ? ctx.t('{{payHours|Days and hours}}') : [{ text: 'Not available. Pay by mail.' }]]], 2)
      );
    }
    if (kind === 'cure')
      body.push(...facts, section('fix-h', 'What You Must Do'), para(ctx, 'fix', '{{fix|How to fix the violation}}'), para(ctx, 'ask', st === 'FL'
        ? `Demand is hereby made that you remedy the noncompliance within ${days} days of receipt of this notice, on or before {{deadline|date}}, or your lease shall be deemed terminated and you shall vacate the premises upon such termination. If this same conduct or conduct of a similar nature is repeated within 12 months, your tenancy is subject to termination without further warning and without your being given an opportunity to cure the noncompliance.`
        : st === 'NY'
          ? `The violation must stop and be corrected within ${days} days after you receive this notice, on or before {{deadline|date}}. If it is not, Landlord may end your tenancy by a separate written notice and then start a court case.`
          : `Within ${days} days${court} after this notice is delivered to you, on or before {{deadline|date}}, you must either correct the violation or move out and return possession of the home to Landlord. If you do neither, Landlord may end your tenancy and file an eviction case in court.`));
    if (kind === 'quit')
      body.push(para(ctx, 'ask', st === 'FL'
        ? `You are advised that your lease is terminated effective immediately. You shall have ${days} days from the delivery of this letter to vacate the premises, on or before {{deadline|date}}. This action is taken because of the noncompliance described below.`
        : `Your tenancy is ended because of the violation described below. You must move out and return possession of the home to Landlord within ${days} days${court} after this notice is delivered to you, on or before {{deadline|date}}. This notice does not offer a chance to correct the violation.`), ...facts, para(ctx, 'after', 'If you do not move out by the deadline, Landlord may file an eviction case in court.'));
    if (kind === 'end')
      body.push(
        para(ctx, 'ask', `Your tenancy of the home will end on {{deadline|date}}, at least ${rule?.month && !ctx.has('days') ? 'one month' : `${days} days`} after this notice is delivered to you. You must move out and return the keys on or before that date. Rent is due until then.`),
        ...(ctx.has('reason') || !ctx.has('landlord') ? [section('why-h', 'Reason'), para(ctx, 'why', '{{reason|Reason for ending the tenancy}}')] : []),
        ...(num(v.reloc) > 0 ? [section('reloc-h', 'Relocation Assistance'), para(ctx, 'reloc', v.relocHow === 'waive' ? 'You have a right to relocation assistance or a rent waiver. Landlord waives {{reloc}} of rent for the final month of your tenancy, and no rent is due for that month.' : 'You have a right to relocation assistance or a rent waiver. Landlord will pay you {{reloc}} within 15 calendar days after this notice is served.')] : []),
        ...(st === 'CA' ? [section('claim-h', 'Belongings Left Behind'), para(ctx, 'claim', CA_TEXT.reclaim)] : []),
        section('dep-h', 'Security Deposit'),
        para(ctx, 'dep', `Give Landlord your new address in writing. ${DEPOSIT_RETURN[st] ?? 'Landlord will return your deposit as the law requires.'}`)
      );
    const gc = st === 'NY' && (kind === 'pay' || kind === 'end');
    return [
      title(names[kind]),
      kvRows('head', [
        ['To', ctx.t('{{tenants|Tenants}} and all others living in the home')],
        ['Home', ctx.t(`${home}${ctx.has('county') ? ' ({{county}} County)' : ''}`)],
        ['Lease', ctx.t(ctx.has('lease') || !ctx.has('landlord') ? 'Dated {{lease|Lease date}}' : 'Current rental agreement')],
        ['Delivery date', ctx.t('{{served|Delivery date}}')],
      ], 1),
      ...body,
      para(ctx, 'rights', `${kind === 'pay' ? 'If you do not pay in full or move out by the deadline, Landlord may end your tenancy and file an eviction case in court. ' : ''}This notice is not a court order. Only a court can order you to leave. You may have rights or defenses under federal, state or local law, and may wish to speak with a lawyer or a legal aid office.${gc ? ' The New York State Good Cause Eviction Law notice is attached and is part of this notice.' : ''}`),
      signature(ctx, null, [{ title: 'LANDLORD', self: true, lines: [['Landlord', 'landlord'], ['Name, title', 'signer'], ...(kind === 'pay' ? [] : [['Address', 'landlordAddr'], ['Phone', 'landlordPhone']] as Array<[string, string]>), ['Date', '']] }]),
      ...(gc ? goodCause(ctx, kind === 'end' ? String(v.cause ?? 'C') : 'E') : []),
      pageBreak('ps-break'),
      section('ps', 'Proof of Service'),
      para(ctx, 'ps-i', `Fill this in after delivery and keep it with a copy of the notice. Home: ${home}`),
      kvRows('ps-t', [['Person who received it', [{ text: '' }]], ['Date and time', [{ text: '' }]], ['Place', [{ text: '' }]], ['Date copies were mailed', [{ text: '' }]]], 1),
      table('ps-way', ['Mark', 'How the notice was delivered'], serviceWays(st, kind).map((x) => ['', x]), { widths: [9, 91], align: ['center', 'left'] }),
      para(ctx, 'ps-d', 'I am at least 18 years old. I declare that I delivered this notice as marked above and that this statement is true and correct.'),
      { ...signature(ctx, null, [{ title: 'SERVED BY', lines: [['Name', ''], ['Date', '']] }]), id: 'ps-sign' },
    ];
  },
  validate(v) {
    const st = regionOf(v);
    const kind = kindOf(v);
    const issues: Issue[] = [...stateIssue(v)];
    const add = (level: Issue['level'], message: string, field?: string) => issues.push({ level, field, message });
    const rule = noticeRule(st, kind, livedOf(v));
    const days = num(v.days);
    const [served, deadline] = [trim(v.served), trim(v.deadline)];
    if (!rule && !(days > 0)) add('error', `Enter the number of days ${usState(st)?.name ?? 'your state'} requires for this kind of notice`, 'days');
    if (rule && days > 0 && days < rule.days) add(st === 'TX' ? 'warning' : 'error', st === 'TX' ? 'Texas requires three days unless the written lease sets another period. Use a shorter period only if the lease says so' : `${usState(st)!.name} requires at least ${rule.days} days for this notice`, 'days');
    if (/^\d{4}-\d\d-\d\d$/.test(served) && deadline && (rule || days > 0)) {
      const min = earliest(served, days > 0 ? { ...rule, days, month: false } : rule!);
      if (deadline < min) add('error', `The deadline is too early. Counting from delivery on ${when(served)}, the earliest is ${when(min)}`, 'deadline');
    }
    if (kind === 'pay') {
      const rows = rowsOf(v, 'due');
      if (rows.some((r) => /late|fee|utilit|water|electric|repair|deposit/i.test(trim(r.period)))) add('error', 'List rent only. A notice that includes late fees or other charges can be thrown out', 'due');
      if (st === 'CA' && served && rows.some((r) => trim(r.date) && trim(r.date) < `${Number(served.slice(0, 4)) - 1}${served.slice(4)}`)) add('error', 'California allows this notice only for rent that came due within the past year', 'due');
      if (st === 'CA' && !trim(v.payHours)) add('info', 'California: if the tenant can pay in person, the notice must list the usual days and hours', 'payHours');
      if (st === 'FL' && !trim(v.county)) add('error', 'The Florida form must name the county of the home', 'county');
      if (st === 'NY') add('info', 'New York: also send a certified-mail notice when rent is more than five days late. Missing it can be a defense for the tenant');
      if (st === 'TX') add('info', 'Texas: a tenant who has not paid late before must get a notice to pay rent or vacate, not only a notice to vacate');
      add('warning', 'Homes with a federally backed mortgage, a housing voucher or a federal subsidy may need 30 days\' notice for unpaid rent under the CARES Act. Courts differ, so check before using a shorter period');
    }
    if (st === 'NY' && kind === 'quit') add('warning', 'The New York rules built into this form do not cover a notice without a chance to fix the problem. Get legal advice before using it');
    if (st === 'CA' && kind === 'cure') add('info', 'California: for homes covered by just cause rules, a second three-day notice to quit is needed if the violation is not fixed');
    if (kind === 'end') {
      const covered = v.cover !== 'no';
      if (st === 'CA' && covered && livedOf(v) !== 'under1') {
        if (!trim(v.reason)) add('error', 'California requires the just cause to be stated after the tenant has lived there for 12 months', 'reason');
        if (!(num(v.reloc) > 0)) add('warning', 'California: a no-fault reason also needs relocation assistance or a rent waiver equal to one month\'s rent, or the notice is void', 'reloc');
      }
      if (st === 'NY' && covered && !trim(v.reason)) add('error', 'New York requires a good cause for not renewing a covered tenancy', 'reason');
      if (st === 'FL') add('info', 'Florida: for a month-to-month tenancy, the notice must be given at least 30 days before the end of a monthly period', 'deadline');
      add('info', 'A fixed-term lease normally cannot be ended early without a violation');
    }
    if (rule?.court) add('info', 'The deadline skips weekends and the main federal and California court holidays. Check your local court calendar, and move the date if delivery is later than planned', 'deadline');
    if (!['CA', 'NY', 'TX', 'FL'].includes(st)) add('warning', 'Notice periods are built in only for California, New York, Texas and Florida. Confirm this state\'s period, wording and delivery rules first');
    add('info', 'City and county rules, and subsidized housing programs, can require longer notice or other wording');
    return issues;
  },
};

export const US7 = [usLease, usEviction];

const HOME = { street: '214 Alder Street', unit: '3B', city: 'Albany', zip: '12207' };

export const US7_SAMPLES: Record<string, Values> = {
  'us-lease-agreement': {
    [REGION_KEY]: 'NY', signed: '2027-01-11', landlord: 'Marlow Homes LLC', landlordAddr: '88 Quarry Road, Albany, NY 12207', landlordPhone: '(518) 555-0142',
    tenants: 'Dana Whitfield and Chris Moreno', occupants: 'Riley Moreno (age 6)', ...HOME, included: 'refrigerator, stove and one parking space', built: 'after',
    term: 'fixed', start: '2027-02-01', end: '2028-01-31', rent: '1850', dueDay: '1', payHow: 'check, money order or bank transfer', payTo: 'Marlow Homes LLC, 88 Quarry Road, Albany, NY 12207, (518) 555-0142',
    lateFee: '50', grace: '5', deposit: '1850', bank: 'Hudson Valley Example Bank, 10 State Street, Albany, NY 12207', ownerPays: 'Water and sewer\nTrash collection', pets: 'ask', smoking: 'no', insure: 'ask',
    extra: 'Tenant will clear snow from the front steps\nLaundry room hours are 7 a.m. to 10 p.m.', cover: 'yes', flood: 'no', floodClaim: 'none', checklist: 'yes',
  },
  'us-eviction-notice': {
    [REGION_KEY]: 'NY', kind: 'pay', served: '2027-01-11', deadline: '2027-01-26', tenants: 'Dana Whitfield and Chris Moreno', landlord: 'Marlow Homes LLC', landlordAddr: '88 Quarry Road, Albany, NY 12207', landlordPhone: '(518) 555-0142', signer: 'Pat Marlow, Manager',
    ...HOME, county: 'Albany', lease: '2026-02-01', due: [{ period: 'December 2026', date: '2026-12-01', amount: '1850' }, { period: 'January 2027 (partial payment received)', date: '2027-01-01', amount: '925' }], payHours: 'Monday to Friday, 9 a.m. to 5 p.m.', cover: 'yes',
  },
};
