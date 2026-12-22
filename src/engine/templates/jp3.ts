/**
 * 일본 양식 3차(3종). 2026-12 검색 수요 조사에서 수요는 큰데 빠져 있던 양식(docs/TEMPLATES.md).
 * 문서와 기본 설명은 일본어(text.ko에 한국어, text.en에 영어 설명).
 */
import type { Block, Inline, Issue, ItemRow, TemplateDef, Values } from '../types';
import { parseNumber } from '../format';
import { localePack } from '../locale';
import { F, col, itemsTable, kvRows, lines, note, para, section, signature, splitLines, stats, table, textOf, title } from './kit';

const L = localePack('ja');
const yen = (n: number) => L.formatMoney(n);
type Ctx = Parameters<TemplateDef['build']>[0];
const trim = (s: unknown) => String(s ?? '').trim();
const num = (s: unknown) => {
  const n = parseNumber(String(s ?? ''));
  return Number.isFinite(n) ? n : 0;
};
const val = (ctx: Ctx, id: string, label?: string): Inline[] => [ctx.v(id, label)];
const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => trim(x)));
const opt = (ctx: Ctx, field: string, blocks: () => Block[]): Block[] => (ctx.has(field) ? blocks() : []);

/* ══════════════════════════════════════════════
 * 1. 委任状
 * ══════════════════════════════════════════════ */

export const jpPowerOfAttorney: TemplateDef = {
  id: 'jp-power-of-attorney',
  name: '委任状',
  category: 'trade',
  country: 'JP',
  locale: 'ja',
  summary: '代理人の住所と氏名、委任事項、委任者の署名押印を「記」「以上」の形式でまとめた委任状',
  about: ['委任事項を1行ずつ書くと番号つきで並べます', '個人と法人(代表者名つき)を切り替え', '白紙委任にならないよう、範囲を具体的に書くよう案内', '提出先によっては印鑑証明書が必要です'],
  text: {
    ko: { name: '委任状 (위임장)', summary: '대리인의 주소와 이름, 위임 사항, 위임자 서명 날인을 「記」「以上」 형식으로 정리한 일본식 위임장', about: ['위임 사항을 줄마다 쓰면 번호를 붙여요', '개인과 법인(대표자 이름 포함)을 골라요', '백지 위임이 되지 않게 범위를 구체적으로 쓰도록 안내', '제출처에 따라 인감증명서가 필요합니다'] },
    en: { name: 'Power of Attorney (Japan)', summary: 'Japanese letter of authorization with agent, delegated matters and principal seal in the standard ki/ijo format', about: ['One delegated matter per line, numbered', 'Individual or company principal', 'Reminds you to keep the scope specific', 'Some offices also ask for a seal certificate'] },
  },
  risk: 'high',
  layout: 'standard',
  company: { name: 'principal', ceo: 'principalRep', addr: 'principalAddr' },
  fields: [
    F.date('date', '作成日', { required: true, group: '基本情報' }),
    F.text('submitTo', '提出先', { group: '基本情報', placeholder: '渋谷税務署長 殿' }),
    F.text('agentAddr', '代理人 住所', { required: true, group: '代理人' }),
    F.text('agentName', '代理人 氏名', { required: true, group: '代理人' }),
    F.text('agentRelation', '委任者との関係', { group: '代理人', placeholder: '当社 総務部 社員' }),
    F.area('matters', '委任事項', { required: true, group: '委任事項', hint: '1行に1件。何を、どこで、いつまでを具体的に', placeholder: '令和8年分 法人税確定申告書の提出に関する一切の件\n上記に関する書類の受領' }),
    F.select('kind', '委任者', [['company', '法人'], ['person', '個人']], { group: '委任者' }),
    F.text('principalAddr', '委任者 住所(所在地)', { required: true, group: '委任者' }),
    F.text('principal', '委任者 氏名(会社名)', { required: true, group: '委任者' }),
    F.text('principalRep', '代表者', { group: '委任者', showIf: (v) => (v.kind ?? 'company') === 'company', placeholder: '代表取締役 山田太郎' }),
  ],
  build(ctx) {
    const matters = splitLines(ctx.s('matters'));
    const company = (ctx.values.kind ?? 'company') === 'company';
    return [
      title('委 任 状'),
      ...opt(ctx, 'submitTo', () => [para(ctx, 'to', '{{submitTo}}')]),
      para(ctx, 'date', '{{date|作成日}}', 'right'),
      section('agent-h', '代理人'),
      kvRows('agent', [['住所', val(ctx, 'agentAddr')], ['氏名', val(ctx, 'agentName')], ...(ctx.has('agentRelation') ? [['関係', val(ctx, 'agentRelation')] as [string, Inline[]]] : [])], 1),
      para(ctx, 'body', '私は、上記の者を代理人と定め、下記の事項を委任します。'),
      para(ctx, 'ki', '記', 'center'),
      matters.length ? { id: 'matters', type: 'list', ordered: true, items: matters.map((t) => [{ text: t, field: 'matters' }]) } : textOf(ctx, 'matters', 'matters'),
      para(ctx, 'ijo', '以上', 'right'),
      signature(ctx, null, [
        {
          title: '委任者',
          self: company,
          lines: company ? [['所在地', 'principalAddr'], ['会社名', 'principal'], ['代表者', 'principalRep']] : [['住所', 'principalAddr'], ['氏名', 'principal']],
        },
      ]),
      note(ctx, 'n', '※ 提出先によっては、委任者の印鑑証明書や代理人の本人確認書類が必要です。委任事項はできるだけ具体的に書き、白紙委任にならないようにしてください。'),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    if (/一切|すべて|全て/.test(trim(v.matters)) && splitLines(trim(v.matters)).length === 1) issues.push({ level: 'info', field: 'matters', message: '「一切」だけでは範囲があいまいです。対象の手続きや書類名を書き添えてください' });
    if (trim(v.agentName) && trim(v.agentName) === trim(v.principal)) issues.push({ level: 'warning', field: 'agentName', message: '代理人と委任者が同じです' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 2. 給与明細書
 * ══════════════════════════════════════════════ */

export function jpPay(v: Values) {
  const pay = rowsOf(v, 'pay').reduce((a, r) => a + num(r.amount), 0);
  const ded = rowsOf(v, 'deduct').reduce((a, r) => a + num(r.amount), 0);
  return { pay, ded, net: pay - ded };
}

export const jpPayslip: TemplateDef = {
  id: 'jp-payslip',
  name: '給与明細書',
  category: 'hr',
  country: 'JP',
  locale: 'ja',
  summary: '勤怠、支給、控除の3区分で、総支給額、控除合計、差引支給額を自動計算する給与明細書',
  about: ['勤怠(出勤日数、残業時間など)、支給、控除の3区分', '総支給額、控除合計、差引支給額を自動計算', '社会保険料と税は1行ずつ入力(料率は会社と地域で異なるため)', '交通費など非課税の支給は項目名に書き添えます'],
  text: {
    ko: { name: '給与明細書 (급여명세서)', summary: '근태, 지급, 공제 3구분으로 총지급액, 공제 합계, 실지급액을 자동 계산하는 일본식 급여명세서', about: ['근태, 지급, 공제 3구분', '총지급액, 공제 합계, 실지급액 자동 계산', '사회보험료와 세금은 한 줄씩 입력(요율이 회사와 지역마다 달라서)', '교통비 같은 비과세 지급은 항목명에 적어요'] },
    en: { name: 'Payslip (Japan)', summary: 'Japanese payslip with attendance, earnings and deductions, calculating gross, total deductions and net pay', about: ['Attendance, earnings and deductions', 'Gross, deductions and net calculated', 'Enter insurance and taxes line by line, since rates vary', 'Mark non-taxable items such as commuting'] },
  },
  risk: 'low',
  layout: 'trade',
  company: { name: 'company' },
  fields: [
    F.text('month', '対象年月', { required: true, group: '基本情報', placeholder: '2026年12月分' }),
    F.date('payDate', '支給日', { required: true, group: '基本情報' }),
    F.text('company', '会社名', { required: true, group: '基本情報' }),
    F.text('name', '氏名', { required: true, group: '従業員' }),
    F.text('empNo', '社員番号', { group: '従業員' }),
    F.text('dept', '所属', { group: '従業員' }),
    F.num('days', '出勤日数', { group: '勤怠' }),
    F.num('hours', '労働時間', { group: '勤怠' }),
    F.num('overtime', '残業時間', { group: '勤怠' }),
    F.num('absent', '欠勤日数', { group: '勤怠' }),
    F.num('leaveLeft', '有給残日数', { group: '勤怠' }),
    F.items('pay', '支給', [col('name', '項目', 'text', { width: 60, required: true }), col('amount', '金額', 'money', { width: 40, required: true })], { required: true, group: '支給', emptyRows: 5 }),
    F.items('deduct', '控除', [col('name', '項目', 'text', { width: 60, required: true }), col('amount', '金額', 'money', { width: 40, required: true })], { group: '控除', emptyRows: 6 }),
    F.area('memo', '備考', { group: 'その他' }),
  ],
  build(ctx) {
    const t = jpPay(ctx.values);
    const att = (['days', 'hours', 'overtime', 'absent', 'leaveLeft'] as const).filter((f) => ctx.has(f));
    const attLabel: Record<string, [string, string]> = { days: ['出勤日数', '日'], hours: ['労働時間', '時間'], overtime: ['残業時間', '時間'], absent: ['欠勤日数', '日'], leaveLeft: ['有給残日数', '日'] };
    return [
      title('給 与 明 細 書'),
      kvRows('meta', [['対象', val(ctx, 'month')], ['支給日', val(ctx, 'payDate')], ['会社名', val(ctx, 'company')], ['氏名', [{ ...ctx.v('name'), bold: true }, { text: ' 様' }]], ['社員番号', val(ctx, 'empNo')], ['所属', val(ctx, 'dept')]]),
      stats('totals', [
        { label: '総支給額', value: t.pay > 0 ? yen(t.pay) : '-' },
        { label: '控除合計', value: t.pay > 0 ? yen(t.ded) : '-' },
        { label: '差引支給額', value: t.pay > 0 ? yen(t.net) : '-', accent: true },
      ]),
      ...(att.length ? [section('att-h', '勤怠'), table('att', att.map((f) => attLabel[f][0]), [att.map((f) => [{ text: `${ctx.s(f)}${attLabel[f][1]}`, field: f }])])] : []),
      section('pay-h', '支給'),
      itemsTable(ctx, 'pay', 'pay', { foot: [{ label: '総支給額', value: [{ text: yen(t.pay), bold: true }] }] }),
      section('ded-h', '控除'),
      itemsTable(ctx, 'deduct', 'deduct', { foot: [{ label: '控除合計', value: [{ text: yen(t.ded), bold: true }] }] }),
      ...opt(ctx, 'memo', () => [section('memo-h', '備考'), textOf(ctx, 'memo', 'memo')]),
      note(ctx, 'n', '※ 健康保険料、厚生年金保険料、雇用保険料は標準報酬月額と料率により、所得税は源泉徴収税額表により計算します。'),
    ];
  },
  validate(v) {
    const t = jpPay(v);
    return t.net < 0 ? [{ level: 'warning', field: 'deduct', message: '控除合計が総支給額を上回っています' }] : [];
  },
};

/* ══════════════════════════════════════════════
 * 3. 送付状
 * ══════════════════════════════════════════════ */

const GREETINGS: Array<[string, string]> = [
  ['formal', '拝啓 時下ますますご清栄のこととお慶び申し上げます。平素は格別のお引き立てを賜り、厚く御礼申し上げます。'],
  ['plain', 'いつも大変お世話になっております。'],
];

export const jpCoverLetter: TemplateDef = {
  id: 'jp-cover-letter',
  name: '送付状',
  category: 'trade',
  country: 'JP',
  locale: 'ja',
  summary: '書類を郵送やFAXで送るときに添える送付状。宛名、発信者、時候のあいさつ、「記」に書類名と部数',
  about: ['書類名と部数を表で並べ、「以上」で締めます', '「拝啓 / 敬具」の丁寧な形と簡潔な形を選択', '宛名は会社、部署、担当者に「御中」「様」を自動でつけます', '連絡事項を一言添えられます'],
  text: {
    ko: { name: '送付状 (서류 송부장)', summary: '서류를 우편이나 팩스로 보낼 때 붙이는 일본식 송부장. 받는 사람, 보내는 사람, 인사말, 「記」에 서류 이름과 부수', about: ['서류 이름과 부수를 표로 정리하고 「以上」으로 마무리', '정중한 형식과 간단한 형식 선택', '회사, 부서, 담당자에 御中, 様을 자동으로 붙여요', '연락 사항을 한마디 덧붙일 수 있어요'] },
    en: { name: 'Cover Letter for Documents (Japan)', summary: 'Japanese cover sheet for mailed or faxed documents, with recipient, sender, greeting and a list of documents and copies', about: ['Lists documents and copies, closing with ijo', 'Formal or short greeting', 'Adds onchu or sama to the recipient automatically', 'Optional note'] },
  },
  risk: 'low',
  layout: 'standard',
  company: { name: 'fromCompany', addr: 'fromAddr', tel: 'fromTel' },
  fields: [
    F.date('date', '日付', { required: true, group: '基本情報' }),
    F.text('subject', '件名', { group: '基本情報', default: '書類送付のご案内' }),
    F.text('toCompany', '宛先 会社名', { required: true, group: '宛先' }),
    F.text('toDept', '宛先 部署', { group: '宛先' }),
    F.text('toName', '宛先 担当者', { group: '宛先', hint: '空欄なら会社名(部署)に「御中」をつけます' }),
    F.text('fromCompany', '発信者 会社名', { required: true, group: '発信者' }),
    F.text('fromAddr', '住所', { group: '発信者' }),
    F.text('fromTel', '電話番号', { group: '発信者' }),
    F.text('fromName', '担当者', { required: true, group: '発信者' }),
    F.select('greeting', 'あいさつ', [['formal', '丁寧(拝啓〜敬具)'], ['plain', '簡潔']], { group: '本文' }),
    F.items('docs', '送付書類', [col('name', '書類名', 'text', { width: 70, required: true }), col('copies', '部数', 'text', { width: 30, align: 'center' })], { required: true, group: '本文', emptyRows: 3 }),
    F.area('memo', '連絡事項', { group: '本文', placeholder: 'ご確認のうえ、ご署名ご捺印いただき、1部をご返送くださいますようお願いいたします。' }),
  ],
  build(ctx) {
    const formal = (ctx.values.greeting ?? 'formal') === 'formal';
    const to: Inline[] = [ctx.v('toCompany', '会社名')];
    if (ctx.has('toDept')) to.push({ text: '\n' }, ctx.v('toDept'));
    if (ctx.has('toName')) to.push({ text: '\n' }, ctx.v('toName'), { text: ' 様' });
    else to.push({ text: ' 御中' });
    const from: Inline[] = [{ ...ctx.v('fromCompany', '会社名'), bold: true }];
    if (ctx.has('fromAddr')) from.push({ text: '\n' }, ctx.v('fromAddr'));
    if (ctx.has('fromTel')) from.push({ text: '\nTEL ' }, ctx.v('fromTel'));
    from.push({ text: '\n担当: ' }, ctx.v('fromName', '担当者'));
    return [
      para(ctx, 'date', '{{date|日付}}', 'right'),
      { id: 'to', type: 'paragraph', runs: to },
      { id: 'from', type: 'paragraph', runs: from, align: 'right' },
      title(ctx.s('subject') || '書類送付のご案内'),
      para(ctx, 'greet', GREETINGS.find(([k]) => k === (formal ? 'formal' : 'plain'))![1]),
      para(ctx, 'body', '下記の書類をお送りいたしますので、ご査収のほどよろしくお願い申し上げます。'),
      ...(formal ? [para(ctx, 'keigu', '敬具', 'right')] : []),
      para(ctx, 'ki', '記', 'center'),
      itemsTable(ctx, 'docs', 'docs', { numbered: true }),
      ...opt(ctx, 'memo', () => [section('memo-h', '連絡事項'), lines(ctx, 'memo', 'memo')]),
      para(ctx, 'ijo', '以上', 'right'),
    ];
  },
};

export const JP3 = [jpPowerOfAttorney, jpPayslip, jpCoverLetter];

/* ── 예시 값(가상 회사와 인물) ───────────────────── */

export const JP3_SAMPLES: Record<string, Values> = {
  'jp-power-of-attorney': {
    date: '2026-12-22', submitTo: '渋谷税務署長 殿', agentAddr: '東京都世田谷区三軒茶屋1-2-3', agentName: '鈴木一郎', agentRelation: '当社 管理部 社員',
    matters: '令和8年分 源泉所得税の納期の特例の承認に関する申請書の提出\n上記申請に関する書類の受領',
    kind: 'company', principalAddr: '東京都渋谷区渋谷2-1-1', principal: '株式会社セビョク', principalRep: '代表取締役 山田太郎',
  },
  'jp-payslip': {
    month: '2026年12月分', payDate: '2026-12-25', company: '株式会社セビョク', name: '高橋 陽菜', empNo: 'S-0118', dept: '開発部',
    days: '21', hours: '168', overtime: '12', absent: '0', leaveLeft: '8',
    pay: [
      { name: '基本給', amount: '280000' },
      { name: '残業手当', amount: '25200' },
      { name: '通勤手当(非課税)', amount: '12000' },
    ],
    deduct: [
      { name: '健康保険料', amount: '14760' },
      { name: '厚生年金保険料', amount: '27450' },
      { name: '雇用保険料', amount: '1680' },
      { name: '所得税', amount: '7070' },
      { name: '住民税', amount: '13500' },
    ],
  },
  'jp-cover-letter': {
    date: '2026-12-22', subject: '書類送付のご案内', toCompany: '株式会社ひかりデザイン', toDept: '総務部', toName: '佐藤 美咲',
    fromCompany: '株式会社セビョク', fromAddr: '〒150-0002 東京都渋谷区渋谷2-1-1', fromTel: '03-1234-5678', fromName: '鈴木一郎', greeting: 'formal',
    docs: [
      { name: '業務委託契約書', copies: '2部' },
      { name: '御見積書', copies: '1部' },
      { name: '会社案内パンフレット', copies: '1部' },
    ],
    memo: '契約書はご署名ご捺印のうえ、1部をご返送くださいますようお願いいたします。',
  },
};
