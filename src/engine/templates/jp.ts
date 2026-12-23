/**
 * 일본 양식. 문서와 화면 설명 모두 일본어(text.ko에 한국어 설명).
 * 請求書와 御見積書는 適格請求書(インボイス制度, 2023-10 시행) 기재 사항을 따른다:
 * 발행자 등록번호(T+13자리), 세율별 합계와 소비세액, 경감세율(8%) 대상 표시.
 * 소비세 끝수는 세율마다 한 번 버림(切り捨て)한다.
 */
import type { Block, Inline, Issue, ItemRow, KvRow, TemplateDef, Values } from '../types';
import { parseNumber } from '../format';
import { localePack } from '../locale';
import { F, approval, bodyCell, bullets, callout, clause, col, form, formGroup, itemsTable, kvRows, lines, note, para, section, signature, textOf, title, type Pair } from './kit';
import type { FormCell } from '../types';

const L = localePack('ja');
export const yen = (n: number) => L.formatMoney(n);
const trim = (s: unknown) => String(s ?? '').trim();
type Ctx = Parameters<TemplateDef['build']>[0];
const val = (ctx: Ctx, id: string): Inline[] => [ctx.v(id)];
const listOr = (ctx: Ctx, id: string, field: string, ordered = false): Block => (ctx.has(field) ? lines(ctx, id, field, ordered) : textOf(ctx, id, field));
const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => trim(x)));

/* ── 세율별 계산 ─────────────────────────────── */

/** 비우면 10%. 8만 경감세율로 본다 */
const rateOf = (r: ItemRow) => (parseNumber(r.rate) === 8 ? 8 : 10);
const lineNet = (r: ItemRow) => {
  const q = parseNumber(r.qty);
  const p = parseNumber(r.price);
  return Number.isFinite(q) && Number.isFinite(p) ? Math.round(q * p) : NaN;
};

export interface JpTotals {
  net10: number;
  tax10: number;
  net8: number;
  tax8: number;
  total: number;
}

export function jpTotals(rows: ItemRow[]): JpTotals {
  let net10 = 0;
  let net8 = 0;
  for (const r of rows) {
    const n = lineNet(r);
    if (!Number.isFinite(n)) continue;
    if (rateOf(r) === 8) net8 += n;
    else net10 += n;
  }
  const tax10 = Math.floor(net10 * 0.1);
  const tax8 = Math.floor(net8 * 0.08);
  return { net10, tax10, net8, tax8, total: net10 + tax10 + net8 + tax8 };
}

export function totalsFootJp(t: JpTotals): KvRow[] {
  const rows: KvRow[] = [];
  if (t.net10 > 0 || t.net8 === 0) {
    rows.push({ label: '10%対象 小計(税抜)', value: [{ text: yen(t.net10) }] });
    rows.push({ label: '消費税(10%)', value: [{ text: yen(t.tax10) }] });
  }
  if (t.net8 > 0) {
    rows.push({ label: '8%対象 小計(税抜) ※', value: [{ text: yen(t.net8) }] });
    rows.push({ label: '消費税(8%)', value: [{ text: yen(t.tax8) }] });
  }
  rows.push({ label: '合計(税込)', value: [{ text: yen(t.total), bold: true }] });
  return rows;
}

export const ITEM_COLS = [
  col('desc', '品目', 'text', { width: 36, required: true }),
  col('qty', '数量', 'number', { width: 9 }),
  col('unit', '単位', 'text', { width: 11, align: 'center' }),
  col('price', '単価(税抜)', 'money', { width: 16 }),
  col('rate', '税率(%)', 'number', { width: 11, align: 'center' }),
];

export const amountCol = { label: '金額(税抜)', width: 17, value: (r: ItemRow) => (Number.isFinite(lineNet(r)) ? `${yen(lineNet(r))}${rateOf(r) === 8 ? ' ※' : ''}` : '') };

/** 등록번호: T + 13자리 */
const REG_NO = /^T\d{13}$/;

/**
 * 거래 서류 머리. 왼쪽은 宛先 御中과 인사말, 件名 같은 줄, 오른쪽은 문서 번호와 날짜, 우리 회사.
 * 저장된 직인은 회사 이름 옆에 겹쳐 찍힌다(角印)
 */
export function slipHead(ctx: Ctx, o: { meta: Array<[string, string]>; lead: string; rows?: Array<[string, string]>; to?: string; reg?: boolean; contact?: boolean }): Block {
  const line = (label: string, id: string): Inline[] => [{ text: `${label}  ` }, ctx.v(id)];
  const keep = (id: string) => ctx.has(id) || !ctx.has('fromName');
  return {
    id: 'to',
    type: 'masthead',
    to: ctx.t(`{{toName|${o.to ?? '宛先'}}} {{toHonor|御中}}`),
    lines: [...(o.lead ? [[{ text: o.lead }]] : []), ...(o.rows ?? []).map(([l, id]) => line(l, id))],
    party: { rows: [] },
    from: [
      ...o.meta.map(([l, id]) => line(l, id)),
      [{ ...ctx.v('fromName'), bold: true }],
      ...(keep('fromAddr') ? [[ctx.v('fromAddr')]] : []),
      ...(keep('fromTel') ? [line('TEL', 'fromTel')] : []),
      ...(o.reg === false ? [] : [[{ text: '登録番号  ' }, ctx.v('regNo', 'T0000000000000')]]),
      ...(o.contact && keep('contact') ? [line('担当', 'contact')] : []),
    ],
  };
}

/** 조건 칸과 비고 칸을 한 틀로 */
export const termsForm = (ctx: Ctx, rows: Array<Array<Pair | FormCell>>, notes?: string): Block => form('terms', [formGroup('', [...rows, ...(notes ? [[bodyCell(ctx, '備考', notes, 14, '')]] : [])])]);

/** 합계 금액 줄 */
export const amountBox = (label: string, n: number): Block => callout('amount', label, n > 0 ? [{ text: `¥${n.toLocaleString('ja-JP')}-`, bold: true }] : [{ text: '[明細を入れると自動計算]', placeholder: true }]);

export function commonIssues(v: Values): Issue[] {
  const issues: Issue[] = [];
  const reg = trim(v.regNo).replace(/[\s-]/g, '');
  if (reg && !REG_NO.test(reg)) issues.push({ level: 'error', field: 'regNo', message: '登録番号は「T」と13桁の数字です (例: T1234567890123)' });
  if (!reg) issues.push({ level: 'warning', field: 'regNo', message: '登録番号がないと適格請求書として扱われず、相手先は仕入税額控除を受けられません' });
  rowsOf(v, 'items').forEach((r, i) => {
    const n = parseNumber(r.rate);
    if (trim(r.rate) && n !== 8 && n !== 10) issues.push({ level: 'warning', field: 'items', message: `${i + 1}行目: 税率は10か8(軽減税率)で入力してください` });
  });
  return issues;
}

export const HONOR: Array<[string, string]> = [
  ['御中', '御中'],
  ['様', '様'],
];

/* ══════════════════════════════════════════════
 * 1. 請求書
 * ══════════════════════════════════════════════ */

export const jpInvoice: TemplateDef = {
  id: 'jp-invoice',
  name: '請求書',
  category: 'trade',
  layout: 'form',
  parts: ['請求先と発行者、登録番号', 'ご請求金額', '明細と税率ごとの合計', 'お振込先と備考'],
  country: 'JP',
  locale: 'ja',
  summary: '適格請求書(インボイス)の記載事項を満たす請求書。登録番号、税率ごとの合計と消費税額、軽減税率の表示まで自動',
  about: [
    '数量 × 単価から10%と8%(軽減税率)を分けて小計と消費税を自動計算',
    '消費税の端数は税率ごとに1回切り捨て',
    '登録番号(T+13桁)の形式をチェック',
    '8%の品目には※を付けて軽減税率対象と表示',
  ],
  text: {
    ko: {
      name: '請求書 (청구서)',
      summary: '일본 인보이스 제도(適格請求書) 기재 사항을 갖춘 청구서. 등록번호, 세율별 합계와 소비세, 경감세율 표시까지 자동',
      about: ['수량 × 단가로 10%와 8%(경감세율)를 나눠 소계와 소비세를 자동 계산', '소비세 끝수는 세율마다 한 번 버림', '등록번호(T+13자리) 형식을 확인해요', '8% 품목에는 ※를 붙여 경감세율 대상으로 표시'],
    },
    en: {
      name: 'Invoice (Japan)',
      summary: 'Japanese qualified invoice with registration number, totals and consumption tax per rate, and reduced-rate marks',
      about: ['Splits 10% and 8% (reduced rate) subtotals and tax automatically', 'Tax is rounded down once per rate', 'Checks the T + 13 digit registration number', 'Marks reduced-rate items with ※'],
    },
  },
  risk: 'low',
  fields: [
    F.text('invoiceNo', '請求書番号', { required: true, group: '基本情報', placeholder: 'INV-2026-0142' }),
    F.date('date', '請求日', { required: true, group: '基本情報' }),
    F.date('dueDate', 'お支払期限', { required: true, group: '基本情報' }),
    F.text('subject', '件名', { group: '基本情報', placeholder: '12月分 Webサイト制作費' }),
    F.text('toName', '宛先', { required: true, group: '請求先', placeholder: '株式会社ひかりデザイン' }),
    F.select('toHonor', '敬称', HONOR, { group: '請求先' }),
    F.text('fromName', '発行者', { required: true, group: '発行者', placeholder: '株式会社セビョク' }),
    F.area('fromAddr', '住所', { group: '発行者', placeholder: '〒150-0002\n東京都渋谷区渋谷2-1-1' }),
    F.text('fromTel', '電話番号', { group: '発行者', placeholder: '03-1234-5678' }),
    F.text('regNo', '登録番号', { group: '発行者', placeholder: 'T1234567890123', hint: '適格請求書発行事業者の登録番号' }),
    F.items('items', '明細', ITEM_COLS, { required: true, group: '明細', emptyRows: 5, hint: '税率は空欄なら10%。食品など軽減税率の品目は8' }),
    F.area('bank', 'お振込先', { required: true, group: 'お支払', placeholder: 'みずほ銀行 渋谷支店 普通 1234567\n口座名義 カ)セビョク' }),
    F.area('notes', '備考', { group: 'お支払', placeholder: '恐れ入りますが、振込手数料はご負担ください。' }),
  ],
  build(ctx) {
    const t = jpTotals(ctx.items('items'));
    return [
      title('請 求 書'),
      slipHead(ctx, { meta: [['請求書番号', 'invoiceNo'], ['請求日', 'date']], lead: '下記のとおりご請求申し上げます。', rows: [['件名', 'subject'], ['お支払期限', 'dueDate']] }),
      amountBox('ご請求金額(税込)', t.total),
      itemsTable(ctx, 'items', 'items', { fill: true, foot: totalsFootJp(t), extra: [amountCol] }),
      ...(t.net8 > 0 ? [note(ctx, 'reduced', '※は軽減税率(8%)対象品目です。')] : []),
      termsForm(ctx, [[bodyCell(ctx, 'お振込先', 'bank', undefined, '')]], ctx.has('notes') || !ctx.has('toName') ? 'notes' : undefined),
    ];
  },
  validate(v) {
    const issues = commonIssues(v);
    if (trim(v.date) && trim(v.dueDate) && trim(v.dueDate) < trim(v.date)) issues.push({ level: 'error', field: 'dueDate', message: 'お支払期限が請求日より前になっています' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 2. 御見積書
 * ══════════════════════════════════════════════ */

export const jpQuotation: TemplateDef = {
  id: 'jp-quotation',
  name: '御見積書',
  category: 'trade',
  layout: 'form',
  parts: ['見積先と発行者', 'お見積金額', '明細と税率ごとの合計', '納期、納品場所、お支払条件', '備考'],
  country: 'JP',
  locale: 'ja',
  summary: '有効期限、納期、支払条件を入れた見積書。税率ごとの小計と消費税、税込合計を自動計算',
  about: ['10%と8%を分けて小計と消費税を自動計算', '有効期限が見積日より前だとお知らせ', '納期、納品場所、支払条件を表で整理', '登録番号を入れておけば請求書にそのまま使えます'],
  text: {
    ko: {
      name: '御見積書 (견적서)',
      summary: '유효기한, 납기, 지급 조건을 넣은 일본식 견적서. 세율별 소계와 소비세, 세금 포함 합계를 자동 계산',
      about: ['10%와 8%를 나눠 소계와 소비세를 자동 계산', '유효기한이 견적일보다 빠르면 알려 줘요', '납기, 납품 장소, 지급 조건을 표로 정리', '등록번호를 넣어 두면 청구서에도 그대로 쓸 수 있어요'],
    },
    en: {
      name: 'Quotation (Japan)',
      summary: 'Japanese quotation with validity, delivery and payment terms, plus per-rate subtotals and consumption tax',
      about: ['Splits 10% and 8% subtotals and tax', 'Warns when validity ends before the quote date', 'Delivery, place and payment terms in one table', 'Reuses the registration number on invoices'],
    },
  },
  risk: 'low',
  fields: [
    F.text('quoteNo', '見積番号', { required: true, group: '基本情報', placeholder: 'Q-2026-0088' }),
    F.date('date', '見積日', { required: true, group: '基本情報' }),
    F.date('validUntil', '有効期限', { group: '基本情報' }),
    F.text('subject', '件名', { required: true, group: '基本情報', placeholder: 'コーポレートサイト リニューアル' }),
    F.text('toName', '宛先', { required: true, group: '見積先', placeholder: '株式会社ひかりデザイン' }),
    F.select('toHonor', '敬称', HONOR, { group: '見積先' }),
    F.text('fromName', '発行者', { required: true, group: '発行者', placeholder: '株式会社セビョク' }),
    F.area('fromAddr', '住所', { group: '発行者' }),
    F.text('fromTel', '電話番号', { group: '発行者' }),
    F.text('regNo', '登録番号', { group: '発行者', placeholder: 'T1234567890123' }),
    F.text('contact', '担当者', { group: '発行者' }),
    F.items('items', '明細', ITEM_COLS, { required: true, group: '明細', emptyRows: 5, hint: '税率は空欄なら10%' }),
    F.text('delivery', '納期', { group: '条件', placeholder: 'ご発注後 約6週間' }),
    F.text('place', '納品場所', { group: '条件', placeholder: '貴社指定場所' }),
    F.text('payTerms', 'お支払条件', { group: '条件', placeholder: '月末締め翌月末払い' }),
    F.area('notes', '備考', { group: '条件' }),
  ],
  build(ctx) {
    const t = jpTotals(ctx.items('items'));
    return [
      title('御 見 積 書'),
      slipHead(ctx, { meta: [['見積番号', 'quoteNo'], ['見積日', 'date']], lead: '下記のとおりお見積り申し上げます。', rows: [['件名', 'subject'], ['有効期限', 'validUntil']], contact: true }),
      amountBox('お見積金額(税込)', t.total),
      itemsTable(ctx, 'items', 'items', { fill: true, foot: totalsFootJp(t), extra: [amountCol] }),
      ...(t.net8 > 0 ? [note(ctx, 'reduced', '※は軽減税率(8%)対象品目です。')] : []),
      termsForm(ctx, [[['納期', val(ctx, 'delivery')], ['納品場所', val(ctx, 'place')]], [['お支払条件', val(ctx, 'payTerms')]]], 'notes'),
    ];
  },
  validate(v) {
    const issues = commonIssues(v).filter((i) => i.level === 'error' || i.field !== 'regNo');
    if (trim(v.date) && trim(v.validUntil) && trim(v.validUntil) < trim(v.date)) issues.push({ level: 'error', field: 'validUntil', message: '有効期限が見積日より前になっています' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 3. 議事録
 * ══════════════════════════════════════════════ */

export const jpMeetingMinutes: TemplateDef = {
  id: 'jp-meeting-minutes',
  name: '議事録',
  category: 'work',
  layout: 'form',
  parts: ['会議名、日時、場所、出席者', '議題', '議事内容', '決定事項', '担当と期限つきToDo', '次回予定'],
  country: 'JP',
  locale: 'ja',
  summary: '会議名、日時、出席者、議題、議事内容、決定事項、担当と期限つきのToDoを1枚にまとめる議事録',
  about: ['出席者を読点で区切ると人数を自動で数えます', '議事内容と決定事項を分けて、決まったことだけすぐ探せる', 'ToDoごとに担当と期限を表に', '担当が空いているToDoをお知らせ'],
  text: {
    ko: {
      name: '議事録 (회의록)',
      summary: '회의명, 일시, 참석자, 의제, 논의 내용, 결정 사항, 담당과 기한이 있는 ToDo를 한 장에 정리하는 일본어 회의록',
      about: ['참석자를 쉼표로 적으면 인원을 자동으로 세요', '논의와 결정을 나눠 결정만 빠르게 찾게', 'ToDo마다 담당과 기한을 표로', '담당이 빠진 ToDo를 알려 줘요'],
    },
    en: {
      name: 'Meeting Minutes (Japan)',
      summary: 'Japanese minutes with attendees, agenda, discussion, decisions, and to-dos with owners and due dates',
      about: ['Counts attendees automatically', 'Keeps discussion and decisions apart', 'To-dos with owner and due date', 'Flags to-dos without an owner'],
    },
  },
  risk: 'low',
  fields: [
    F.text('titleText', '会議名', { required: true, group: '会議情報', placeholder: '1月リリース定例' }),
    F.text('when', '日時', { required: true, group: '会議情報', placeholder: '2026年12月22日(火) 10:00〜11:00' }),
    F.text('where', '場所', { group: '会議情報', placeholder: '本社3F 会議室B / Zoom' }),
    F.text('attendees', '出席者', { required: true, group: '会議情報', placeholder: '山田、佐藤、キム、鈴木' }),
    F.text('absent', '欠席者', { group: '会議情報' }),
    F.text('noteTaker', '記録者', { group: '会議情報' }),
    F.area('agenda', '議題', { required: true, group: '内容' }),
    F.area('discussion', '議事内容', { group: '内容' }),
    F.area('decisions', '決定事項', { group: '内容' }),
    F.items('todos', 'ToDo', [col('task', '内容', 'text', { width: 56, required: true }), col('owner', '担当', 'text', { width: 20, align: 'center' }), col('due', '期限', 'date', { width: 24 })], { group: '今後の対応', emptyRows: 3 }),
    F.text('nextMeeting', '次回予定', { group: '今後の対応' }),
  ],
  build(ctx) {
    const people = ctx.s('attendees').split(/[、,，\n]/).map((x) => x.trim()).filter(Boolean).length;
    return [
      title('議 事 録'),
      kvRows('meta', [
        ['会議名', val(ctx, 'titleText')],
        ['日時', val(ctx, 'when')],
        ['場所', val(ctx, 'where')],
        ['記録者', val(ctx, 'noteTaker')],
        ['出席者', people ? [{ text: `${ctx.s('attendees')} (計${people}名)`, field: 'attendees' }] : val(ctx, 'attendees')],
        ['欠席者', ctx.has('absent') ? val(ctx, 'absent') : people ? [{ text: 'なし' }] : val(ctx, 'absent')],
      ]),
      form('body', [
        formGroup('', [
          [bodyCell(ctx, '議題', 'agenda', 20, '1.')],
          [bodyCell(ctx, '議事内容', 'discussion', 44)],
          [bodyCell(ctx, '決定事項', 'decisions', 24, '1.')],
        ]),
      ]),
      itemsTable(ctx, 'todos', 'todos', { numbered: true }),
      kvRows('next', [['次回予定', val(ctx, 'nextMeeting')]], 1),
      note(ctx, 'confirm', '内容に誤りがあれば、2営業日以内に記録者までご連絡ください。'),
    ];
  },
  validate(v) {
    return rowsOf(v, 'todos').flatMap((r, i): Issue[] => (trim(r.task) && !trim(r.owner) ? [{ level: 'warning', field: 'todos', message: `ToDo ${i + 1}行目: 担当が空いています` }] : []));
  },
};

/* ══════════════════════════════════════════════
 * 4. 週報
 * ══════════════════════════════════════════════ */

export const jpWeeklyReport: TemplateDef = {
  id: 'jp-weekly-report',
  retired: true,
  name: '週報',
  category: 'work',
  country: 'JP',
  locale: 'ja',
  summary: '今週の業務と進捗、来週の予定、課題と懸案事項を1枚にまとめる週報。上長の確認印欄つき',
  about: ['業務ごとの進捗率の平均と完了件数を自動計算', '来週の予定に期限を付けて次の報告でそのまま比較', '担当、課長、部長の確認印欄', '進捗率が0〜100から外れるとお知らせ'],
  text: {
    ko: {
      name: '週報 (주간 보고서)',
      summary: '이번 주 업무와 진척, 다음 주 계획, 과제와 우려 사항을 한 장에 정리하는 일본어 주간 보고서. 결재란 포함',
      about: ['업무별 진척률 평균과 완료 건수를 자동 계산', '다음 주 계획에 기한을 붙여 다음 보고 때 비교', '담당, 과장, 부장 확인 도장란', '진척률이 0~100을 벗어나면 알려 줘요'],
    },
    en: {
      name: 'Weekly Report (Japan)',
      summary: 'Japanese weekly report with progress, next week, issues and an approval stamp box',
      about: ['Average progress and completed count', 'Next-week plan with due dates', 'Approval boxes for manager stamps', 'Flags progress outside 0 to 100'],
    },
  },
  risk: 'low',
  fields: [
    F.text('name', '氏名', { required: true, group: '基本情報' }),
    F.text('dept', '所属', { group: '基本情報', placeholder: '開発部 第一課' }),
    F.text('period', '対象期間', { required: true, group: '基本情報', placeholder: '2026年12月15日〜12月19日' }),
    F.items('done', '今週の業務', [col('task', '業務', 'text', { width: 34, required: true }), col('result', '結果', 'text', { width: 50 }), col('progress', '進捗(%)', 'number', { width: 16, align: 'center' })], { required: true, group: '今週', emptyRows: 4 }),
    F.items('plan', '来週の予定', [col('task', '予定業務', 'text', { width: 54, required: true }), col('due', '期限', 'date', { width: 22 }), col('note', '備考', 'text', { width: 24 })], { group: '来週', emptyRows: 3 }),
    F.area('issues', '課題と懸案事項', { group: 'その他' }),
    F.area('remarks', '所感', { group: 'その他' }),
  ],
  build(ctx) {
    const done = ctx.items('done');
    const ps = done.map((r) => parseNumber(r.progress)).filter((n) => Number.isFinite(n));
    const avg = ps.length ? Math.round(ps.reduce((a, b) => a + b, 0) / ps.length) : NaN;
    const finished = ps.filter((n) => n >= 100).length;
    return [
      title('週 報'),
      approval(['担当', '課長', '部長']),
      kvRows('meta', [
        ['氏名', val(ctx, 'name')],
        ['所属', val(ctx, 'dept')],
        ['対象期間', val(ctx, 'period')],
        ['進捗', Number.isFinite(avg) ? [{ text: `${done.length}件中 ${finished}件完了、平均 ${avg}%`, bold: true }] : [{ text: '[自動計算]', placeholder: true }]],
      ]),
      section('h-1', '1. 今週の業務'),
      itemsTable(ctx, 'done', 'done', { numbered: true }),
      section('h-2', '2. 来週の予定'),
      itemsTable(ctx, 'plan', 'plan', { numbered: true }),
      section('h-3', '3. 課題と懸案事項'),
      listOr(ctx, 'issues', 'issues'),
      ...(ctx.has('remarks') ? [section('h-4', '4. 所感'), textOf(ctx, 'remarks', 'remarks')] : []),
    ];
  },
  validate(v) {
    return rowsOf(v, 'done').flatMap((r, i): Issue[] => {
      const n = parseNumber(r.progress);
      return Number.isFinite(n) && (n < 0 || n > 100) ? [{ level: 'warning', field: 'done', message: `${i + 1}行目: 進捗は0〜100で入力してください` }] : [];
    });
  },
};

/* ══════════════════════════════════════════════
 * 5. 秘密保持契約書
 * ══════════════════════════════════════════════ */

export const jpNda: TemplateDef = {
  id: 'jp-nda',
  retired: true,
  name: '秘密保持契約書',
  category: 'hr',
  country: 'JP',
  locale: 'ja',
  summary: '甲乙の相互型NDA。秘密情報の定義と例外、目的外使用の禁止、返還と廃棄、有効期間、準拠法と合意管轄まで全13条',
  about: ['甲乙どちらも開示し合う相互型', '契約期間と終了後の存続期間を分けて設定', '準拠法は日本法、合意管轄の地方裁判所を指定', '署名押印欄つき。締結前に専門家の確認をおすすめします'],
  text: {
    ko: {
      name: '秘密保持契約書 (비밀유지계약서)',
      summary: '일본 거래처와 쓰는 갑을 상호 비밀유지계약서. 정의와 예외, 목적 외 사용 금지, 반환과 폐기, 유효기간, 준거법과 합의관할까지 13개 조',
      about: ['갑을 모두 정보를 주고받는 상호형', '계약 기간과 종료 후 존속 기간을 따로 정해요', '준거법은 일본법, 합의관할 지방재판소를 지정', '기명날인란 포함. 체결 전 전문가 검토를 권장해요'],
    },
    en: {
      name: 'Mutual NDA (Japan)',
      summary: 'Japanese mutual NDA with 13 articles, Japanese governing law and an agreed district court',
      about: ['Mutual disclosure between Party A and B', 'Separate term and survival period', 'Japanese law with an exclusive district court', 'Name and seal blocks. Have a lawyer review before signing'],
    },
  },
  risk: 'high',
  fields: [
    F.date('date', '締結日', { required: true, group: '契約情報' }),
    F.text('partyA', '甲(名称)', { required: true, group: '当事者', placeholder: '株式会社セビョク' }),
    F.text('partyAAddr', '甲の住所', { group: '当事者' }),
    F.text('partyARep', '甲の代表者', { group: '当事者', placeholder: '代表取締役 山田太郎' }),
    F.text('partyB', '乙(名称)', { required: true, group: '当事者', placeholder: '株式会社ひかりデザイン' }),
    F.text('partyBAddr', '乙の住所', { group: '当事者' }),
    F.text('partyBRep', '乙の代表者', { group: '当事者', placeholder: '代表取締役 佐藤花子' }),
    F.area('purpose', '目的', { required: true, group: '契約内容', placeholder: 'Webサイト共同開発の検討' }),
    F.num('term', '有効期間(年)', { group: '契約内容', default: '1' }),
    F.num('survival', '終了後の存続期間(年)', { group: '契約内容', default: '3' }),
    F.text('court', '合意管轄裁判所', { group: '契約内容', default: '東京地方裁判所' }),
  ],
  build(ctx) {
    const art = (n: number, h: string, body: string | string[]): Block[] => [
      clause(`a-${n}`, `第${n}条(${h})`),
      Array.isArray(body) ? bullets(ctx, `a-${n}-b`, body, true) : para(ctx, `a-${n}-b`, body),
    ];
    return [
      title('秘密保持契約書'),
      para(ctx, 'intro', '{{partyA|甲}}(以下「甲」という。)と{{partyB|乙}}(以下「乙」という。)は、{{purpose}}(以下「本目的」という。)に関して相互に開示する秘密情報の取扱いについて、次のとおり契約(以下「本契約」という。)を締結する。'),
      ...art(1, '秘密情報', '本契約において「秘密情報」とは、本目的のために甲又は乙(以下「開示者」という。)が相手方(以下「受領者」という。)に開示する技術上、営業上その他一切の情報であって、開示の際に秘密である旨を明示したもの、又はその性質上秘密として扱うべきことが合理的に明らかなものをいう。'),
      ...art(2, '例外', ['開示を受けた時点で既に公知であったもの', '開示を受けた後、受領者の責によらず公知となったもの', '開示を受ける前から受領者が正当に保有していたもの', '正当な権限を有する第三者から秘密保持義務を負うことなく取得したもの', '秘密情報によらず受領者が独自に開発したもの']),
      ...art(3, '秘密保持', '受領者は、秘密情報を善良なる管理者の注意をもって管理し、開示者の事前の書面による承諾なく第三者に開示又は漏えいしてはならない。ただし、本目的のために必要な範囲で、本契約と同等の義務を負う自己の役員、従業員及び専門家に開示する場合はこの限りでない。'),
      ...art(4, '目的外使用の禁止', '受領者は、秘密情報を本目的以外に使用してはならない。'),
      ...art(5, '複製', '受領者は、本目的のために必要な範囲を超えて秘密情報を複製してはならない。複製物も秘密情報として扱う。'),
      ...art(6, '法令による開示', '受領者は、法令又は裁判所若しくは行政機関の命令により秘密情報の開示を求められた場合、法令上許される範囲で速やかに開示者に通知し、必要最小限の範囲でのみ開示するものとする。'),
      ...art(7, '返還及び廃棄', '受領者は、本契約が終了したとき又は開示者から請求を受けたときは、開示者の指示に従い、秘密情報及びその複製物を速やかに返還又は廃棄する。'),
      ...art(8, '権利の帰属', '秘密情報に関する一切の権利は開示者に帰属し、本契約は受領者に対して特許権、著作権その他の権利を許諾するものではない。'),
      ...art(9, '損害賠償', '甲又は乙が本契約に違反して相手方に損害を与えたときは、その損害を賠償する責任を負う。'),
      ...art(10, '有効期間', '本契約の有効期間は締結日から{{term|1}}年間とする。ただし、第3条から第9条の規定は、本契約終了後も{{survival|3}}年間効力を有する。'),
      ...art(11, '反社会的勢力の排除', '甲及び乙は、自己が暴力団その他の反社会的勢力に該当せず、今後も関係を持たないことを表明し保証する。相手方がこれに違反した場合、何らの催告を要せず本契約を解除できる。'),
      ...art(12, '準拠法及び合意管轄', '本契約は日本法に準拠する。本契約に関する一切の紛争は、{{court|東京地方裁判所}}を第一審の専属的合意管轄裁判所とする。'),
      ...art(13, '協議', '本契約に定めのない事項又は解釈に疑義が生じた事項については、甲乙誠実に協議して解決する。'),
      para(ctx, 'witness', '本契約の成立を証するため、本書2通を作成し、甲乙記名押印のうえ各1通を保有する。'),
      signature(ctx, 'date', [
        { title: '甲', lines: [['住所', 'partyAAddr'], ['名称', 'partyA'], ['代表者', 'partyARep']] },
        { title: '乙', lines: [['住所', 'partyBAddr'], ['名称', 'partyB'], ['代表者', 'partyBRep']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const t = parseNumber(String(v.term ?? ''));
    if (Number.isFinite(t) && (t <= 0 || t > 10)) issues.push({ level: 'warning', field: 'term', message: '有効期間は通常1〜5年です' });
    const s = parseNumber(String(v.survival ?? ''));
    if (Number.isFinite(s) && s > 10) issues.push({ level: 'warning', field: 'survival', message: '存続期間が長すぎると無効とされるおそれがあります' });
    return issues;
  },
};

export const JP = [jpInvoice, jpQuotation, jpMeetingMinutes, jpWeeklyReport, jpNda];

/* ── 예시 값(가상 회사와 인물) ───────────────────── */

export const JP_SAMPLES: Record<string, Values> = {
  'jp-invoice': {
    invoiceNo: 'INV-2026-0142', date: '2026-12-22', dueDate: '2027-01-31', subject: '12月分 Webサイト制作費',
    toName: '株式会社ひかりデザイン', toHonor: '御中',
    fromName: '株式会社セビョク', fromAddr: '〒150-0002\n東京都渋谷区渋谷2-1-1 渋谷ビル5F', fromTel: '03-1234-5678', regNo: 'T1234567890123',
    items: [
      { desc: 'トップページ デザイン', qty: '1', unit: '式', price: '180000', rate: '10' },
      { desc: '下層ページ コーディング', qty: '8', unit: 'P', price: '25000', rate: '10' },
      { desc: '打合せ用 お弁当', qty: '6', unit: '個', price: '1200', rate: '8' },
    ],
    bank: 'みずほ銀行 渋谷支店 普通 1234567\n口座名義 カ)セビョク',
    notes: '恐れ入りますが、振込手数料はご負担ください。',
  },
  'jp-quotation': {
    quoteNo: 'Q-2026-0088', date: '2026-12-22', validUntil: '2027-01-21', subject: 'コーポレートサイト リニューアル',
    toName: '株式会社ひかりデザイン', toHonor: '御中',
    fromName: '株式会社セビョク', fromAddr: '〒150-0002 東京都渋谷区渋谷2-1-1', fromTel: '03-1234-5678', regNo: 'T1234567890123', contact: 'キム',
    items: [
      { desc: '要件定義、設計', qty: '1', unit: '式', price: '300000' },
      { desc: 'デザイン(10ページ)', qty: '10', unit: 'P', price: '30000' },
      { desc: 'フロントエンド実装', qty: '1', unit: '式', price: '450000' },
    ],
    delivery: 'ご発注後 約6週間', place: '貴社指定場所', payTerms: '月末締め翌月末払い',
    notes: '原稿と写真素材は貴社よりご支給いただく前提のお見積です。',
  },
  'jp-meeting-minutes': {
    titleText: '1月リリース定例', when: '2026年12月22日(火) 10:00〜11:00', where: '本社3F 会議室B / Zoom', attendees: '山田、佐藤、キム、鈴木', noteTaker: 'キム',
    agenda: 'リリース日の確定\n料金プラン\n告知の進め方',
    discussion: '決済テストが1月第2週に終わるため、1月20日のリリースは可能\nまずは利用券3種で始め、サブスクはリリース後に検討',
    decisions: '2027年1月20日に正式リリース\n利用券は1枚、5枚、20枚の3種',
    todos: [
      { task: '告知文とクーポンメールの作成', owner: '鈴木', due: '2027-01-05' },
      { task: '決済テスト結果の報告', owner: 'キム', due: '2027-01-09' },
    ],
    nextMeeting: '2027年1月5日(火) 10:00',
  },
  'jp-weekly-report': {
    name: 'キム ミンジュン', dept: '開発部 第一課', period: '2026年12月15日〜12月19日',
    done: [
      { task: '決済連携', result: 'サンドボックス決済とWebhook完了', progress: '100' },
      { task: 'プレビューのページ分割', result: '改ページ表示を実装', progress: '80' },
      { task: 'テンプレート改善', result: '人事系テンプレートを作り直し', progress: '60' },
    ],
    plan: [
      { task: '残りテンプレートの仕上げ', due: '2026-12-31', note: '' },
      { task: '決済後の自動ダウンロード', due: '2026-12-26', note: '鈴木さんと分担' },
    ],
    issues: 'テスト決済が本番DBに記録されるため、テスト専用アカウントが必要',
  },
  'jp-nda': {
    date: '2026-12-22',
    partyA: '株式会社セビョク', partyAAddr: '東京都渋谷区渋谷2-1-1', partyARep: '代表取締役 山田太郎',
    partyB: '株式会社ひかりデザイン', partyBAddr: '大阪府大阪市北区梅田1-2-3', partyBRep: '代表取締役 佐藤花子',
    purpose: 'Webサイト共同開発の検討', term: '1', survival: '3', court: '東京地方裁判所',
  },
};
