/**
 * 일본 양식 3차(3종). 2026-12 검색 수요 조사에서 수요는 큰데 빠져 있던 양식(docs/TEMPLATES.md).
 * 문서와 기본 설명은 일본어(text.ko에 한국어, text.en에 영어 설명).
 */
import type { Block, GridCell, GridRow, Inline, Issue, ItemRow, TemplateDef, Values } from '../types';
import { daysBetween, formatNumber, parseNumber } from '../format';
import { localePack } from '../locale';
import { F, bodyCell, clause, col, form, formGroup, itemsTable, kvRows, note, para, section, signature, splitLines, stats, table, textOf, title } from './kit';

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
  about: [
    '委任事項を1行ずつ書くと番号つきで並べます',
    '個人と法人(代表者名つき)を切り替え、法人なら代表者印と印鑑証明書を案内',
    '委任期間と、復代理人の選任を認めるかどうかを書き添えます',
    '代理人の生年月日や連絡先など、提出先で本人確認に使う情報を入れられます',
    '「一切」だけの白紙委任にならないよう、範囲を具体的に書くよう案内',
  ],
  text: {
    ko: { name: '委任状 (위임장)', summary: '대리인, 위임 사항, 위임 기간과 복대리 허용 여부, 위임자 서명 날인을 「記」「以上」 형식으로 정리한 일본식 위임장', about: ['위임 사항을 줄마다 쓰면 번호를 붙여요', '개인과 법인을 고르고, 법인이면 대표자 인감과 인감증명서를 안내해요', '위임 기간과 복대리인 선임 허용 여부를 적어요', '대리인 생년월일과 연락처처럼 제출처가 본인 확인에 쓰는 정보를 넣을 수 있어요', '「一切」만 적은 백지 위임이 되지 않게 범위를 구체적으로 쓰도록 안내'] },
    en: { name: 'Power of Attorney (Japan)', summary: 'Japanese letter of authorization with agent, delegated matters, term and sub-delegation, and principal seal in the standard ki/ijo format', about: ['One delegated matter per line, numbered', 'Individual or company principal, with seal certificate guidance', 'States the term and whether sub-agents may be appointed', 'Agent birth date and phone for identity checks', 'Warns when the scope is only "everything"'] },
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
    F.date('agentBirth', '代理人 生年月日', { group: '代理人' }),
    F.text('agentTel', '代理人 電話番号', { group: '代理人' }),
    F.date('validUntil', '委任期間(この日まで)', { group: '委任事項', hint: '空欄なら期間を書きません' }),
    F.select('subAgent', '復代理人の選任', [['no', '認めない'], ['yes', '認める']], { group: '委任事項' }),
    F.area('matters', '委任事項', { required: true, group: '委任事項', hint: '1行に1件。何を、どこで、いつまでを具体的に', placeholder: '令和8年分 法人税確定申告書の提出に関する一切の件\n上記に関する書類の受領' }),
    F.select('kind', '委任者', [['company', '法人'], ['person', '個人']], { group: '委任者' }),
    F.text('principalAddr', '委任者 住所(所在地)', { required: true, group: '委任者' }),
    F.text('principal', '委任者 氏名(会社名)', { required: true, group: '委任者' }),
    F.text('principalRep', '代表者', { group: '委任者', showIf: (v) => (v.kind ?? 'company') === 'company', placeholder: '代表取締役 山田太郎' }),
    F.text('principalTel', '委任者 電話番号', { group: '委任者' }),
  ],
  build(ctx) {
    const matters = splitLines(ctx.s('matters'));
    const company = (ctx.values.kind ?? 'company') === 'company';
    return [
      title('委 任 状'),
      ...opt(ctx, 'submitTo', () => [para(ctx, 'to', '{{submitTo}}')]),
      section('agent-h', '代理人'),
      kvRows(
        'agent',
        [
          ['住所', val(ctx, 'agentAddr')],
          ['氏名', val(ctx, 'agentName')],
          ...(ctx.has('agentBirth') ? [['生年月日', val(ctx, 'agentBirth')] as [string, Inline[]]] : []),
          ...(ctx.has('agentTel') ? [['電話番号', val(ctx, 'agentTel')] as [string, Inline[]]] : []),
          ...(ctx.has('agentRelation') ? [['関係', val(ctx, 'agentRelation')] as [string, Inline[]]] : []),
        ],
        1
      ),
      para(ctx, 'body', '私は、上記の者を代理人と定め、下記の事項を委任します。'),
      para(ctx, 'ki', '記', 'center'),
      matters.length ? { id: 'matters', type: 'list', ordered: true, items: matters.map((t) => [{ text: t, field: 'matters' }]) } : textOf(ctx, 'matters', 'matters'),
      ...(ctx.has('validUntil') ? [para(ctx, 'term', '委任期間: 本状作成日から{{validUntil}}まで')] : []),
      para(ctx, 'sub', ctx.values.subAgent === 'yes' ? '代理人は、必要に応じて復代理人を選任することができます。' : '代理人が復代理人を選任することは認めません。'),
      para(ctx, 'ijo', '以上', 'right'),
      para(ctx, 'date', '{{date|作成日}}'),
      signature(ctx, null, [
        {
          title: '委任者',
          self: company,
          lines: company
            ? [['所在地', 'principalAddr'], ['会社名', 'principal'], ['代表者', 'principalRep'], ...(ctx.has('principalTel') ? [['電話番号', 'principalTel'] as [string, string]] : [])]
            : [['住所', 'principalAddr'], ['氏名', 'principal'], ...(ctx.has('principalTel') ? [['電話番号', 'principalTel'] as [string, string]] : [])],
        },
      ]),
      note(
        ctx,
        'n',
        company
          ? '※ 法人の場合は代表者印(法務局に届け出た印)を押し、提出先の求めに応じて発行後3か月以内の印鑑証明書を添付します。代理人は窓口で本人確認書類を提示します。'
          : '※ 提出先によっては、委任者の実印と印鑑証明書、代理人の本人確認書類が必要です。委任事項はできるだけ具体的に書き、白紙委任にならないようにしてください。'
      ),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    if (/一切|すべて|全て/.test(trim(v.matters)) && splitLines(trim(v.matters)).length === 1) issues.push({ level: 'info', field: 'matters', message: '「一切」だけでは範囲があいまいです。対象の手続きや書類名を書き添えてください' });
    const days = daysBetween(trim(v.date), trim(v.validUntil));
    if (Number.isFinite(days) && days < 0) issues.push({ level: 'error', field: 'validUntil', message: '委任期間の終わりが作成日より前です' });
    if (/銀行|法務局|登記/.test(trim(v.submitTo) + trim(v.matters)) && (v.kind ?? 'company') === 'company') issues.push({ level: 'info', field: 'kind', message: '銀行や登記の手続きでは、会社の実印と印鑑証明書を求められるのが一般的です' });
    if (trim(v.agentName) && trim(v.agentName) === trim(v.principal)) issues.push({ level: 'warning', field: 'agentName', message: '代理人と委任者が同じです' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 2. 給与明細書
 * ══════════════════════════════════════════════ */

const NONTAX = /非課税|通勤/;
const SOCIAL = /健康保険|介護保険|厚生年金|雇用保険/;
const TAX = /所得税|住民税/;

export function jpPay(v: Values) {
  const payRows = rowsOf(v, 'pay');
  const dedRows = rowsOf(v, 'deduct');
  const sum = (rows: ItemRow[]) => rows.reduce((a, r) => a + num(r.amount), 0);
  const pay = sum(payRows);
  const ded = sum(dedRows);
  const nontax = sum(payRows.filter((r) => NONTAX.test(trim(r.name))));
  const social = sum(dedRows.filter((r) => SOCIAL.test(trim(r.name))));
  const tax = sum(dedRows.filter((r) => TAX.test(trim(r.name))));
  return { pay, ded, net: pay - ded, nontax, taxable: pay - nontax, social, tax, other: ded - social - tax };
}


export const jpPayslip: TemplateDef = {
  id: 'jp-payslip',
  name: '給与明細書',
  category: 'hr',
  country: 'JP',
  locale: 'ja',
  summary: '勤怠、支給、控除の3区分で、総支給額、控除合計、差引支給額を自動計算する給与明細書',
  about: [
    '勤怠(出勤、残業、深夜、休日、有給)、支給、控除の3区分',
    '総支給額、課税と非課税の内訳、社会保険料と税の小計、差引支給額を自動計算',
    '基本給と所定労働時間から時間単価を出し、残業や深夜の割増賃金(25%、35%、60時間超50%)の目安を示します',
    '残業が月45時間(36協定の原則上限)を超えると知らせます',
    '社会保険料と税は1行ずつ入力(料率は会社と地域で異なるため)',
  ],
  text: {
    ko: { name: '給与明細書 (급여명세서)', summary: '근태, 지급, 공제 3구분으로 총지급액, 과세와 비과세, 사회보험료와 세금 소계, 실지급액을 자동 계산하는 일본식 급여명세서', about: ['근태(출근, 잔업, 심야, 휴일, 유급휴가), 지급, 공제 3구분', '과세와 비과세 내역, 사회보험료와 세금 소계, 실지급액 자동 계산', '기본급과 소정 근로시간으로 시간 단가를 내고 잔업, 심야 할증(25%, 35%, 60시간 초과 50%) 기준액을 보여 줘요', '잔업이 월 45시간(36협정 원칙 상한)을 넘으면 알려 줘요', '사회보험료와 세금은 한 줄씩 입력(요율이 회사와 지역마다 달라서)'] },
    en: { name: 'Payslip (Japan)', summary: 'Japanese payslip with attendance, earnings and deductions, splitting taxable and non-taxable pay, insurance and tax subtotals, and net pay', about: ['Attendance, earnings and deductions', 'Taxable and non-taxable pay, insurance and tax subtotals, net pay', 'Hourly rate and statutory overtime, night and holiday premiums as a guide', 'Flags overtime over 45 hours a month', 'Enter insurance and taxes line by line, since rates vary'] },
  },
  risk: 'low',
  layout: 'form',
  parts: ['対象月と氏名', '勤怠', '支給', '控除', '総支給額、控除合計、差引支給額', '割増賃金の目安', '振込先と備考'],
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
    F.num('nightHours', '深夜労働時間', { group: '勤怠', hint: '22時から5時' }),
    F.num('holidayHours', '休日労働時間', { group: '勤怠' }),
    F.num('lateEarly', '遅刻早退(時間)', { group: '勤怠' }),
    F.num('leaveUsed', '有給取得日数', { group: '勤怠' }),
    F.num('leaveLeft', '有給残日数', { group: '勤怠' }),
    F.num('baseHours', '月平均所定労働時間', { group: '勤怠', default: '160', hint: '時間単価の計算に使います' }),
    F.items('pay', '支給', [col('name', '項目', 'text', { width: 60, required: true }), col('amount', '金額', 'money', { width: 40, required: true })], { required: true, group: '支給', emptyRows: 5 }),
    F.items('deduct', '控除', [col('name', '項目', 'text', { width: 60, required: true }), col('amount', '金額', 'money', { width: 40, required: true })], { group: '控除', emptyRows: 6 }),
    F.text('bank', '振込先', { group: 'その他', placeholder: 'みずほ銀行 渋谷支店 普通 1234567' }),
    F.area('memo', '備考', { group: 'その他' }),
  ],
  build(ctx) {
    const t = jpPay(ctx.values);
    const att = (['days', 'hours', 'overtime', 'nightHours', 'holidayHours', 'lateEarly', 'absent', 'leaveUsed', 'leaveLeft'] as const).filter((f) => ctx.has(f));
    const attLabel: Record<string, [string, string]> = {
      days: ['出勤日数', '日'],
      hours: ['労働時間', '時間'],
      overtime: ['残業', '時間'],
      nightHours: ['深夜', '時間'],
      holidayHours: ['休日', '時間'],
      lateEarly: ['遅刻早退', '時間'],
      absent: ['欠勤', '日'],
      leaveUsed: ['有給取得', '日'],
      leaveLeft: ['有給残', '日'],
    };
    const base = rowsOf(ctx.values, 'pay').find((r) => /基本給/.test(trim(r.name)));
    const hourly = base ? Math.floor(num(base.amount) / (num(ctx.values.baseHours) || 160)) : 0;
    const ot = num(ctx.values.overtime);
    const guide: Array<[string, string]> = hourly
      ? [
          ['時間単価', `基本給 ÷ ${formatNumber(num(ctx.values.baseHours) || 160)}時間 = ${yen(hourly)}`],
          ...(ot > 0 ? [['時間外', `${formatNumber(Math.min(ot, 60))}時間 × ${yen(hourly)} × 1.25${ot > 60 ? ` + ${formatNumber(ot - 60)}時間 × 1.5` : ''}`] as [string, string]] : []),
          ...(num(ctx.values.nightHours) > 0 ? [['深夜割増', `${formatNumber(num(ctx.values.nightHours))}時間 × ${yen(hourly)} × 0.25`] as [string, string]] : []),
          ...(num(ctx.values.holidayHours) > 0 ? [['休日', `${formatNumber(num(ctx.values.holidayHours))}時間 × ${yen(hourly)} × 1.35`] as [string, string]] : []),
        ]
      : [];
    const blank = !ctx.has('name');
    const attAll = Object.keys(attLabel);
    const attRows = (blank ? attAll : att).map((f): [Inline[], Inline[]] => [[{ text: attLabel[f][0] }], ctx.has(f) ? [{ text: `${ctx.s(f)}${attLabel[f][1]}`, field: f }] : []]);
    /** 항목 이름 줄과 금액 줄을 번갈아 쓰는 일본 명세서 표. 비어 있으면 흔한 항목 이름을 깔아 둔다 */
    const moneyRows = (field: string, names: string[]): Array<[Inline[], Inline[]]> => {
      const rows = ctx.items(field);
      return rows.length ? rows.map((r) => [[{ text: trim(r.name), field }], [{ text: trim(r.amount) ? yen(num(r.amount)) : '', field }]]) : names.map((n) => [[{ text: n }], []]);
    };
    const PER = 6;
    const band = (label: string, cells: Array<[Inline[], Inline[]]>, align: 'center' | 'right'): GridRow[] => {
      const n = Math.max(1, Math.ceil(cells.length / PER));
      const at = (i: number) => cells[i] ?? [[], []];
      return Array.from({ length: n }, (_, r) => r).flatMap((r): GridRow[] => {
        const row = (k: 0 | 1): GridCell[] => Array.from({ length: PER }, (_, c) => (k ? { runs: at(r * PER + c)[1], align } : { runs: at(r * PER + c)[0], kind: 'head', align: 'center', small: true }));
        return [{ cells: [...(r ? [] : [{ runs: [{ text: label.split('').join('\n') }], rows: n * 2, kind: 'head', align: 'center' } as GridCell]), ...row(0)] }, { cells: row(1), mm: 8.5 }];
      });
    };
    const COLS = [7, ...Array.from({ length: PER }, () => 15.5)];
    return [
      title('給 与 明 細 書'),
      kvRows('meta', [['対象', val(ctx, 'month')], ['支給日', val(ctx, 'payDate')], ['会社名', val(ctx, 'company')], ['所属', val(ctx, 'dept')], ['社員番号', val(ctx, 'empNo')], ['氏名', [{ ...ctx.v('name'), bold: true }, { text: ' 様' }]]]),
      ...(attRows.length ? [{ id: 'att', type: 'grid', frame: true, cols: COLS, rows: band('勤怠', attRows, 'center') } as Block] : []),
      { id: 'pay', type: 'grid', frame: true, cols: COLS, rows: band('支給', moneyRows('pay', ['基本給', '役職手当', '住宅手当', '通勤手当', '時間外手当', '深夜手当']), 'right') },
      { id: 'deduct', type: 'grid', frame: true, cols: COLS, rows: band('控除', moneyRows('deduct', ['健康保険料', '介護保険料', '厚生年金保険料', '雇用保険料', '所得税', '住民税']), 'right') },
      kvRows('sums', [
        ['課税支給額', t.pay > 0 ? [{ text: yen(t.taxable) }] : []],
        ['非課税支給額', t.pay > 0 ? [{ text: yen(t.nontax) }] : []],
        ['社会保険料計', t.pay > 0 ? [{ text: yen(t.social) }] : []],
        ['税額計', t.pay > 0 ? [{ text: yen(t.tax) }] : []],
      ]),
      stats('totals', [
        { label: '総支給額', value: t.pay > 0 ? yen(t.pay) : '' },
        { label: '控除合計', value: t.pay > 0 ? yen(t.ded) : '' },
        { label: '差引支給額', value: t.pay > 0 ? yen(t.net) : '', accent: true },
      ]),
      ...(guide.length ? [table('guide', ['割増賃金の目安', '計算'], guide, { widths: [22, 78], align: ['left', 'left'] })] : []),
      form('etc', [formGroup('', [[['振込先', val(ctx, 'bank')]], ...(blank || ctx.has('memo') ? [[bodyCell(ctx, '備考', 'memo', 14, '')]] : [])])]),
      note(ctx, 'n', '※ 社会保険料は標準報酬月額と料率、所得税は源泉徴収税額表により計算します。'),
    ];
  },
  validate(v) {
    const t = jpPay(v);
    const issues: Issue[] = [];
    if (t.net < 0) issues.push({ level: 'warning', field: 'deduct', message: '控除合計が総支給額を上回っています' });
    const ot = num(v.overtime);
    if (ot >= 100) issues.push({ level: 'error', field: 'overtime', message: '時間外と休日労働の合計は、特別条項があっても月100時間未満でなければなりません(労働基準法第36条)' });
    else if (ot > 45) issues.push({ level: 'warning', field: 'overtime', message: '残業が月45時間を超えています。36協定の特別条項が必要で、年6回までです' });
    if (ot > 60) issues.push({ level: 'info', field: 'overtime', message: `月60時間を超える${formatNumber(ot - 60)}時間分は割増率50%です` });
    const names = rowsOf(v, 'pay').map((r) => trim(r.name)).join(' ');
    if (ot > 0 && !/残業|時間外/.test(names)) issues.push({ level: 'warning', field: 'pay', message: '残業時間がありますが、支給に残業手当(時間外手当)がありません' });
    if (num(v.nightHours) > 0 && !/深夜/.test(names)) issues.push({ level: 'warning', field: 'pay', message: '深夜労働がありますが、深夜手当がありません' });
    if (!rowsOf(v, 'deduct').some((r) => /雇用保険/.test(trim(r.name))) && t.pay > 0) issues.push({ level: 'info', field: 'deduct', message: '週20時間以上働く人は雇用保険に加入し、保険料を控除します' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 3. 送付状
 * ══════════════════════════════════════════════ */

/** 月ごとの時候のあいさつ */
const SEASON = ['新春の候', '立春の候', '早春の候', '陽春の候', '新緑の候', '梅雨の候', '盛夏の候', '残暑の候', '初秋の候', '秋冷の候', '晩秋の候', '師走の候'];
const seasonOf = (iso: string) => {
  const m = /^\d{4}-(\d{2})-/.exec(iso);
  return m ? SEASON[+m[1] - 1] : '時下';
};

export const jpCoverLetter: TemplateDef = {
  id: 'jp-cover-letter',
  name: '送付状',
  category: 'trade',
  country: 'JP',
  locale: 'ja',
  summary: '書類を郵送やFAXで送るときに添える送付状。宛名、発信者、時候のあいさつ、「記」に書類名と部数',
  about: [
    '書類名と部数を表で並べ、「以上」で締めます',
    '丁寧な形では日付の月に合わせた時候のあいさつ(師走の候など)を入れます',
    '宛名は会社、部署、役職、担当者に「御中」「様」を自動でつけます',
    'FAXなら送信枚数、返送が必要なら返送期限を書き添えます',
    '連絡事項を一言添えられます',
  ],
  text: {
    ko: { name: '送付状 (서류 송부장)', summary: '서류를 우편이나 팩스로 보낼 때 붙이는 일본식 송부장. 받는 사람, 보내는 사람, 계절 인사, 「記」에 서류 이름과 부수, 반송 기한', about: ['서류 이름과 부수를 표로 정리하고 「以上」으로 마무리', '정중한 형식이면 날짜의 달에 맞는 계절 인사(師走の候 등)를 넣어요', '회사, 부서, 직함, 담당자에 御中, 様을 자동으로 붙여요', '팩스면 송신 매수, 반송이 필요하면 반송 기한을 적어요', '연락 사항을 한마디 덧붙일 수 있어요'] },
    en: { name: 'Cover Letter for Documents (Japan)', summary: 'Japanese cover sheet for mailed or faxed documents, with recipient, sender, seasonal greeting, documents and copies, and return deadline', about: ['Lists documents and copies, closing with ijo', 'Formal greeting uses the seasonal phrase for the month', 'Adds onchu or sama to the recipient automatically', 'Fax page count and return deadline', 'Optional note'] },
  },
  risk: 'low',
  layout: 'standard',
  company: { name: 'fromCompany', addr: 'fromAddr', tel: 'fromTel' },
  fields: [
    F.date('date', '日付', { required: true, group: '基本情報' }),
    F.text('subject', '件名', { group: '基本情報', default: '書類送付のご案内' }),
    F.text('toCompany', '宛先 会社名', { required: true, group: '宛先' }),
    F.text('toDept', '宛先 部署', { group: '宛先' }),
    F.text('toTitle', '宛先 役職', { group: '宛先', placeholder: '部長' }),
    F.text('toName', '宛先 担当者', { group: '宛先', hint: '空欄なら会社名(部署)に「御中」をつけます。「様」は自動でつきます' }),
    F.text('fromCompany', '発信者 会社名', { required: true, group: '発信者' }),
    F.text('fromAddr', '住所', { group: '発信者' }),
    F.text('fromTel', '電話番号', { group: '発信者' }),
    F.text('fromFax', 'FAX番号', { group: '発信者', showIf: (v) => v.method === 'fax' }),
    F.text('fromEmail', 'メール', { group: '発信者' }),
    F.text('fromName', '担当者', { required: true, group: '発信者' }),
    F.select('method', '送付方法', [['mail', '郵送'], ['fax', 'FAX'], ['email', 'メール添付']], { group: '本文' }),
    F.num('pages', '送信枚数(本状を含む)', { group: '本文', showIf: (v) => v.method === 'fax' }),
    F.select('greeting', 'あいさつ', [['formal', '丁寧(拝啓〜敬具)'], ['plain', '簡潔']], { group: '本文' }),
    F.items('docs', '送付書類', [col('name', '書類名', 'text', { width: 70, required: true }), col('copies', '部数', 'text', { width: 30, align: 'center' })], { required: true, group: '本文', emptyRows: 3 }),
    F.area('memo', '連絡事項', { group: '本文', placeholder: 'ご確認のうえ、ご署名ご捺印いただき、1部をご返送くださいますようお願いいたします。' }),
    F.date('returnBy', '返送期限', { group: '本文', hint: '返送が必要な書類があるとき' }),
  ],
  build(ctx) {
    const formal = (ctx.values.greeting ?? 'formal') === 'formal';
    const to: Inline[] = [ctx.v('toCompany', '会社名')];
    if (ctx.has('toDept')) to.push({ text: '\n' }, ctx.v('toDept'));
    if (ctx.has('toName')) to.push({ text: '\n' }, ...(ctx.has('toTitle') ? [ctx.v('toTitle'), { text: ' ' }] : []), { ...ctx.v('toName'), text: ctx.s('toName').replace(/\s*様$/, '') }, { text: ' 様' });
    else to.push({ text: ' 御中' });
    const from: Inline[] = [{ ...ctx.v('fromCompany', '会社名'), bold: true }];
    if (ctx.has('fromAddr')) from.push({ text: '\n' }, ctx.v('fromAddr'));
    if (ctx.has('fromTel')) from.push({ text: '\nTEL ' }, ctx.v('fromTel'));
    if (ctx.values.method === 'fax' && ctx.has('fromFax')) from.push({ text: '\nFAX ' }, ctx.v('fromFax'));
    if (ctx.has('fromEmail')) from.push({ text: '\n' }, ctx.v('fromEmail'));
    from.push({ text: '\n担当: ' }, ctx.v('fromName', '担当者'));
    const method = String(ctx.values.method ?? 'mail');
    const verb = method === 'fax' ? 'FAXにてお送り' : method === 'email' ? 'メールに添付してお送り' : 'お送り';
    const greet = formal
      ? `拝啓 ${seasonOf(trim(ctx.values.date))}、貴社ますますご清栄のこととお慶び申し上げます。平素は格別のお引き立てを賜り、厚く御礼申し上げます。`
      : 'いつも大変お世話になっております。';
    return [
      para(ctx, 'date', '{{date|日付}}', 'right'),
      { id: 'to', type: 'paragraph', runs: to },
      { id: 'from', type: 'paragraph', runs: from, align: 'right' },
      title(ctx.s('subject') || '書類送付のご案内'),
      ...(method === 'fax' && num(ctx.values.pages) > 0 ? [para(ctx, 'pages', `送信枚数: 本状を含め${formatNumber(num(ctx.values.pages))}枚`, 'right')] : []),
      para(ctx, 'greet', greet),
      para(ctx, 'body', `下記の書類を${verb}いたしますので、ご査収のほどよろしくお願い申し上げます。${method === 'fax' ? '万一、不鮮明な箇所や不足がございましたら、お手数ですがご連絡ください。' : ''}`),
      ...(formal ? [para(ctx, 'keigu', '敬具', 'right')] : []),
      para(ctx, 'ki', '記', 'center'),
      itemsTable(ctx, 'docs', 'docs', { numbered: true }),
      ...(ctx.has('memo') || ctx.has('returnBy')
        ? [
            clause('memo-h', '連絡事項'),
            {
              id: 'memo',
              type: 'list',
              items: [
                ...splitLines(ctx.s('memo')).map((m) => [{ text: m, field: 'memo' }]),
                ...(ctx.has('returnBy') ? [[{ text: '恐れ入りますが、' }, ctx.v('returnBy'), { text: 'までにご返送くださいますようお願いいたします。' }]] : []),
              ],
            } as Block,
          ]
        : []),
      para(ctx, 'ijo', '以上', 'right'),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    if (/様$/.test(trim(v.toName))) issues.push({ level: 'info', field: 'toName', message: '「様」は自動でつくので、担当者名だけを入力してください' });
    if (/御中$/.test(trim(v.toCompany)) || /御中$/.test(trim(v.toDept))) issues.push({ level: 'info', field: 'toCompany', message: '「御中」は自動でつきます。担当者がいるときは「御中」と「様」を重ねません' });
    if (v.method === 'fax' && !num(v.pages)) issues.push({ level: 'info', field: 'pages', message: 'FAXでは本状を含めた送信枚数を書くと、受け手が欠けたページに気づけます' });
    const d = daysBetween(trim(v.date), trim(v.returnBy));
    if (Number.isFinite(d) && d < 0) issues.push({ level: 'error', field: 'returnBy', message: '返送期限が日付より前です' });
    else if (Number.isFinite(d) && d < 7) issues.push({ level: 'info', field: 'returnBy', message: '郵送の往復と社内の押印手続きを考えると、返送期限は1週間以上あると安心です' });
    return issues;
  },
};

export const JP3 = [jpPowerOfAttorney, jpPayslip, jpCoverLetter];

/* ── 예시 값(가상 회사와 인물) ───────────────────── */

export const JP3_SAMPLES: Record<string, Values> = {
  'jp-power-of-attorney': {
    date: '2026-12-22', submitTo: '渋谷税務署長 殿', agentAddr: '東京都世田谷区三軒茶屋1-2-3', agentName: '鈴木一郎', agentRelation: '当社 管理部 社員',
    matters: '令和8年分 源泉所得税の納期の特例の承認に関する申請書の提出\n上記申請に関する書類の受領',
    kind: 'company', principalAddr: '東京都渋谷区渋谷2-1-1', principal: '株式会社セビョク', principalRep: '代表取締役 山田太郎', principalTel: '03-1234-5678',
    agentBirth: '1990-05-14', validUntil: '2027-03-31', subAgent: 'no',
  },
  'jp-payslip': {
    month: '2026年12月分', payDate: '2026-12-25', company: '株式会社セビョク', name: '高橋 陽菜', empNo: 'S-0118', dept: '開発部',
    days: '21', hours: '168', overtime: '12', nightHours: '2', absent: '0', leaveUsed: '1', leaveLeft: '8', baseHours: '160', bank: 'みずほ銀行 渋谷支店 普通 1234567',
    pay: [
      { name: '基本給', amount: '280000' },
      { name: '残業手当', amount: '25200' },
      { name: '深夜手当', amount: '875' },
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
    fromCompany: '株式会社セビョク', fromAddr: '〒150-0002 東京都渋谷区渋谷2-1-1', fromTel: '03-1234-5678', fromName: '鈴木一郎', greeting: 'formal', toTitle: '部長', method: 'mail', returnBy: '2027-01-15',
    docs: [
      { name: '業務委託契約書', copies: '2部' },
      { name: '御見積書', copies: '1部' },
      { name: '会社案内パンフレット', copies: '1部' },
    ],
    memo: '業務委託契約書は2部ともご署名ご捺印のうえ、1部をお手元に保管してください。',
  },
};
