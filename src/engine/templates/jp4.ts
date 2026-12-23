/**
 * 일본 양식 4차(4종). 2026-12 내려받기 순위 조사에서 수요가 큰데 빠져 있던 양식(docs/TEMPLATES.md 7절).
 * 문서와 기본 설명은 일본어(text.ko에 한국어, text.en에 영어 설명).
 */
import type { Block, GridCell, GridRow, Inline, Issue, ItemRow, TemplateDef, Values } from '../types';
import { formatDecimal, parseDate, parseNumber } from '../format';
import { localePack } from '../locale';
import { F, approval, bullets, callout, clause, col, form, formGroup, kvRows, lines, note, pageBreak, para, signature, splitLines, table, title, type Pair } from './kit';
import { yen } from './jp';
import { dateOrder, jpLaborConditions, laborGroups } from './jp2';
import { addMonths } from './kr2';
import { repayPlan } from './kr3';

type Ctx = Parameters<TemplateDef['build']>[0];
const trim = (s: unknown) => String(s ?? '').trim();
const num = (s: unknown) => {
  const n = parseNumber(String(s ?? ''));
  return Number.isFinite(n) ? n : 0;
};
const val = (ctx: Ctx, id: string, label?: string): Inline[] => [ctx.v(id, label)];
const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => trim(x)));
const when = <T>(ok: unknown, ...x: T[]): T[] => (ok ? x : []);

/** 第N条 작성기 */
const articleOf = (ctx: Ctx) => {
  let n = 0;
  return (h: string, body: string | string[]): Block[] => {
    n += 1;
    return [clause(`a-${n}`, `第${n}条(${h})`), Array.isArray(body) ? bullets(ctx, `a-${n}-b`, body, true) : para(ctx, `a-${n}-b`, body)];
  };
};

/* ══════════════════════════════════════════════
 * 1. 金銭借用書
 * ══════════════════════════════════════════════ */

/** 이자제한법 제1조 상한(연 %) */
export const jpMaxRate = (n: number) => (n < 100_000 ? 20 : n < 1_000_000 ? 18 : 15);
/** 이자제한법 제4조 지연손해금 상한. 이자 상한의 1.46배 */
export const jpMaxLate = (n: number) => Math.round(jpMaxRate(n) * 146) / 100;
/** 소비대차 계약서(제1호의3 문서) 인지세. 1만엔 미만은 비과세 */
export function jpLoanStamp(n: number): number {
  if (n < 10_000) return 0;
  const steps: Array<[number, number]> = [[100_000, 200], [500_000, 400], [1_000_000, 1_000], [5_000_000, 2_000], [10_000_000, 10_000], [50_000_000, 20_000], [100_000_000, 60_000]];
  return steps.find(([max]) => n <= max)?.[1] ?? 100_000;
}

export const jpLoan: TemplateDef = {
  id: 'jp-loan-note',
  name: '金銭借用書',
  category: 'trade',
  country: 'JP',
  locale: 'ja',
  layout: 'contract',
  parts: ['貸主と借用金額', '利息、返済方法、遅延損害金', '返済予定表', '期限の利益の喪失', '借主と連帯保証人の署名押印', '収入印紙の案内'],
  summary: '借用金額、利息、返済方法、遅延損害金をまとめた金銭借用書。分割なら返済予定表を自動計算し、収入印紙の額も案内',
  about: ['分割返済の回数から、元金と利息の返済予定表を自動計算', '利息制限法の上限(元本により年20%、18%、15%)と遅延損害金の上限を超えるとお知らせ', '借用金額に応じた収入印紙の額を案内', '連帯保証人と期限の利益の喪失条項つき'],
  text: {
    ko: { name: '金銭借用書 (금전 차용증)', summary: '빌린 금액, 이자, 상환 방법, 지연손해금을 정리한 일본식 차용증. 분할이면 상환표를 자동 계산하고 수입인지 금액도 안내', about: ['분할 횟수로 원금과 이자 상환표를 자동 계산해요', '이자제한법 상한(원금에 따라 연 20%, 18%, 15%)과 지연손해금 상한을 넘으면 알려 줘요', '빌린 금액에 맞는 수입인지 금액을 안내해요', '연대보증인과 기한이익 상실 조항이 있어요'] },
    en: { name: 'Loan Note (Japan)', summary: 'Japanese IOU with amount, interest, repayment, late damages, a calculated installment schedule and revenue stamp guidance', about: ['Calculates the installment schedule', 'Warns above the Interest Rate Restriction Act limits (20, 18 or 15% by principal)', 'Shows the revenue stamp amount for the loan', 'Joint guarantor and acceleration clause'] },
  },
  risk: 'high',
  company: {},
  fields: [
    F.money('amount', '借用金額', { required: true, group: '借用' }),
    F.date('loanDate', '借用日', { required: true, group: '借用' }),
    F.text('purpose', '使いみち', { group: '借用', placeholder: '引越し費用' }),
    F.num('rate', '利息(年%)', { group: '利息と返済', hint: '無利息なら空欄' }),
    F.select('plan', '返済方法', [['split', '毎月分割'], ['once', '期日に一括']], { group: '利息と返済' }),
    F.num('count', '分割回数', { group: '利息と返済', default: '12', showIf: (v) => (v.plan ?? 'split') === 'split' }),
    F.date('firstDate', '初回返済日', { group: '利息と返済', showIf: (v) => (v.plan ?? 'split') === 'split' }),
    F.date('dueDate', '返済期日', { group: '利息と返済', showIf: (v) => v.plan === 'once' }),
    F.text('account', '返済口座', { group: '利息と返済', placeholder: 'みずほ銀行 渋谷支店 普通 1234567 ヤマダ タロウ' }),
    F.num('lateRate', '遅延損害金(年%)', { group: '利息と返済', placeholder: '10' }),
    F.text('lender', '貸主 氏名', { required: true, group: '貸主' }),
    F.text('borrower', '借主 氏名', { required: true, group: '借主' }),
    F.text('borrowerAddr', '借主 住所', { required: true, group: '借主' }),
    F.text('borrowerTel', '借主 電話番号', { group: '借主' }),
    F.text('surety', '連帯保証人 氏名', { group: '連帯保証人', hint: 'いなければ空欄' }),
    F.text('suretyAddr', '連帯保証人 住所', { group: '連帯保証人', showIf: (v) => !!trim(v.surety) }),
    F.text('suretyTel', '連帯保証人 電話番号', { group: '連帯保証人', showIf: (v) => !!trim(v.surety) }),
  ],
  build(ctx) {
    const v = ctx.values;
    const amount = num(v.amount);
    const rate = num(v.rate);
    const split = (v.plan ?? 'split') === 'split';
    const count = Math.max(1, Math.min(60, Math.floor(num(v.count) || 12)));
    const plan = split && amount > 0 ? repayPlan(amount, rate, count, parseDate(trim(v.firstDate)) ?? '') : [];
    const sum = (k: 'principal' | 'interest') => plan.reduce((a, r) => a + r[k], 0);
    const surety = ctx.has('surety');
    const stamp = jpLoanStamp(amount);
    const cell = localePack('ja').cellDate;
    const terms = [
      rate > 0 || !ctx.has('amount') ? `利息は年{{rate|利率}}%とし、${split ? '別紙の返済予定表のとおり元金とともに支払います。' : '元金とともに返済期日に支払います。'}` : '利息はつけないものとします。',
      split ? `元金は{{firstDate|初回返済日}}を初回とし、毎月1回、全${count}回に分割して返済します。` : '元金は{{dueDate|返済期日}}までに一括して返済します。',
      `返済は{{account|返済口座}}に振り込む方法で行い、振込手数料は借主が負担します。`,
      '期限前に全部又は一部を返済することができます。',
      ...when(num(v.lateRate) > 0, '返済を怠ったときは、残元金に対し、支払期日の翌日から完済の日まで年{{lateRate}}%の割合による遅延損害金を支払います。'),
      `借主が${split ? '分割金の支払を2回以上怠ったとき、又は' : ''}差押え、破産手続開始の申立てその他信用状態が著しく悪化したときは、貸主の請求により期限の利益を失い、残額を直ちに返済します。`,
      ...when(surety, '連帯保証人は、本書による借主の一切の債務について保証し、借主と連帯して履行する責任を負います。'),
    ];
    const person = (t: string, id: string) => ({ title: t, lines: [['住所', `${id}Addr`], ['氏名', id], ['電話番号', `${id}Tel`]] as Array<[string, string]> });
    return [
      title('金銭借用書'),
      para(ctx, 'to', '{{lender|貸主 氏名}} 様'),
      callout('amount', '借用金額', amount > 0 ? [{ text: `金 ${amount.toLocaleString('ja-JP')}円也`, bold: true, field: 'amount' }] : [{ ...ctx.v('amount', '借用金額'), bold: true }]),
      para(ctx, 'lead', `私は、上記の金額を{{loanDate|借用日}}に${ctx.has('purpose') ? '{{purpose}}として' : ''}確かに借用し、受領しました。次のとおり返済することを約束します。`),
      bullets(ctx, 'terms', terms, true),
      para(ctx, 'date', '{{loanDate|借用日}}'),
      signature(ctx, null, [person('借主', 'borrower'), ...when(surety, person('連帯保証人', 'surety'))]),
      note(ctx, 'stamp', amount > 0 ? (stamp ? `※ 紙で作成する場合は${yen(stamp)}の収入印紙を貼り、消印してください(印紙税法 第1号文書)。` : '※ 借用金額が1万円未満のため、収入印紙は不要です。') : '※ 紙で作成する場合は、借用金額に応じた収入印紙を貼り、消印してください。'),
      ...(plan.length
        ? [
            pageBreak('plan-p'),
            clause('plan-h', '別紙 返済予定表'),
            table(
              'plan',
              ['回', '返済日', '元金', '利息', '返済額', '残元金'],
              plan.map((r) => [String(r.no), r.date ? cell(r.date) : '', yen(r.principal), yen(r.interest), yen(r.principal + r.interest), yen(r.left)]),
              { widths: [8, 20, 18, 16, 18, 20], align: ['center', 'center', 'right', 'right', 'right', 'right'], foot: [{ label: '返済総額', at: 4, value: [{ text: yen(sum('principal') + sum('interest')), bold: true }] }] }
            ),
          ]
        : []),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const n = num(v.amount);
    if (n > 0 && num(v.rate) > jpMaxRate(n)) issues.push({ level: 'warning', field: 'rate', message: `利息制限法の上限(この金額では年${jpMaxRate(n)}%)を超えています。超える部分は無効です` });
    if (n > 0 && num(v.lateRate) > jpMaxLate(n)) issues.push({ level: 'warning', field: 'lateRate', message: `遅延損害金の上限(この金額では年${jpMaxLate(n)}%)を超えています。超える部分は無効です` });
    if ((v.plan ?? 'split') === 'split' && !trim(v.firstDate)) issues.push({ level: 'warning', field: 'firstDate', message: '初回返済日を入れると返済予定表に日付が入ります' });
    if (v.plan === 'once') {
      if (!trim(v.dueDate)) issues.push({ level: 'error', field: 'dueDate', message: '返済期日を入れてください' });
      issues.push(...dateOrder(v, 'loanDate', 'dueDate', '返済期日が借用日より前になっています'));
    }
    if (trim(v.surety)) issues.push({ level: 'info', field: 'surety', message: '事業のための借入れを個人が保証する場合は、原則として事前に公正証書が必要です(民法465条の6)' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 2. 出勤簿
 * ══════════════════════════════════════════════ */

const WEEK = ['日', '月', '火', '水', '木', '金', '土'];
/** "9:00", "9時30分", "0900" → 분 */
export function minutesOf(raw: string): number {
  const s = trim(raw);
  const m = /^(\d{1,2})\s*[:時]\s*(\d{1,2})?/.exec(s) ?? /^(\d{1,2})(\d{2})$/.exec(s);
  if (!m) return NaN;
  const h = Number(m[1]);
  const mm = Number(m[2] ?? 0);
  return h <= 29 && mm < 60 ? h * 60 + mm : NaN;
}
/** 실근무 시간(분). 퇴근이 출근보다 이르면 다음 날로 본다 */
export function workMinutes(start: string, end: string, rest: string): number {
  const a = minutesOf(start);
  let b = minutesOf(end);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  if (b < a) b += 1440;
  return Math.max(0, b - a - num(rest));
}
const hourText = (m: number) => (m > 0 ? formatDecimal(Math.round((m / 60) * 100) / 100) : '');

interface Day { no: number; week: number; off: boolean; start: string; end: string; rest: string; note: string; work: number; over: number }

/** 한 달 치 줄. 예외로 적은 날이 소정 시간보다 우선한다 */
export function attendanceDays(v: Values): Day[] {
  const y = Math.floor(num(v.year));
  const m = Math.floor(num(v.month));
  const known = y >= 2000 && y <= 2100 && m >= 1 && m <= 12;
  const size = known ? new Date(Date.UTC(y, m, 0)).getUTCDate() : 31;
  const byDay = new Map(rowsOf(v, 'days').map((r) => [Math.floor(num(r.day)), r]));
  const closed = v.closed === 'sun' ? [0] : v.closed === 'none' ? [] : [0, 6];
  return Array.from({ length: size }, (_, i) => {
    const no = i + 1;
    const week = known ? new Date(Date.UTC(y, m - 1, no)).getUTCDay() : -1;
    const off = closed.includes(week);
    const own = byDay.get(no);
    const auto = !own && known && v.fill === 'auto' && !off;
    const start = own ? trim(own.start) : auto ? trim(v.start) : '';
    const end = own ? trim(own.end) : auto ? trim(v.end) : '';
    const rest = own ? trim(own.rest) || (start && end ? trim(v.rest) : '') : auto ? trim(v.rest) : '';
    const work = workMinutes(start, end, rest);
    return { no, week, off, start, end, rest, note: own ? trim(own.note) : '', work, over: Math.max(0, work - 480) };
  });
}

export const jpAttendance: TemplateDef = {
  id: 'jp-attendance-sheet',
  name: '出勤簿',
  category: 'hr',
  country: 'JP',
  locale: 'ja',
  layout: 'form',
  parts: ['承認欄', '対象月、氏名、所属', '日ごとの始業、終業、休憩、実働時間', '出勤日数、有給休暇、実働時間の合計'],
  summary: '年月を入れるだけで日付と曜日が並ぶ1か月分の出勤簿。始業、終業、休憩から実働と8時間超の時間を自動集計',
  about: ['年と月から日付と曜日を自動で作成', '所定時間どおりの日はまとめて入力し、遅刻や休暇の日だけ書き直せます', '実働時間と1日8時間を超えた時間を自動集計', '空のまま印刷して手書き用にも使えます'],
  text: {
    ko: { name: '出勤簿 (출근부)', summary: '연월만 넣으면 날짜와 요일이 채워지는 한 달 치 일본식 출근부. 출퇴근과 휴게 시간으로 실근무와 8시간 초과 시간을 자동 집계', about: ['연도와 월로 날짜와 요일을 자동으로 만들어요', '정해진 시간대로 일한 날은 한 번에 채우고, 지각이나 휴가인 날만 고쳐요', '실근무 시간과 하루 8시간을 넘긴 시간을 합산해요', '빈 채로 인쇄해 손으로 써도 됩니다'] },
    en: { name: 'Attendance Sheet (Japan)', summary: 'One-month Japanese attendance sheet that builds dates and weekdays, then totals hours worked and hours over eight a day', about: ['Builds dates and weekdays from the year and month', 'Fill standard days at once, then change only the exceptions', 'Totals hours worked and hours over eight a day', 'Prints blank for handwriting'] },
  },
  risk: 'low',
  company: { name: 'company' },
  fields: [
    F.num('year', '年', { required: true, group: '基本情報', placeholder: '2026' }),
    F.num('month', '月', { required: true, group: '基本情報', placeholder: '12' }),
    F.text('company', '会社名', { group: '基本情報' }),
    F.text('dept', '所属', { group: '基本情報' }),
    F.text('empNo', '社員番号', { group: '基本情報' }),
    F.text('name', '氏名', { required: true, group: '基本情報' }),
    F.text('start', '所定の始業', { group: '所定時間', default: '9:00' }),
    F.text('end', '所定の終業', { group: '所定時間', default: '18:00' }),
    F.num('rest', '休憩(分)', { group: '所定時間', default: '60' }),
    F.select('closed', '休日', [['weekend', '土曜日と日曜日'], ['sun', '日曜日'], ['none', 'なし(シフト制)']], { group: '所定時間' }),
    F.select('fill', '記入方法', [['blank', '空欄にする(手書き、日ごとに入力)'], ['auto', '休日以外を所定時間で埋める']], { group: '所定時間' }),
    F.items('days', '日ごとの記録', [col('day', '日', 'number', { width: 10, required: true }), col('start', '始業', 'text', { width: 18 }), col('end', '終業', 'text', { width: 18 }), col('rest', '休憩(分)', 'number', { width: 16 }), col('note', '備考', 'text', { width: 38 })], { group: '記録', hint: '所定時間と違う日だけ。有給休暇や祝日は備考に書き、時刻は空欄に' }),
  ],
  build(ctx) {
    const days = attendanceDays(ctx.values);
    const worked = days.filter((d) => d.work > 0);
    const total = worked.reduce((a, d) => a + d.work, 0);
    const over = worked.reduce((a, d) => a + d.over, 0);
    const paid = days.filter((d) => /有給|有休/.test(d.note)).length;
    const c = (text: string, o: Partial<GridCell> = {}): GridCell => ({ runs: [{ text }], align: 'center', small: true, ...o });
    const HEAD = ['日', '曜', '始業', '終業', '休憩(分)', '実働', '8時間超', '備考'];
    const has = worked.length > 0;
    const rows: GridRow[] = [
      { cells: HEAD.map((h) => c(h, { kind: 'head' })), mm: 5.1 },
      ...days.map((d): GridRow => {
        const kind = d.off ? { kind: 'head' as const } : {};
        return { cells: [c(String(d.no), kind), c(d.week < 0 ? '' : WEEK[d.week], kind), c(d.start), c(d.end), c(d.rest), c(hourText(d.work)), c(hourText(d.over)), c(d.note, { align: 'left' })], mm: 5.1 };
      }),
      { cells: [c('合計', { kind: 'head', span: 2 }), c(has ? `出勤 ${worked.length}日` : '出勤    日'), c(has ? `有給 ${paid}日` : '有給    日'), c(''), c(hourText(total)), c(has ? hourText(over) || '0' : ''), c('')], mm: 5.6 },
    ];
    return [
      title('出 勤 簿'),
      approval(['本人', '上長']),
      kvRows('meta', [
        ['対象月', ctx.has('year') && ctx.has('month') ? [{ text: `${num(ctx.values.year)}年`, field: 'year' }, { text: `${num(ctx.values.month)}月`, field: 'month' }] : [{ text: '      年      月', field: 'month' }]],
        ['氏名', val(ctx, 'name')],
        ['会社名', val(ctx, 'company')],
        ['所属', ctx.has('empNo') ? [ctx.v('dept'), { text: ` (${ctx.s('empNo')})`, field: 'empNo' }] : val(ctx, 'dept')],
      ]),
      { id: 'days', type: 'grid', frame: true, dense: true, cols: [6, 6, 12, 12, 11, 10, 11, 32], rows },
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const m = num(v.month);
    if (trim(v.month) && (m < 1 || m > 12)) issues.push({ level: 'error', field: 'month', message: '月は1から12で入れてください' });
    const rows = rowsOf(v, 'days');
    if (rows.some((r) => [r.start, r.end].some((t) => trim(t) && !Number.isFinite(minutesOf(t))))) issues.push({ level: 'warning', field: 'days', message: '時刻は「9:00」の形で入れると実働時間を計算できます' });
    const nos = rows.map((r) => Math.floor(num(r.day)));
    if (nos.some((d, i) => nos.indexOf(d) !== i)) issues.push({ level: 'warning', field: 'days', message: '同じ日が2回入っています' });
    const short = attendanceDays(v).filter((d) => (d.work > 480 && num(d.rest) < 60) || (d.work > 360 && num(d.rest) < 45));
    if (short.length) issues.push({ level: 'warning', field: 'days', message: `休憩が足りない日があります(${short.slice(0, 3).map((d) => `${d.no}日`).join('、')})。6時間を超えると45分、8時間を超えると60分が必要です` });
    issues.push({ level: 'info', message: '出勤簿は労働時間の記録として5年間(当分の間は3年間)保存してください(労働基準法109条、143条)' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 3. 雇用契約書(兼 労働条件通知書)
 * ══════════════════════════════════════════════ */

const LABOR = Object.fromEntries(jpLaborConditions.fields.map((f) => [f.id, f]));
const pick = (...ids: string[]) => ids.map((id) => LABOR[id]);

export const jpEmployment: TemplateDef = {
  id: 'jp-employment-contract',
  name: '雇用契約書(兼 労働条件通知書)',
  category: 'hr',
  country: 'JP',
  locale: 'ja',
  layout: 'form',
  parts: ['雇用主と労働者', '契約期間、更新、試用期間', '就業場所と業務の変更の範囲', '労働時間、休日、休暇', '賃金、昇給、賞与、退職金', '服務と秘密保持', '双方の署名押印'],
  summary: '労働条件通知書を兼ねた雇用契約書。2024年4月改正の明示事項に、試用期間、昇給、賞与、退職金、双方の署名押印まで',
  about: ['労働基準法15条の明示事項と雇用契約の合意を1つの文書に', '就業場所と業務の「変更の範囲」、有期契約の更新上限と無期転換に対応', 'パートと有期の人に必要な昇給、賞与、退職金の有無と相談窓口つき', '試用期間、服務、秘密保持の条項を追加'],
  text: {
    ko: { name: '雇用契約書 (고용계약서)', summary: '근로조건 통지서를 겸하는 일본식 고용계약서. 2024년 4월 개정 명시 사항에 수습, 승급, 상여, 퇴직금, 양쪽 서명 날인까지', about: ['노동기준법 15조 명시 사항과 고용 합의를 한 문서에 담아요', '취업 장소와 업무의 변경 범위, 유기 계약의 갱신 상한과 무기 전환에 대응해요', '파트타임과 유기 계약에 필요한 승급, 상여, 퇴직금 유무와 상담 창구가 있어요', '수습 기간, 복무, 비밀유지 조항을 더했어요'] },
    en: { name: 'Employment Contract (Japan)', summary: 'Japanese employment contract that doubles as the notice of terms, with the April 2024 items, probation, raises, bonus, retirement pay and both signatures', about: ['Combines the Article 15 notice and the employment agreement', 'Scope of change, renewal cap and conversion to an indefinite term', 'Raise, bonus and retirement pay with a contact point, as part-time and fixed-term staff require', 'Adds probation, conduct and confidentiality terms'] },
  },
  risk: 'high',
  company: { name: 'employer', addr: 'employerAddr', ceo: 'employerRep' },
  fields: [
    F.date('date', '締結日', { required: true, group: '基本情報' }),
    F.text('employer', '甲(会社名)', { required: true, group: '基本情報' }),
    F.text('employerAddr', '甲の所在地', { group: '基本情報' }),
    F.text('employerRep', '甲の代表者', { group: '基本情報', placeholder: '代表取締役 山田太郎' }),
    F.text('employee', '乙(労働者氏名)', { required: true, group: '基本情報' }),
    F.text('employeeAddr', '乙の住所', { group: '基本情報' }),
    ...pick('contractType', 'startDate', 'endDate', 'renewal', 'renewCap'),
    F.select('convert', '無期転換', [['no', '今回の更新では対象外'], ['yes', '対象(申込みができる)']], { group: '契約期間', showIf: (v) => v.contractType === '有期', hint: '同じ会社との通算契約期間が5年を超える契約なら対象' }),
    F.text('trial', '試用期間', { group: '契約期間', placeholder: '雇入れ日から3か月(労働条件は同じ)' }),
    ...pick('workplace', 'workplaceScope', 'duties', 'dutiesScope', 'hours', 'breakTime', 'overtime', 'holidays', 'leave', 'wageType', 'wage', 'allowances', 'premium', 'payDay'),
    F.text('raise', '昇給', { group: '賃金', default: '有(会社の業績と勤務成績による)' }),
    F.text('bonus', '賞与', { group: '賃金', default: '有(会社の業績と勤務成績による)' }),
    F.text('severance', '退職金', { group: '賃金', default: '無' }),
    ...pick('retirement', 'insurance'),
    F.text('contact', '相談窓口', { group: 'その他', placeholder: '管理部 総務課 佐藤(内線201)', hint: 'パートと有期の人を雇うときに必要' }),
    F.area('extra', '特約', { group: 'その他', hint: '1行に1件' }),
  ],
  build(ctx) {
    const fixed = ctx.values.contractType === '有期';
    const art = articleOf(ctx);
    return [
      title('雇用契約書', '(兼 労働条件通知書)'),
      para(ctx, 'intro', '{{employer|会社名}}(以下「甲」という。)と{{employee|労働者氏名}}(以下「乙」という。)は、次の労働条件により雇用契約を締結する。'),
      form(
        'conditions',
        laborGroups(
          ctx,
          [['昇給', val(ctx, 'raise')], ['賞与', val(ctx, 'bonus')], ['退職金', val(ctx, 'severance')]],
          [
            ...when(fixed, ['無期転換', [{ text: ctx.values.convert === 'yes' ? '本契約期間中に申し込むことにより、契約期間満了日の翌日から期間の定めのない契約に転換できる(転換後の労働条件は同じ)' : '今回の契約では対象外', field: 'convert' }]] as Pair),
            ['試用期間', ctx.has('trial') || !ctx.has('employee') ? val(ctx, 'trial') : [{ text: 'なし', field: 'trial' }]],
          ],
          when(ctx.has('contact') || !ctx.has('employee'), ['相談窓口', val(ctx, 'contact')] as Pair)
        )
      ),
      ...art('服務', '乙は、甲の就業規則その他の規程及び業務上の指示に従い、誠実に職務を行う。'),
      ...art('秘密保持', '乙は、在職中及び退職後も、業務上知り得た甲及び取引先の秘密情報並びに個人情報を、正当な理由なく第三者に開示し、又は業務以外の目的に使用しない。'),
      ...art('規定のない事項', '本契約に定めのない事項は、甲の就業規則及び労働基準法その他の法令による。'),
      ...(splitLines(ctx.s('extra')).length ? [clause('extra-h', '特約'), lines(ctx, 'extra', 'extra', true)] : []),
      para(ctx, 'witness', '本契約の成立を証するため本書2通を作成し、甲乙記名押印の上、各1通を保有する。'),
      para(ctx, 'date', '{{date|締結日}}'),
      signature(ctx, null, [
        { title: '甲', self: true, lines: [['住所', 'employerAddr'], ['名称', 'employer'], ['代表者', 'employerRep']] },
        { title: '乙', lines: [['住所', 'employeeAddr'], ['氏名', 'employee']] },
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [...(jpLaborConditions.validate?.(v) ?? [])];
    if (v.contractType === '有期' && !trim(v.contact)) issues.push({ level: 'warning', field: 'contact', message: '有期契約やパートの人には、雇用管理の相談窓口を文書で示す必要があります' });
    if (/([7-9]|1\d)\s*(か月|ヶ月|カ月)/.test(trim(v.trial))) issues.push({ level: 'info', field: 'trial', message: '試用期間が長すぎると無効になることがあります。3か月から6か月が一般的です' });
    if (/損害|罰金|違約金/.test(trim(v.extra))) issues.push({ level: 'warning', field: 'extra', message: '退職などに対する違約金や損害賠償額をあらかじめ定めることはできません(労働基準法16条)' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 4. 賃貸借契約書
 * ══════════════════════════════════════════════ */

export const jpLease: TemplateDef = {
  id: 'jp-lease-agreement',
  name: '賃貸借契約書',
  category: 'trade',
  country: 'JP',
  locale: 'ja',
  layout: 'contract',
  summary: '建物の賃貸借契約書。物件と賃料の表に、敷金、修繕、更新、解約、原状回復、連帯保証人の極度額までそろえた普通借家契約',
  about: ['居住用と事業用を選ぶと条文が切り替わります', '個人の連帯保証人に必要な極度額(民法465条の2)を確認', '敷金の返還、原状回復の範囲、設備故障時の賃料減額を民法に合わせて記載', '初期費用(前家賃、敷金、礼金)の合計を自動計算'],
  text: {
    ko: { name: '賃貸借契約書 (임대차계약서)', summary: '일본식 건물 임대차계약서. 물건과 임대료 표에 보증금, 수선, 갱신, 해지, 원상회복, 연대보증인 한도액까지 갖춘 보통 임대차 계약', about: ['주거용과 사업용을 고르면 조문이 바뀌어요', '개인 연대보증인에게 필요한 한도액(민법 465조의2)을 확인해요', '보증금 반환, 원상회복 범위, 설비 고장 때 임대료 감액을 일본 민법에 맞춰 적어요', '초기 비용(첫 임대료, 보증금, 사례금) 합계를 계산해요'] },
    en: { name: 'Building Lease (Japan)', summary: 'Japanese building lease with a property and rent table, deposit, repairs, renewal, termination, restoration and the guarantor cap', about: ['Residential or business wording', 'Checks the maximum guaranteed amount an individual guarantor needs', 'Deposit return, restoration and rent reduction follow the Civil Code', 'Adds up the initial costs'] },
  },
  risk: 'high',
  company: {},
  fields: [
    F.select('use', '使用目的', [['home', '居住用'], ['biz', '事業用']], { group: '物件' }),
    F.text('bizUse', '業種・用途', { group: '物件', placeholder: '事務所', showIf: (v) => v.use === 'biz' }),
    F.text('building', '建物の名称と部屋番号', { required: true, group: '物件', placeholder: 'ひかりハイツ 203号室' }),
    F.text('addr', '所在地', { required: true, group: '物件' }),
    F.text('structure', '構造と間取り', { group: '物件', placeholder: '鉄筋コンクリート造 5階建 2階部分、1LDK' }),
    F.text('area', '床面積', { group: '物件', placeholder: '42.5㎡' }),
    F.text('facilities', '付属設備', { group: '物件', placeholder: 'エアコン1台、給湯器、駐輪場' }),
    F.date('start', '契約開始日', { required: true, group: '期間' }),
    F.date('end', '契約終了日', { required: true, group: '期間' }),
    F.money('rent', '賃料(月額)', { required: true, group: '賃料' }),
    F.money('fee', '共益費(月額)', { group: '賃料' }),
    F.money('deposit', '敷金', { group: '賃料' }),
    F.money('key', '礼金', { group: '賃料' }),
    F.text('payDay', '支払期限', { group: '賃料', default: '翌月分を毎月末日まで' }),
    F.text('account', '振込先', { group: '賃料' }),
    F.money('renewFee', '更新料', { group: '更新と解約', hint: 'なければ空欄' }),
    F.num('noticeMonths', '借主の解約予告(月)', { group: '更新と解約', default: '1' }),
    F.num('lateRate', '遅延損害金(年%)', { group: '更新と解約', placeholder: '14.6' }),
    F.text('lessor', '貸主(甲)', { required: true, group: '貸主' }),
    F.text('lessorAddr', '貸主の住所', { group: '貸主' }),
    F.text('lessee', '借主(乙)', { required: true, group: '借主' }),
    F.text('lesseeAddr', '借主の住所', { group: '借主' }),
    F.text('surety', '連帯保証人(丙)', { group: '連帯保証人', hint: '保証会社を使う場合は空欄にし、特約に書いてください' }),
    F.text('suretyAddr', '連帯保証人の住所', { group: '連帯保証人', showIf: (v) => !!trim(v.surety) }),
    F.money('suretyMax', '極度額', { group: '連帯保証人', hint: '保証人が負う上限額。定めがないと保証は無効です', showIf: (v) => !!trim(v.surety) }),
    F.area('extra', '特約', { group: 'その他', hint: '1行に1件', placeholder: 'ペットの飼育は不可とする。' }),
    F.text('court', '合意管轄裁判所', { group: 'その他', placeholder: '東京地方裁判所' }),
    F.date('date', '締結日', { required: true, group: 'その他' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const biz = v.use === 'biz';
    const surety = ctx.has('surety');
    const first = num(v.rent) + num(v.fee) + num(v.deposit) + num(v.key);
    const art = articleOf(ctx);
    const none = (id: string): Inline[] => (ctx.has(id) || !ctx.has('rent') ? val(ctx, id) : [{ text: 'なし', field: id }]);
    return [
      title('賃貸借契約書'),
      para(ctx, 'intro', `貸主{{lessor|貸主}}(以下「甲」という。)と借主{{lessee|借主}}(以下「乙」という。)は、下記の物件(以下「本物件」という。)について、次のとおり賃貸借契約(以下「本契約」という。)を締結する。`),
      form('terms', [
        formGroup('物件', [
          [['名称', val(ctx, 'building')]],
          [['所在地', val(ctx, 'addr')]],
          [['構造', val(ctx, 'structure')]],
          [['床面積', val(ctx, 'area')], ['使用目的', biz ? [{ text: '事業用 ', field: 'use' }, ctx.v('bizUse')] : [{ text: '居住用', field: 'use' }]]],
          [['付属設備', val(ctx, 'facilities')]],
        ]),
        formGroup('期間', [[['契約期間', [ctx.v('start'), { text: ' から ' }, ctx.v('end'), { text: ' まで' }]]]]),
        formGroup('賃料', [
          [['賃料', [{ ...ctx.v('rent', '賃料'), bold: true }, { text: '(月額)' }]], ['共益費', none('fee')]],
          [['敷金', none('deposit')], ['礼金', none('key')]],
          [['支払期限', val(ctx, 'payDay')]],
          [['振込先', val(ctx, 'account')]],
          ...when(first > 0, [['契約時合計', [{ text: `${yen(first)}(初回の賃料と共益費、敷金、礼金)` }]] as Pair]),
        ]),
      ]),
      ...art('使用目的', biz ? '乙は、本物件を{{bizUse|用途}}として使用し、甲の書面による承諾なく他の目的に使用してはならない。' : '乙は、本物件を自己及び同居人の居住のみを目的として使用しなければならない。'),
      ...art('契約期間及び更新', [
        '契約期間は上記のとおりとし、甲乙の協議により更新することができる。',
        ...when(num(v.renewFee) > 0, '本契約を更新するときは、乙は甲に更新料として{{renewFee}}を支払う。'),
        '甲が更新を拒むときは、期間満了の1年前から6か月前までに乙に通知しなければならず、借地借家法に定める正当の事由を必要とする。',
      ]),
      ...art('賃料等', [
        '乙は、上記の賃料及び共益費を、支払期限までに甲の指定する口座に振り込む方法で支払う。振込手数料は乙の負担とする。',
        '1か月に満たない期間の賃料は、1か月を30日として日割計算する。',
        '賃料が、税その他の負担の増減、経済事情の変動又は近隣の賃料との比較により不相当となったときは、甲乙協議の上、改定することができる。',
        ...when(num(v.lateRate) > 0, '乙が賃料等の支払を怠ったときは、支払期限の翌日から支払済みまで年{{lateRate}}%の割合による遅延損害金を支払う。'),
      ]),
      ...art('敷金', [
        '乙は、本契約から生じる債務の担保として、上記の敷金を甲に預け入れる。敷金には利息をつけない。',
        '乙は、本物件を明け渡すまで、敷金をもって賃料その他の債務と相殺することができない。',
        '甲は、本物件の明渡しを受けた後、未払の債務を差し引いた残額を、その内訳を示して遅滞なく乙に返還する。',
      ]),
      ...art('禁止行為', ['乙は、甲の書面による承諾なく、本物件の転貸、賃借権の譲渡、増改築又は模様替えをしてはならない。', '乙は、騒音、悪臭その他近隣の迷惑となる行為をしてはならない。']),
      ...art('修繕', [
        '甲は、乙が本物件を使用するために必要な修繕を行う。ただし、乙の責めに帰すべき事由により必要となった修繕の費用は、乙が負担する。',
        '乙は、修繕が必要な箇所を発見したときは、速やかに甲に通知する。甲が相当の期間内に修繕しないとき、又は急迫の事情があるときは、乙が自ら修繕することができる。',
        '本物件の一部が乙の責めによらず使用できなくなったときは、使用できない部分の割合に応じて賃料が減額される。',
      ]),
      ...art('契約の解除', '甲は、乙が賃料等の支払を3か月分以上怠ったとき、又は本契約に違反し、相当の期間を定めた催告によっても是正しないときで、当事者間の信頼関係が損なわれたと認められるときは、本契約を解除することができる。'),
      ...art('乙からの解約', '乙は、{{noticeMonths|1}}か月前までに甲に書面で通知することにより、本契約を解約することができる。通知に代えて同じ月数分の賃料を支払い、直ちに解約することもできる。'),
      ...art('明渡し及び原状回復', ['乙は、本契約が終了する日までに本物件を明け渡す。', biz ? '乙は、明渡しの際、乙が設置した造作及び設備を撤去し、本物件を原状に回復する。ただし、通常の使用による損耗及び経年変化の扱いは、特約があるときはこれに従う。' : '乙は、通常の使用による損耗及び経年変化を除き、乙の責めに帰すべき事由による損傷を原状に回復する。']),
      ...art('立入り', '甲は、本物件の防火、構造の保全その他の管理上特に必要があるときは、あらかじめ乙の承諾を得て本物件に立ち入ることができる。火災等の緊急時はこの限りでない。'),
      ...art('反社会的勢力の排除', '甲及び乙は、自らが暴力団その他の反社会的勢力に該当しないことを表明し、保証する。相手方がこれに違反したときは、催告なく本契約を解除することができる。'),
      ...(surety
        ? art('連帯保証人', [
            '連帯保証人{{surety}}(以下「丙」という。)は、乙と連帯して、本契約から生じる乙の債務を負担する。',
            '前項の丙の負担は、極度額{{suretyMax|極度額}}を限度とする。',
            '丙の請求があったときは、甲は、賃料等の支払状況、滞納額その他乙の債務に関する情報を遅滞なく提供する。',
          ])
        : []),
      ...art('協議及び管轄', '本契約に定めのない事項は、民法、借地借家法その他の法令に従い、甲乙誠実に協議して解決する。本契約に関する紛争は、{{court|東京地方裁判所}}を第一審の合意管轄裁判所とする。'),
      ...(splitLines(ctx.s('extra')).length ? [clause('extra-h', '特約'), lines(ctx, 'extra', 'extra', true)] : []),
      para(ctx, 'witness', `本契約の成立を証するため本書${surety ? '3' : '2'}通を作成し、${surety ? '甲乙丙' : '甲乙'}記名押印の上、各1通を保有する。`),
      para(ctx, 'date', '{{date|締結日}}'),
      signature(ctx, null, [
        { title: '甲\n(貸主)', lines: [['住所', 'lessorAddr'], ['氏名', 'lessor']] },
        { title: '乙\n(借主)', lines: [['住所', 'lesseeAddr'], ['氏名', 'lessee']] },
        ...when(surety, { title: '丙\n(保証人)', lines: [['住所', 'suretyAddr'], ['氏名', 'surety']] as Array<[string, string]> }),
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = dateOrder(v, 'start', 'end', '契約終了日が開始日より前になっています');
    if (trim(v.surety) && !num(v.suretyMax)) issues.push({ level: 'error', field: 'suretyMax', message: '個人の連帯保証人には極度額の定めが必要です。定めがない保証は無効です(民法465条の2)' });
    if (trim(v.surety) && v.use === 'biz') issues.push({ level: 'info', field: 'surety', message: '事業用で個人に保証を頼むときは、借主が財産や収支の状況を保証人に説明する必要があります(民法465条の10)' });
    const s = parseDate(trim(v.start));
    const e = parseDate(trim(v.end));
    if (s && e && e < addMonths(s, 12) && !(new Date(`${addMonths(s, 12)}T00:00:00Z`).getTime() - new Date(`${e}T00:00:00Z`).getTime() <= 86400000)) issues.push({ level: 'warning', field: 'end', message: '1年未満の普通建物賃貸借は、期間の定めがないものとみなされます(借地借家法29条)' });
    if (num(v.lateRate) > 14.6 && v.use !== 'biz') issues.push({ level: 'warning', field: 'lateRate', message: '居住用では年14.6%を超える遅延損害金は無効になることがあります(消費者契約法9条)' });
    if (num(v.noticeMonths) > 3) issues.push({ level: 'info', field: 'noticeMonths', message: '居住用の解約予告は1か月から2か月が一般的です' });
    issues.push({ level: 'info', message: 'この様式は更新のある普通借家契約です。更新のない定期借家契約には、別の書面による事前説明が必要です' });
    return issues;
  },
};

export const JP4 = [jpLoan, jpAttendance, jpEmployment, jpLease];

/* ── 예시 값(가상 인물과 회사) ───────────────────── */

export const JP4_SAMPLES: Record<string, Values> = {
  'jp-loan-note': {
    amount: '600000', loanDate: '2026-12-22', purpose: '引越し費用', rate: '3', plan: 'split', count: '12', firstDate: '2027-01-31', account: 'みずほ銀行 渋谷支店 普通 1234567 ヤマダ タロウ', lateRate: '10',
    lender: '山田太郎', borrower: '佐藤健', borrowerAddr: '東京都世田谷区三軒茶屋1-2-3', borrowerTel: '090-1234-5678',
    surety: '佐藤花子', suretyAddr: '神奈川県横浜市中区本町1-1', suretyTel: '045-123-4567',
  },
  'jp-attendance-sheet': {
    year: '2026', month: '12', company: '株式会社セビョク', dept: '開発部', empNo: 'S-0118', name: '高橋 陽菜', start: '9:00', end: '18:00', rest: '60', closed: 'weekend', fill: 'auto',
    days: [
      { day: '3', start: '9:00', end: '20:30', rest: '60', note: 'リリース対応' },
      { day: '8', start: '', end: '', rest: '', note: '有給休暇' },
      { day: '15', start: '10:00', end: '18:00', rest: '60', note: '電車遅延(証明書あり)' },
      { day: '17', start: '9:00', end: '21:00', rest: '60', note: '月次締め' },
      { day: '29', start: '', end: '', rest: '', note: '年末休業' },
      { day: '30', start: '', end: '', rest: '', note: '年末休業' },
      { day: '31', start: '', end: '', rest: '', note: '年末休業' },
    ],
  },
  'jp-employment-contract': {
    date: '2026-12-22', employer: '株式会社セビョク', employerAddr: '東京都渋谷区渋谷2-1-1', employerRep: '代表取締役 山田太郎', employee: '高橋 陽菜', employeeAddr: '東京都杉並区高円寺北2-3-4',
    contractType: '無期', startDate: '2027-01-05', trial: '雇入れ日から3か月(労働条件は同じ)',
    workplace: '本社(東京都渋谷区)', workplaceScope: '会社の定める事業所(在宅勤務を含む)', duties: 'Webサイトの運用、更新作業', dutiesScope: '会社の定める業務',
    hours: '9時00分 〜 18時00分', breakTime: '60分', overtime: '有', holidays: '土曜日、日曜日、国民の祝日、年末年始(12/29〜1/3)', leave: '年次有給休暇 6か月継続勤務後に10日',
    wageType: '月給', wage: '280000', allowances: '通勤手当(実費、月3万円まで)', payDay: '毎月末日締め、翌月25日支払', raise: '有(毎年4月)', bonus: '有(年2回、会社の業績と勤務成績による)', severance: '無', contact: '管理部 総務課 佐藤(内線201)',
  },
  'jp-lease-agreement': {
    use: 'home', building: 'ひかりハイツ 203号室', addr: '東京都世田谷区三軒茶屋1-2-3', structure: '鉄筋コンクリート造 5階建 2階部分、1LDK', area: '42.5㎡', facilities: 'エアコン1台、給湯器、駐輪場',
    start: '2027-02-01', end: '2029-01-31', rent: '118000', fee: '7000', deposit: '118000', key: '118000', payDay: '翌月分を毎月末日まで', account: '三井住友銀行 世田谷支店 普通 7654321 スズキ イチロウ',
    renewFee: '118000', noticeMonths: '1', lateRate: '14.6', lessor: '鈴木一郎', lessorAddr: '東京都目黒区中目黒2-2-2', lessee: '高橋 陽菜', lesseeAddr: '東京都杉並区高円寺北2-3-4',
    surety: '高橋 誠', suretyAddr: '埼玉県さいたま市浦和区高砂1-1', suretyMax: '2832000', extra: 'ペットの飼育は不可とする。\n退去時の鍵交換費用は甲の負担とする。', court: '東京地方裁判所', date: '2026-12-22',
  },
};
