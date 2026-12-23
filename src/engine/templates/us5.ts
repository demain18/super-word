/**
 * 미국 양식 5차(인사 5종). 2026-12 미국 서식 사이트 인기 목록과 검색 수요로 골랐다(docs/TEMPLATES.md 6절, 7절).
 * 문서는 영어, 기본 설명은 한국어(text.en, text.ja에 번역).
 */
import type { Block, FieldDef, Issue, TemplateDef, Values } from '../types';
import { daysBetween } from '../format';
import { REGION_KEY, usState } from '../regions';
import { F, barRow, bodyCell, bullets, clause, col, form, formGroup, itemsTable, lines, note, pageBreak, para, signature, splitLines, stack, table, title } from './kit';
import { governingState, regionOf } from './us';
import { BAN_BOX, FINAL_PAY_FIRED, MA_POLYGRAPH, SEPARATION_NOTICE, exemptIssue, lowIn, num, orderIssue, stateIssue, trim, val, type Ctx } from './us-law';

const opt = (ctx: Ctx, field: string, blocks: () => Block[]): Block[] => (ctx.has(field) ? blocks() : []);
const choice = (id: string, label: string, options: Array<[string, string]>, o: Partial<FieldDef>) => F.select(id, label, options, { default: '', ...o });
/** 고르지 않으면 빈 네모만 늘어놓아 손으로 표시할 수 있게 한다 */
const checks = (ctx: Ctx, field: string, options: Array<[string, string]>) => {
  const cur = trim(ctx.values[field]);
  return [{ text: options.filter(([id]) => id).map(([id, label]) => `${id === cur ? '☑' : '☐'}\u00a0${label.replace(/ /g, '\u00a0')}`).join('   '), field }];
};
const YES_NO: Array<[string, string]> = [['', 'Choose one'], ['yes', 'Yes'], ['no', 'No']];
/** 번호가 이어지는 조항. 문자열은 문단, 배열은 목록 */
const writer = (ctx: Ctx) => {
  let n = 0;
  return (id: string, h: string, body: string | string[]): Block[] => [clause(id, `${++n}. ${h}`), Array.isArray(body) ? bullets(ctx, `${id}-b`, body, true) : para(ctx, `${id}-b`, body)];
};

/* ══════════════════════════════════════════════
 * 1. Employment Agreement
 * ══════════════════════════════════════════════ */

export const usEmployment: TemplateDef = {
  id: 'us-employment-agreement',
  name: 'Employment Agreement',
  category: 'hr',
  country: 'US',
  locale: 'en',
  layout: 'contract',
  summary: '미국 고용계약서. 직무와 급여, 복리후생, 비밀유지, 발명 양도, 해지와 퇴직금, 준거법까지 갖춘 정식 계약서',
  about: [
    '주별 면제직(exempt) 급여 기준에 못 미치면 알려 줘요',
    '영업비밀보호법(DTSA) 고지와 직원의 법적 권리 조항을 넣어 두었어요',
    '발명 양도 조항에 캘리포니아, 일리노이, 워싱턴이 요구하는 예외 통지가 들어 있어요',
    '주마다 효력이 달라 문제가 되는 경업금지 조항은 넣지 않았어요',
  ],
  text: {
    en: {
      summary: 'Employment agreement with duties, pay, benefits, confidentiality, invention assignment, termination, severance and governing law',
      about: ['Warns when an exempt salary is below the federal or state level', 'Includes the DTSA notice and a protected rights clause', 'Invention assignment carries the exception notice required in California, Illinois and Washington', 'Leaves out non-compete terms, which many states restrict or void'],
    },
    ja: {
      summary: 'アメリカの雇用契約書。職務、給与、福利厚生、秘密保持、発明の譲渡、終了と退職手当、準拠法まで',
      about: ['免除職の給与が連邦や州の基準を下回るとお知らせ', 'DTSAの通知と従業員の法的権利の条項つき', '発明譲渡の条項にカリフォルニア、イリノイ、ワシントンで必要な例外の通知を記載', '州により無効となる競業避止条項は入れていません'],
    },
  },
  risk: 'high',
  company: { name: 'company', addr: 'companyAddr' },
  fields: [
    F.date('effective', 'Agreement date', { required: true, group: 'Parties' }),
    F.text('company', 'Company (legal name)', { required: true, group: 'Parties' }),
    F.text('companyAddr', 'Company address', { group: 'Parties' }),
    F.text('companySigner', 'Company signer', { group: 'Parties', placeholder: 'Name, Title' }),
    F.text('employee', 'Employee', { required: true, group: 'Parties' }),
    F.text('employeeAddr', 'Employee address', { group: 'Parties' }),
    F.text('position', 'Job title', { required: true, group: 'Position' }),
    F.text('manager', 'Reports to', { group: 'Position' }),
    F.date('startDate', 'Start date', { required: true, group: 'Position' }),
    F.text('location', 'Work location', { group: 'Position', placeholder: '500 Pine Street, San Francisco, hybrid' }),
    F.area('duties', 'Main duties', { group: 'Position', hint: 'One duty per line' }),
    F.select('classification', 'Classification', [['Full-time, exempt', 'Full-time, exempt'], ['Full-time, non-exempt', 'Full-time, non-exempt'], ['Part-time, non-exempt', 'Part-time, non-exempt']], { group: 'Pay' }),
    F.money('pay', 'Pay', { required: true, group: 'Pay' }),
    F.select('payUnit', 'Per', [['year', 'Year'], ['hour', 'Hour']], { group: 'Pay' }),
    F.select('payFrequency', 'Paid', [['every two weeks', 'Every two weeks'], ['twice a month', 'Twice a month'], ['every week', 'Every week'], ['once a month', 'Once a month']], { group: 'Pay' }),
    F.text('bonus', 'Bonus or commission', { group: 'Pay', placeholder: 'an annual bonus of up to 10% of base salary, based on written goals' }),
    F.area('benefits', 'Benefits', { group: 'Benefits', placeholder: 'Medical, dental and vision coverage\n401(k) with 4% company match' }),
    F.num('pto', 'Paid time off (days per year)', { group: 'Benefits' }),
    F.num('noticeDays', 'Requested notice (days)', { group: 'Ending', default: '14' }),
    F.num('severanceWeeks', 'Severance (weeks of pay)', { group: 'Ending', hint: 'Leave blank for none' }),
    F.select('inventions', 'Invention assignment', [['yes', 'Include'], ['no', 'Leave out']], { group: 'Protection' }),
    F.text('venue', 'Courts located in', { group: 'Governing law', placeholder: 'San Francisco County' }),
    F.text('otherState', 'Governing law state', { group: 'Governing law', hint: 'Used only when "Other state" is selected at the top', showIf: (v) => !usState(regionOf(v)) }),
  ],
  build(ctx) {
    const v = ctx.values;
    const art = writer(ctx);
    const hourly = v.payUnit === 'hour';
    const nonExempt = /non-exempt/.test(ctx.s('classification'));
    const weeks = num(v.severanceWeeks);
    return [
      title('EMPLOYMENT AGREEMENT'),
      para(ctx, 'intro', 'This Employment Agreement (the "Agreement") is made as of {{effective|Date}} between {{company|Company}}, located at {{companyAddr|address}} (the "Company"), and {{employee|Employee}}, residing at {{employeeAddr|address}} (the "Employee").'),
      ...art('position', 'Position and Duties', 'The Company employs the Employee as {{position|job title}}, reporting to {{manager|the Employee\'s manager}}, beginning on {{startDate|the start date}}. The primary work location is {{location|the Company\'s office}}. The Employee will perform the duties usually associated with the position and other duties the Company reasonably assigns.'),
      ...opt(ctx, 'duties', () => [para(ctx, 'duties-i', 'The main duties of the position are:'), lines(ctx, 'duties', 'duties')]),
      ...art('atwill', 'At-Will Employment', 'Employment under this Agreement is at will. Either party may end it at any time, with or without cause or advance notice, subject to Section 8 and applicable law. Nothing in this Agreement or in any Company policy promises employment for a specific period.'),
      ...lowIn(art('pay', 'Compensation', [
        `The Company will pay the Employee {{pay|pay}} per ${hourly ? 'hour' : 'year'}, less required and authorized deductions, paid {{payFrequency|every two weeks}}.`,
        nonExempt
          ? 'The position is classified as {{classification|full-time, non-exempt}}. The Employee will record all hours worked, will receive overtime pay and breaks as required by law, and will obtain approval before working overtime. All time worked is paid, whether or not it was approved.'
          : 'The position is classified as {{classification|full-time, exempt}} and is not eligible for overtime pay.',
        ...(ctx.has('bonus') ? ['The Employee is also eligible for {{bonus}}.'] : []),
      ]), 'classification', 'payFrequency'),
      ...art('benefits', 'Benefits and Time Off', `The Employee may take part in the benefit plans the Company offers to employees in similar positions, under the terms of each plan.${num(v.pto) > 0 ? ' The Employee will receive {{pto}} days of paid time off per year, earned over the year, in addition to any sick leave required by law.' : ' The Employee will receive paid time off and sick leave under Company policy and applicable law.'}`),
      ...opt(ctx, 'benefits', () => [lines(ctx, 'benefits-list', 'benefits')]),
      ...art('expenses', 'Business Expenses', 'The Company will reimburse reasonable and necessary expenses the Employee incurs in performing the job, on submission of receipts under Company policy and as required by law.'),
      ...art('conf', 'Confidential Information', [
        'During and after employment, the Employee will keep the Company\'s non-public business, technical, financial and customer information confidential and will use it only to perform the job.',
        'This duty does not cover information that is public through no fault of the Employee, or the Employee\'s general skills and knowledge.',
        'Under 18 U.S.C. § 1833(b), an individual will not be held criminally or civilly liable under any federal or state trade secret law for disclosing a trade secret (a) in confidence to a federal, state or local government official, or to an attorney, solely to report or investigate a suspected violation of law, or (b) in a document filed under seal in a lawsuit or other proceeding.',
      ]),
      ...(v.inventions === 'no'
        ? art('ip', 'Company Property', 'All equipment, files, accounts and materials the Company provides remain its property. The Employee will return them, and any copies, on the last day of employment or earlier on request.')
        : art('ip', 'Work Product and Company Property', [
            'The Employee assigns to the Company all rights in inventions, works and other materials the Employee creates within the scope of employment. The Employee will sign documents reasonably needed to record these rights.',
            'Notice of exception: this assignment does not apply to an invention the Employee developed entirely on the Employee\'s own time without using the Company\'s equipment, supplies, facilities or trade secret information, unless the invention relates to the Company\'s business or its actual or demonstrably anticipated research or development, or results from work the Employee performed for the Company.',
            'Company equipment, files and accounts remain the Company\'s property. The Employee will return them on the last day of employment or earlier on request.',
          ])),
      ...art('end', 'Ending Employment', [
        'Each party is asked to give {{noticeDays|14}} days\' written notice where practical. This request does not change the at-will relationship.',
        'On ending, the Company will pay all wages earned through the last day, and any accrued time off that is payable, by the deadline set by state law.',
        ...(weeks > 0 ? ['If the Company ends employment without cause, it will pay severance equal to {{severanceWeeks}} weeks of base pay, provided the Employee signs and does not revoke a release of claims in the form the Company provides. "Cause" means serious misconduct, dishonesty, a material breach of this Agreement, or continued failure to perform after written notice.'] : []),
      ]),
      ...art('rights', 'Protected Rights', 'Nothing in this Agreement prevents the Employee from discussing wages or working conditions, from reporting possible violations of law to a government agency or taking part in its investigation, or from discussing or disclosing information about unlawful acts in the workplace, such as harassment or discrimination or any other conduct that the Employee has reason to believe is unlawful.'),
      clause('law', '10. Governing Law and Venue'),
      { id: 'law-b', type: 'paragraph', runs: [{ text: 'This Agreement is governed by the laws of the State of ' }, governingState(ctx), { text: '. Any lawsuit about it will be brought in the state or federal courts located in ' }, ctx.v('venue', 'County, State'), { text: '.' }] },
      clause('general', '11. General'),
      para(ctx, 'general-b', 'This Agreement is the entire agreement of the parties on its subject and replaces earlier offers and discussions. It may be changed only in a writing signed by both parties, except that the Company may change pay, duties and benefits going forward with notice. If any part is unenforceable, the rest remains in effect. It may be signed electronically and in counterparts.'),
      signature(ctx, null, [
        { title: 'COMPANY', self: true, lines: [['Company', 'company'], ['Name, title', 'companySigner'], ['Date', '']] },
        { title: 'EMPLOYEE', lines: [['Name', 'employee'], ['Date', '']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [...stateIssue(v)];
    const region = regionOf(v);
    const pay = num(v.pay);
    const exempt = trim(v.classification || 'Full-time, exempt').endsWith(', exempt');
    if (exempt && v.payUnit === 'hour') issues.push({ level: 'warning', field: 'payUnit', message: 'Exempt employees are usually paid a salary, not an hourly rate' });
    if (exempt && v.payUnit !== 'hour') issues.push(...exemptIssue(region, pay));
    if (v.payUnit === 'hour' && pay > 0 && pay < 7.25) issues.push({ level: 'error', field: 'pay', message: 'Below the federal minimum wage of $7.25 per hour. Many states and cities set a higher minimum' });
    if (exempt && v.payUnit !== 'hour') issues.push({ level: 'info', field: 'classification', message: 'Salary alone does not make a job exempt. The duties must also meet the executive, administrative or professional test' });
    issues.push(...orderIssue(v, 'effective', 'startDate', 'The start date is before the agreement date'));
    if (region === 'CA') issues.push({ level: 'info', message: 'California voids most non-compete terms. Do not add one to this agreement' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 2. Termination Letter
 * ══════════════════════════════════════════════ */

const TERM_REASON: Record<string, string> = {
  performance: 'This decision is based on your job performance, which has not met the requirements of your position.',
  conduct: 'This decision is based on conduct that violates Company policy.',
  attendance: 'This decision is based on your attendance record.',
  layoff: 'Your position is being eliminated as part of a reduction in the Company\'s workforce. This decision does not reflect your performance.',
  none: '',
};

export const usTermination: TemplateDef = {
  id: 'us-termination-letter',
  name: 'Employee Termination Letter',
  category: 'hr',
  country: 'US',
  locale: 'en',
  layout: 'standard',
  parts: ['Decision and last day', 'Reason and prior warnings', 'Final pay and unused time off', 'Health coverage and benefits', 'Company property', 'Severance offer', 'Acknowledgment of receipt'],
  summary: '영문 해고 통지서. 마지막 근무일과 사유, 최종 급여와 휴가 정산, 건강보험, 반납 물품, 수령 확인 서명까지',
  about: ['성과, 규정 위반, 근태, 감원 가운데 사유를 고르면 문장이 바뀌어요', '주마다 다른 최종 급여 기한을 안내해요', '뉴욕, 조지아처럼 주에서 정한 서류를 함께 줘야 하는 곳을 알려 줘요', '받았다는 확인일 뿐 동의가 아니라는 수령란이 있어요'],
  text: {
    en: { summary: 'Termination letter with last day, reason, final pay, unused time off, COBRA, property return, optional severance and receipt', about: ['Wording changes for performance, conduct, attendance or layoff', 'Shows the final pay deadline for your state', 'Lists the separation notices that states such as New York and Georgia require', 'Signing confirms receipt, not agreement'] },
    ja: { summary: '英文の解雇通知書。最終勤務日と理由、最終給与と休暇の精算、健康保険、返却物、受領確認の署名まで', about: ['成績、規律違反、勤怠、人員削減から理由を選ぶと文面が変わります', '州ごとの最終給与の期限をご案内', 'ニューヨークやジョージアなど州指定の書類が必要な場合をお知らせ', '受領の確認であり同意ではないと明記'] },
  },
  risk: 'high',
  company: { name: 'company', addr: 'companyAddr' },
  fields: [
    F.text('company', 'Company', { required: true, group: 'Company' }),
    F.area('companyAddr', 'Company address', { group: 'Company' }),
    F.text('signer', 'Signed by', { required: true, group: 'Company', placeholder: 'Dana Ortiz, HR Manager' }),
    F.date('date', 'Letter date', { required: true, group: 'Employee' }),
    F.text('employee', 'Employee', { required: true, group: 'Employee' }),
    F.area('employeeAddr', 'Employee address', { group: 'Employee' }),
    F.text('position', 'Job title', { group: 'Employee' }),
    F.date('lastDay', 'Last day of employment', { required: true, group: 'Decision' }),
    F.select('reason', 'Reason', [['performance', 'Performance'], ['conduct', 'Conduct or policy violation'], ['attendance', 'Attendance'], ['layoff', 'Layoff or position eliminated'], ['none', 'Do not state a reason']], { group: 'Decision' }),
    F.area('details', 'Facts and prior warnings', { group: 'Decision', hint: 'Dates and facts only', placeholder: 'We discussed these concerns with you on October 5 and November 9, 2026.' }),
    F.date('finalPayDate', 'Final paycheck date', { group: 'Pay and benefits' }),
    F.text('ptoPayout', 'Unused time off', { group: 'Pay and benefits', placeholder: '4.5 days', hint: 'Leave blank if not paid out' }),
    F.date('coverageEnd', 'Health coverage ends', { group: 'Pay and benefits' }),
    F.text('severance', 'Severance offer', { group: 'Pay and benefits', placeholder: 'four weeks of base pay' }),
    F.area('returnItems', 'Property to return', { group: 'Next steps', placeholder: 'Laptop and charger\nBuilding badge' }),
    F.text('contact', 'Questions to', { group: 'Next steps', placeholder: 'Dana Ortiz, (415) 555-0134' }),
  ],
  build(ctx) {
    const reason = TERM_REASON[String(ctx.values.reason ?? 'performance')] ?? '';
    const items = splitLines(ctx.s('returnItems'));
    return [
      { id: 'head', type: 'paragraph', runs: stack(ctx, 'company', 'companyAddr') },
      para(ctx, 'date', '{{date|Date}}'),
      para(ctx, 'to', '{{employee|Employee}}\n{{employeeAddr|Address}}'),
      para(ctx, 'subject', 'Re: Termination of Employment'),
      para(ctx, 'dear', 'Dear {{employee|Employee}},'),
      para(ctx, 'decision', `This letter confirms that your employment with {{company|the Company}}${ctx.has('position') || !ctx.has('employee') ? ' as {{position|job title}}' : ''} will end on {{lastDay|last day}}.${reason ? ` ${reason}` : ''}`),
      ...opt(ctx, 'details', () => [para(ctx, 'details', '{{details}}')]),
      para(ctx, 'pay', `Your final paycheck will include all wages earned through your last day${ctx.has('ptoPayout') ? ' and payment for {{ptoPayout}} of unused paid time off' : ''}. You will receive it on {{finalPayDate|final paycheck date}}, less required and authorized deductions.`),
      para(ctx, 'health', 'If you are enrolled in the Company\'s health plan, your coverage will continue through {{coverageEnd|coverage end date}}. You will receive a separate notice about any right to continue coverage under COBRA or state law, including the cost and the deadline to enroll.'),
      ...opt(ctx, 'severance', () => [para(ctx, 'severance', 'The Company is also offering you severance of {{severance}}. This offer depends on your signing a separate release agreement, which explains the terms and the time you have to consider it.')]),
      para(ctx, 'property-i', 'Please return all Company property on or before your last day, including:'),
      bullets(ctx, 'property', items.length ? items : ['Computer, phone and other equipment', 'Keys, badges and access cards', 'Company documents and files']),
      para(ctx, 'duties', 'Any confidentiality obligations you agreed to remain in effect after your employment ends. Nothing in this letter limits your right to file for unemployment benefits or to contact a government agency.'),
      para(ctx, 'close', 'If you have questions about this letter, please contact {{contact|name and phone}}. The employee\'s signature below confirms receipt of this letter, not agreement with it.'),
      signature(ctx, null, [
        { title: 'FOR THE COMPANY', self: true, lines: [['Name, title', 'signer'], ['Date', '']] },
        { title: 'RECEIVED BY EMPLOYEE', lines: [['Name', 'employee'], ['Date', '']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const st = regionOf(v);
    if (FINAL_PAY_FIRED[st]) issues.push({ level: 'warning', field: 'finalPayDate', message: FINAL_PAY_FIRED[st] });
    else issues.push({ level: 'info', field: 'finalPayDate', message: 'Check your state\'s final pay deadline. Some states require payment on the last day' });
    if (['CA', 'MA'].includes(st) && trim(v.finalPayDate) && trim(v.lastDay) && trim(v.finalPayDate) > trim(v.lastDay)) issues.push({ level: 'error', field: 'finalPayDate', message: `${usState(st)?.name} requires final pay on the last day. Move the paycheck date to the last day or earlier` });
    if (st === 'TX' && daysBetween(trim(v.lastDay), trim(v.finalPayDate)) > 6) issues.push({ level: 'error', field: 'finalPayDate', message: 'Texas requires final pay within 6 calendar days after a discharge' });
    if (SEPARATION_NOTICE[st]) issues.push({ level: 'warning', message: SEPARATION_NOTICE[st] });
    if (st === 'CA' && !trim(v.ptoPayout)) issues.push({ level: 'warning', field: 'ptoPayout', message: 'California treats unused vacation as wages. Enter any balance that must be paid' });
    if (v.reason === 'layoff') issues.push({ level: 'info', field: 'reason', message: 'Large layoffs may require 60 days\' notice under the federal WARN Act or a state version' });
    if (['performance', 'conduct', 'attendance'].includes(String(v.reason ?? 'performance')) && !trim(v.details)) issues.push({ level: 'info', field: 'details', message: 'Add dates of earlier warnings if there were any' });
    if (trim(v.severance)) issues.push({ level: 'info', field: 'severance', message: 'Employees aged 40 or over must have at least 21 days to consider a release of age claims and 7 days to revoke it (45 days in a group layoff)' });
    issues.push(...orderIssue(v, 'date', 'lastDay', 'The last day is before the letter date'));
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 3. Reference Letter
 * ══════════════════════════════════════════════ */

const SUPPORT: Record<string, string> = {
  strong: 'I recommend {{candidate|the candidate}} without reservation and would gladly work with them again.',
  positive: 'I am pleased to recommend {{candidate|the candidate}} and am confident in the contribution they will make.',
  neutral: '',
};

export const usReference: TemplateDef = {
  id: 'us-reference-letter',
  name: 'Employee Reference Letter',
  category: 'hr',
  country: 'US',
  locale: 'en',
  layout: 'standard',
  parts: ['Letterhead and recipient', 'Relationship and employment dates', 'Responsibilities', 'Achievements and strengths', 'Recommendation and contact'],
  summary: '영문 추천서. 함께 일한 관계와 기간, 맡은 업무, 구체적인 성과와 강점, 추천 문장과 연락처까지',
  about: ['강한 추천, 일반 추천, 재직 사실만 확인 가운데 고를 수 있어요', '성과를 한 줄씩 적으면 목록으로 정리돼요', '나이, 건강, 가족처럼 추천서에 쓰면 안 되는 내용을 알려 줘요', '받는 사람이 없으면 To Whom It May Concern으로 시작해요'],
  text: {
    en: { summary: 'Employee reference letter with working relationship, dates, responsibilities, achievements, strengths and recommendation', about: ['Strong recommendation, standard recommendation or facts only', 'Turns each achievement into a bullet point', 'Flags topics such as age, health or family that do not belong in a reference', 'Opens with To Whom It May Concern when no recipient is given'] },
    ja: { summary: '英文の推薦状。一緒に働いた関係と期間、担当業務、具体的な成果と強み、推薦の言葉と連絡先まで', about: ['強い推薦、通常の推薦、在籍事実のみから選択', '成果を1行ずつ書くと箇条書きに整理', '年齢、健康、家族など推薦状に書くべきでない内容をお知らせ', '宛先がなければTo Whom It May Concernで始めます'] },
  },
  risk: 'low',
  company: { name: 'company', addr: 'companyAddr' },
  fields: [
    F.text('candidate', 'Person you recommend', { required: true, group: 'Candidate' }),
    F.text('position', 'Job title', { required: true, group: 'Candidate' }),
    F.date('from', 'Worked from', { group: 'Candidate' }),
    F.date('to', 'Worked until', { group: 'Candidate', hint: 'Leave blank if still employed' }),
    F.text('relationship', 'How you worked together', { required: true, group: 'Candidate', placeholder: 'I was the direct manager' }),
    F.select('support', 'Level of support', [['strong', 'Strong recommendation'], ['positive', 'Standard recommendation'], ['neutral', 'Facts only']], { group: 'Letter' }),
    F.text('duties', 'Main responsibilities', { required: true, group: 'Letter', placeholder: 'the monthly close, vendor payments and audit preparation' }),
    F.area('achievements', 'Achievements', { group: 'Letter', hint: 'One per line, with numbers where you can', showIf: (v) => v.support !== 'neutral' }),
    F.text('strengths', 'Strengths', { group: 'Letter', placeholder: 'careful work, calm under deadlines and clear writing', showIf: (v) => v.support !== 'neutral' }),
    F.date('date', 'Letter date', { required: true, group: 'Letter' }),
    F.text('recipient', 'Recipient', { group: 'Letter', placeholder: 'Hiring Manager, Lakeside Health' }),
    F.text('writer', 'Your name', { required: true, group: 'You' }),
    F.text('writerTitle', 'Your title', { group: 'You' }),
    F.text('company', 'Company', { required: true, group: 'You' }),
    F.area('companyAddr', 'Company address', { group: 'You' }),
    F.text('contact', 'Phone or email', { group: 'You' }),
  ],
  build(ctx) {
    const level = String(ctx.values.support ?? 'strong');
    const facts = level === 'neutral';
    const list = splitLines(ctx.s('achievements'));
    const current = ctx.has('from') && !ctx.has('to');
    return [
      { id: 'head', type: 'paragraph', runs: stack(ctx, 'company', 'companyAddr') },
      para(ctx, 'date', '{{date|Date}}'),
      ...opt(ctx, 'recipient', () => [para(ctx, 'to', '{{recipient}}')]),
      para(ctx, 'subject', `Re: ${facts ? 'Employment Reference' : 'Recommendation'} for {{candidate|Candidate}}`),
      para(ctx, 'dear', ctx.has('recipient') ? 'Dear {{recipient}},' : 'To Whom It May Concern:'),
      para(ctx, 'dates', current ? '{{candidate|The candidate}} has worked at {{company|the Company}} as {{position|job title}} since {{from}}. {{relationship|How we worked together}}.' : '{{candidate|The candidate}} worked at {{company|the Company}} as {{position|job title}} from {{from|start date}} to {{to|end date}}. {{relationship|How we worked together}}.'),
      para(ctx, 'duties', `In this role, {{candidate|the candidate}} ${current ? 'is' : 'was'} responsible for {{duties|main responsibilities}}.`),
      ...(facts
        ? [para(ctx, 'facts', 'This letter confirms the facts of employment stated above. It is Company practice not to comment further.')]
        : [
            para(ctx, 'ach-i', 'Several results stand out from our time working together:'),
            ...(list.length ? [bullets(ctx, 'ach', list)] : [{ id: 'ach', type: 'list', items: [[ctx.v('achievements', 'Achievement with a number or result')], [ctx.v('achievements', 'Second achievement')]] } as Block]),
            para(ctx, 'strengths', 'What I value most is {{strengths|two or three strengths}}. These qualities made a real difference to our team and will serve any employer well.'),
            para(ctx, 'support', SUPPORT[level] ?? SUPPORT.strong),
          ]),
      para(ctx, 'contact', 'Please contact me at {{contact|phone or email}} if you would like more information.'),
      para(ctx, 'sincerely', 'Sincerely,'),
      { ...signature(ctx, null, [{ title: '', self: true, lines: [['', 'writer'], ['', 'writerTitle'], ['', 'company']] }]), gaps: [0, 1] } as Block,
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const all = ['achievements', 'strengths', 'duties', 'relationship'].map((k) => trim(v[k])).join(' ');
    if (/\b(pregnan|disab|illness|sick leave|medical|religio|church|married|divorc|children|years old|race|ethnic)/i.test(all)) issues.push({ level: 'warning', message: 'Leave out age, health, family, religion, race and other protected characteristics' });
    if (v.support !== 'neutral' && trim(v.achievements) && !/\d/.test(trim(v.achievements))) issues.push({ level: 'info', field: 'achievements', message: 'One number, such as time saved or accounts handled, makes a reference more convincing' });
    issues.push({ level: 'info', message: 'Check whether your company lets managers give references, or only confirms dates and title' });
    issues.push(...orderIssue(v, 'from', 'to', 'The end date is before the start date'));
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 4. Employment Application
 * ══════════════════════════════════════════════ */

const TYPES: Array<[string, string]> = [['', 'Choose one'], ['full', 'Full-time'], ['part', 'Part-time'], ['temp', 'Temporary'], ['seasonal', 'Seasonal']];

export const usApplication: TemplateDef = {
  id: 'us-employment-application',
  name: 'Employment Application',
  category: 'hr',
  country: 'US',
  locale: 'en',
  layout: 'form',
  parts: ['Applicant information', 'Position and availability', 'Education', 'Employment history', 'References', 'Certification and signature'],
  summary: '미국 입사지원서 양식. 지원자 정보, 근무 가능 시간, 학력, 경력, 추천인, 서약과 서명까지 두 쪽 구성',
  about: ['회사 이름과 직무만 넣고 인쇄해 바로 나눠 줄 수 있어요', '나이, 결혼, 전과, 이전 급여처럼 문제가 되는 질문을 뺐어요', '매사추세츠를 고르면 법에서 정한 거짓말 탐지기 고지가 들어가요', '평등 고용 기회와 at-will 문구를 갖췄어요'],
  text: {
    en: { summary: 'Printable job application form with availability, education, work history, references, certification and signature', about: ['Add your company and the position, then print and hand out', 'Leaves out age, marital status, criminal history and past pay questions', 'Adds the lie detector notice Massachusetts requires', 'Includes equal opportunity and at-will statements'] },
    ja: { summary: 'アメリカの応募用紙。応募者情報、勤務可能時間、学歴、職歴、推薦者、誓約と署名までの2ページ構成', about: ['会社名と職種を入れて印刷すればすぐ配れます', '年齢、婚姻、犯罪歴、前職の給与など問題になる質問を除外', 'マサチューセッツ州では法定の嘘発見器に関する通知を自動で追加', '雇用機会均等とat-willの文言つき'] },
  },
  risk: 'high',
  company: { name: 'company', addr: 'companyAddr' },
  fields: [
    F.text('company', 'Company', { required: true, group: 'Company' }),
    F.text('companyAddr', 'Company address', { group: 'Company' }),
    F.text('position', 'Position', { group: 'Position' }),
    F.date('available', 'Date available', { group: 'Position' }),
    choice('type', 'Work wanted', TYPES, { group: 'Position' }),
    F.text('schedule', 'Days and hours available', { group: 'Position' }),
    F.text('name', 'Applicant name', { group: 'Applicant' }),
    F.text('phone', 'Phone', { group: 'Applicant', placeholder: '(415) 555-0134' }),
    F.email('email', 'Email', { group: 'Applicant' }),
    F.text('addr', 'Address', { group: 'Applicant' }),
    choice('authorized', 'Authorized to work in the U.S.', YES_NO, { group: 'Applicant' }),
    choice('adult', 'At least 18 years old', YES_NO, { group: 'Applicant' }),
    F.items('education', 'Education', [col('school', 'School and location', 'text', { width: 44, required: true }), col('study', 'Course or major', 'text', { width: 32 }), col('degree', 'Degree or diploma', 'text', { width: 24 })], { group: 'Background', emptyRows: 3 }),
    F.area('skills', 'Skills, licenses and certifications', { group: 'Background' }),
    F.items('jobs', 'Employment history', [col('employer', 'Employer and phone', 'text', { width: 30, required: true }), col('title', 'Job title and duties', 'text', { width: 32 }), col('dates', 'From, to', 'text', { width: 18, align: 'center' }), col('reason', 'Reason for leaving', 'text', { width: 20 })], { group: 'Background', emptyRows: 4, hint: 'Most recent job first' }),
    F.items('refs', 'References', [col('name', 'Name', 'text', { width: 28, required: true }), col('relation', 'Relationship', 'text', { width: 32 }), col('contact', 'Phone or email', 'text', { width: 40 })], { group: 'Background', emptyRows: 3 }),
  ],
  build(ctx) {
    const ma = ctx.region === 'MA';
    return [
      title('EMPLOYMENT APPLICATION'),
      form('employer', [formGroup('', [[['Company', val(ctx, 'company')]], [['Company address', val(ctx, 'companyAddr')]]])]),
      form('applicant', [
        formGroup('', [
          barRow('Applicant'),
          [['Full name', val(ctx, 'name')], ['Phone', val(ctx, 'phone')]],
          [['Email', val(ctx, 'email')]],
          [['Address', val(ctx, 'addr')]],
          [['Authorized to\nwork in the U.S.', checks(ctx, 'authorized', YES_NO)], ['At least 18\nyears old', checks(ctx, 'adult', YES_NO)]],
          barRow('Position'),
          [['Position', val(ctx, 'position')], ['Date available', val(ctx, 'available')]],
          [['Work wanted', checks(ctx, 'type', TYPES)]],
          [['Days and hours', val(ctx, 'schedule')]],
        ]),
      ]),
      clause('edu-h', 'Education'),
      itemsTable(ctx, 'education', 'education'),
      form('skills', [formGroup('', [[bodyCell(ctx, 'Skills, licenses,\ncertifications', 'skills', 22, '')]])]),
      pageBreak('p2'),
      clause('jobs-h', 'Employment history (most recent first)'),
      itemsTable(ctx, 'jobs', 'jobs'),
      clause('refs-h', 'References'),
      itemsTable(ctx, 'refs', 'refs'),
      clause('cert-h', 'Applicant statement'),
      bullets(ctx, 'cert', [
        'The information in this application is true and complete to the best of my knowledge. False or missing information may lead to rejection of this application or to termination.',
        'The Company may contact the employers, schools and references listed here. A background check, if any, will be done only with the separate notice and consent the law requires.',
        ctx.region === 'MT' ? 'This application is not an employment contract.' : 'This application is not an employment contract. If hired, employment is at will unless a signed agreement or the law says otherwise.',
        'If hired, I will provide documents that show my identity and right to work in the United States, as required for Form I-9.',
      ]),
      ...(ma ? [para(ctx, 'polygraph', MA_POLYGRAPH)] : []),
      note(ctx, 'eeo', '{{company|The Company}} is an equal opportunity employer. All qualified applicants are considered without regard to race, color, religion, sex, sexual orientation, gender identity, national origin, age, disability, veteran status or any other status protected by law. Applicants who need an accommodation to apply may contact the Company.'),
      signature(ctx, null, [{ title: 'APPLICANT', lines: [['Name', 'name'], ['Date', '']] }]),
    ];
  },
  validate(v) {
    const st = regionOf(v);
    const issues: Issue[] = [];
    if (BAN_BOX.includes(st)) issues.push({ level: 'info', message: `${usState(st)?.name} does not let private employers ask about criminal history on the first application, so this form does not ask` });
    if (st === 'NY') issues.push({ level: 'info', message: 'New York City and some counties do not allow criminal history questions on the first application, so this form does not ask' });
    if (st === 'MA') issues.push({ level: 'info', message: 'The lie detector notice required by Massachusetts law (G.L. c. 149, s. 19B) is on the form' });
    issues.push({ level: 'info', message: 'Do not add questions about age, health, family plans, religion or past pay' });
    if (v.adult === 'no') issues.push({ level: 'info', field: 'adult', message: 'Workers under 18 may need a work permit and have limited hours and duties' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 5. Time Off Request Form
 * ══════════════════════════════════════════════ */

const LEAVE_TYPES: Array<[string, string]> = [['', 'Choose one'], ['pto', 'Vacation or PTO'], ['sick', 'Sick'], ['family', 'Family or medical'], ['bereavement', 'Bereavement'], ['jury', 'Jury duty'], ['military', 'Military'], ['unpaid', 'Unpaid'], ['other', 'Other']];
const DECISION: Array<[string, string]> = [['', 'Choose one'], ['approved', 'Approved'], ['changed', 'Approved with changes'], ['denied', 'Not approved']];

/** 시작일부터 종료일까지 주말을 뺀 날수 */
export function weekdaysBetween(from: string, to: string): number {
  const span = daysBetween(from, to);
  if (!Number.isFinite(span) || span < 0 || span > 400) return 0;
  const start = new Date(`${from}T00:00:00Z`).getUTCDay();
  let n = 0;
  for (let i = 0; i <= span; i++) if ((start + i) % 7 !== 0 && (start + i) % 7 !== 6) n++;
  return n;
}

export const usTimeOff: TemplateDef = {
  id: 'us-time-off-request',
  name: 'Time Off Request Form',
  category: 'hr',
  country: 'US',
  locale: 'en',
  layout: 'form',
  parts: ['Employee information', 'Type of leave and dates', 'Balance after the request', 'Coverage plan', 'Manager decision and signatures'],
  summary: '영문 휴가 신청서. 휴가 종류와 기간, 신청 시간과 남은 휴가 계산, 업무 대행, 관리자 승인란까지',
  about: ['시작일과 종료일로 주말을 뺀 근무일을 세요', '하루 근무시간으로 신청 시간과 남은 휴가를 계산해요', '가족, 병가는 병명을 적지 않도록 안내해요', '승인, 조건부 승인, 반려를 표시하는 관리자란이 있어요'],
  text: {
    en: { summary: 'Employee time off request with leave type, dates, hours, remaining balance, coverage plan and manager approval', about: ['Counts workdays between the dates, without weekends', 'Calculates the hours requested and the balance left', 'Reminds employees not to write medical details', 'Manager section for approved, changed or not approved'] },
    ja: { summary: '英文の休暇申請書。休暇の種類と期間、申請時間と残日数の計算、業務の引継ぎ、上司の承認欄まで', about: ['開始日と終了日から週末を除いた日数を計算', '1日の勤務時間から申請時間と残りを計算', '病気の詳細は書かないようご案内', '承認、変更つき承認、不承認の欄つき'] },
  },
  risk: 'low',
  company: { name: 'company' },
  fields: [
    F.text('company', 'Company', { group: 'Employee' }),
    F.text('employee', 'Employee name', { required: true, group: 'Employee' }),
    F.text('dept', 'Department', { group: 'Employee' }),
    F.text('manager', 'Manager', { group: 'Employee' }),
    F.date('date', 'Request date', { required: true, group: 'Employee' }),
    choice('type', 'Type of leave', LEAVE_TYPES, { group: 'Request' }),
    F.date('from', 'First day off', { required: true, group: 'Request' }),
    F.date('to', 'Last day off', { required: true, group: 'Request' }),
    F.date('back', 'Return to work', { group: 'Request' }),
    F.num('hoursPerDay', 'Work hours per day', { group: 'Request', default: '8' }),
    F.num('holidays', 'Company holidays in the period', { group: 'Request', hint: 'Days not charged to your balance' }),
    F.num('balance', 'Balance before request (hours)', { group: 'Request' }),
    F.area('coverage', 'Coverage while away', { group: 'Request' }),
    F.area('comments', 'Comments', { group: 'Request', hint: 'Do not include medical details' }),
    choice('decision', 'Decision', DECISION, { group: 'Manager' }),
    F.area('managerNote', 'Manager comments', { group: 'Manager' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const days = Math.max(0, weekdaysBetween(trim(v.from), trim(v.to)) - num(v.holidays));
    const hours = Math.round(days * (num(v.hoursPerDay) || 8) * 100) / 100;
    const show = (s: string) => [{ text: s }];
    const paid = v.type !== 'unpaid';
    return [
      title('TIME OFF REQUEST'),
      form('meta', [
        formGroup('', [
          [['Employee', val(ctx, 'employee', 'Name')], ['Request date', val(ctx, 'date')]],
          [['Company', val(ctx, 'company')], ['Department', val(ctx, 'dept')]],
          [['Manager', val(ctx, 'manager')], ['Hours per day', val(ctx, 'hoursPerDay')]],
          barRow('Request'),
          [['Type of leave', checks(ctx, 'type', LEAVE_TYPES)]],
          [['First day off', val(ctx, 'from')], ['Last day off', val(ctx, 'to')]],
          [['Return to work', val(ctx, 'back')], ['Holidays', val(ctx, 'holidays', 'Days not charged')]],
        ]),
      ]),
      table(
        'hours',
        ['Workdays off', 'Hours requested', 'Balance before', 'Balance after'],
        [[days ? show(String(days)) : show(''), days ? show(`${hours} hours`) : show(''), ctx.has('balance') ? [{ text: `${ctx.s('balance')} hours`, field: 'balance' }] : show(''), days && ctx.has('balance') ? show(`${Math.round((num(v.balance) - (paid ? hours : 0)) * 100) / 100} hours`) : show('')]],
        { widths: [25, 25, 25, 25], align: ['center', 'center', 'center', 'center'] }
      ),
      form('plan', [
        formGroup('', [
          [bodyCell(ctx, 'Coverage\nwhile away', 'coverage', 22)],
          [bodyCell(ctx, 'Comments', 'comments', 18, '')],
          barRow('Manager'),
          [['Decision', checks(ctx, 'decision', DECISION)]],
          [bodyCell(ctx, 'Manager\ncomments', 'managerNote', 18, '')],
        ]),
      ]),
      note(ctx, 'policy', 'Submit this form as early as you can. Leave protected by federal or state law is handled under that law, even if this form is late or incomplete.'),
      signature(ctx, null, [
        { title: 'EMPLOYEE', lines: [['Name', 'employee'], ['Date', '']] },
        { title: 'MANAGER', lines: [['Name', 'manager'], ['Date', '']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [...orderIssue(v, 'from', 'to', 'The last day off is before the first day'), ...orderIssue(v, 'to', 'back', 'The return date is before the last day off')];
    const days = Math.max(0, weekdaysBetween(trim(v.from), trim(v.to)) - num(v.holidays));
    const hours = days * (num(v.hoursPerDay) || 8);
    if (trim(v.balance) && v.type !== 'unpaid' && hours > num(v.balance)) issues.push({ level: 'warning', field: 'balance', message: `The request is ${hours} hours, which is more than the balance of ${num(v.balance)} hours` });
    if (num(v.hoursPerDay) > 24) issues.push({ level: 'error', field: 'hoursPerDay', message: 'Work hours per day cannot be more than 24' });
    if (['sick', 'family'].includes(String(v.type))) issues.push({ level: 'info', field: 'comments', message: 'Do not ask for or write a diagnosis here. Longer medical or family leave may be protected by the FMLA or state law' });
    if (v.type === 'jury' || v.type === 'military') issues.push({ level: 'info', field: 'type', message: 'Jury duty and military leave are protected by law and cannot be refused' });
    return issues;
  },
};

export const US5 = [usEmployment, usTermination, usReference, usApplication, usTimeOff];

/* ── 예시 값(가상 인물과 회사) ───────────────────── */

export const US5_SAMPLES: Record<string, Values> = {
  'us-employment-agreement': {
    [REGION_KEY]: 'CA',
    effective: '2026-12-22', company: 'Northwind Labs, Inc.', companyAddr: '500 Pine Street, San Francisco, CA 94108', companySigner: 'Priya Shah, Chief Financial Officer', employee: 'Jordan Lee', employeeAddr: '218 Oak Street, Oakland, CA 94607',
    position: 'Senior Accountant', manager: 'Priya Shah', startDate: '2027-01-11', location: '500 Pine Street, San Francisco, three days a week on site',
    duties: 'Lead the monthly close and prepare financial statements\nManage vendor payments and bank reconciliations\nPrepare schedules for the annual audit',
    classification: 'Full-time, exempt', pay: '98000', payUnit: 'year', payFrequency: 'twice a month', bonus: 'an annual bonus of up to 10% of base salary, based on written goals set each January',
    benefits: 'Medical, dental and vision coverage from the first day of the month after the start date\n401(k) plan with a 4% Company match', pto: '18', noticeDays: '14', severanceWeeks: '4', inventions: 'yes', venue: 'San Francisco County',
  },
  'us-termination-letter': {
    company: 'Northwind Labs, Inc.', companyAddr: '500 Pine Street\nSan Francisco, CA 94108', signer: 'Dana Ortiz, HR Manager', date: '2026-12-22', employee: 'Chris Morgan', employeeAddr: '77 Grove Avenue\nOakland, CA 94611', position: 'Warehouse Associate',
    lastDay: '2026-12-31', reason: 'attendance', details: 'We gave you a verbal warning on November 9, 2026 and a written warning on December 1, 2026. You arrived late without notice on three more days after the written warning.',
    finalPayDate: '2026-12-31', ptoPayout: '4.5 days', coverageEnd: '2026-12-31', returnItems: 'Handheld scanner and charger\nBuilding badge and locker key', contact: 'Dana Ortiz at (415) 555-0134',
  },
  'us-reference-letter': {
    candidate: 'Jordan Lee', position: 'Staff Accountant', from: '2022-03-01', to: '2026-11-30', relationship: 'I was the direct manager for all of that time', support: 'strong', duties: 'the monthly close, vendor payments and audit preparation',
    achievements: 'Shortened the monthly close from 8 days to 5\nRecovered $42,000 in duplicate vendor payments\nTrained four new team members', strengths: 'careful work, calm under deadlines and clear writing',
    date: '2026-12-22', recipient: 'Hiring Manager', writer: 'Priya Shah', writerTitle: 'Controller', company: 'Lakeside Supply Co.', companyAddr: '1200 Harbor Drive\nSeattle, WA 98101', contact: 'priya.shah@lakeside.example or (206) 555-0148',
  },
  'us-employment-application': {
    company: 'Harbor Coffee Roasters LLC', companyAddr: '88 Wharf Street, Portland, ME 04101', position: 'Shift Lead', available: '2027-01-11', type: 'full', schedule: 'Monday to Saturday, 6 AM to 4 PM',
    name: 'Casey Rivera', phone: '(207) 555-0162', email: 'casey.rivera@example.com', addr: '14 Birch Lane, Portland, ME 04103', authorized: 'yes', adult: 'yes',
    education: [{ school: 'Southfield Community College, Portland', study: 'Hospitality management', degree: 'Associate degree' }, { school: 'Birchwood High School, Portland', study: 'General studies', degree: 'Diploma' }],
    skills: 'Food protection manager certification, valid to 2029\nPoint-of-sale and inventory software',
    jobs: [
      { employer: 'Pier Street Cafe\n(207) 555-0117', title: 'Shift supervisor: opened the store, trained six staff', dates: '05/2023 to now', reason: 'Seeking full-time work' },
      { employer: 'Oak Hill Bakery\n(207) 555-0190', title: 'Counter associate: sales and daily cash count', dates: '06/2021 to 04/2023', reason: 'Moved to a lead role' },
    ],
    refs: [{ name: 'Morgan Hale', relation: 'Manager, Pier Street Cafe', contact: '(207) 555-0117' }, { name: 'Taylor Brooks', relation: 'Instructor', contact: 'taylor.brooks@example.com' }],
  },
  'us-time-off-request': {
    company: 'Northwind Labs, Inc.', employee: 'Jordan Lee', dept: 'Finance', manager: 'Priya Shah', date: '2026-12-22', type: 'pto', from: '2027-02-11', to: '2027-02-19', back: '2027-02-22', hoursPerDay: '8', holidays: '1', balance: '96',
    coverage: 'Sam Lee will approve vendor payments\nOpen month-end items will be finished by February 10', comments: 'I can be reached by phone in an emergency.', decision: 'approved', managerNote: 'Please hand over the open vendor questions before you leave.',
  },
};
