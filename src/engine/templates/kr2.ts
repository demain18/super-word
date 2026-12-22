/**
 * 한국 양식 2차(13종). 2026-12 검색 수요 조사(docs/TEMPLATES.md)에서 수요는 큰데 빠져 있던 양식.
 * 증명서, 명세서, 법률 서신, 사내 보고 서식으로 나뉜다.
 */
import type { Block, Inline, Issue, ItemRow, KvRow, TemplateDef, Values } from '../types';
import { amountInWords, daysBetween, formatNumber, formatWon, parseNumber } from '../format';
import {
  F,
  VAT_OPTIONS,
  approval,
  articles,
  callout,
  col,
  itemsTable,
  kvRows,
  lineAmount,
  lines,
  note,
  numbered,
  para,
  section,
  signature,
  splitLines,
  stats,
  table,
  textOf,
  title,
  totals,
  totalsFoot,
  won,
} from './kit';

type Ctx = Parameters<TemplateDef['build']>[0];

const trim = (s: unknown) => String(s ?? '').trim();
const num = (s: unknown) => {
  const n = parseNumber(String(s ?? ''));
  return Number.isFinite(n) ? n : 0;
};
const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => trim(x)));
const opt = (ctx: Ctx, field: string, blocks: () => Block[]): Block[] => (ctx.has(field) ? blocks() : []);
const val = (ctx: Ctx, id: string, label?: string): Inline[] => [ctx.v(id, label)];
/** 여러 줄이면 목록, 아니면 문단(비어 있으면 자리 표시) */
const listOr = (ctx: Ctx, id: string, field: string, ordered = false): Block => (splitLines(ctx.s(field)).length > 1 ? lines(ctx, id, field, ordered) : textOf(ctx, id, field));

/** b가 a보다 앞서면 경고 */
const dateOrder = (v: Values, a: string, b: string, message: string, level: Issue['level'] = 'warning'): Issue[] => {
  const d = daysBetween(trim(v[a]), trim(v[b]));
  return Number.isFinite(d) && d < 0 ? [{ level, field: b, message }] : [];
};

/** 두 날짜 사이 근속(n년 n개월). 끝이 비면 기준일까지 */
export function tenure(from: string, to: string): string {
  const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(from);
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(to);
  if (!a || !b) return '';
  let months = (+b[1] - +a[1]) * 12 + (+b[2] - +a[2]);
  if (+b[3] < +a[3]) months -= 1;
  if (months < 0) return '';
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (!y && !m) return '1개월 미만';
  return [y ? `${y}년` : '', m ? `${m}개월` : ''].filter(Boolean).join(' ');
}

/** 증명서 끝의 회사 확인란 */
const issuerSign = (ctx: Ctx) =>
  signature(ctx, 'issueDate', [
    { title: '발급 회사', self: true, lines: [['상호', 'company'], ['대표자', 'ceo'], ['사업자등록번호', 'bizNo'], ['주소', 'addr'], ['연락처', 'tel']] },
  ]);

const issuerFields = () => [
  F.text('company', '상호', { required: true, group: '발급 회사' }),
  F.text('ceo', '대표자', { required: true, group: '발급 회사' }),
  F.bizno('bizNo', '사업자등록번호', { group: '발급 회사', placeholder: '123-45-67890' }),
  F.text('addr', '주소', { group: '발급 회사' }),
  F.phone('tel', '연락처', { group: '발급 회사' }),
];

const PURPOSES: Array<[string, string]> = [
  ['금융기관 제출용', '금융기관 제출'],
  ['관공서 제출용', '관공서 제출'],
  ['회사 제출용', '다른 회사 제출'],
  ['비자 발급용', '비자 발급'],
  ['기타', '기타(직접 입력)'],
];
const purposeText = (ctx: Ctx): Inline[] => (ctx.s('purpose') === '기타(직접 입력)' && ctx.has('purposeEtc') ? val(ctx, 'purposeEtc') : val(ctx, 'purpose'));

/* ══════════════════════════════════════════════
 * 1. 재직증명서
 * ══════════════════════════════════════════════ */

export const employmentCert: TemplateDef = {
  id: 'employment-certificate',
  name: '재직증명서',
  category: 'hr',
  summary: '인적 사항, 소속과 직위, 입사일부터 근속 기간, 제출 용도를 담아 회사가 발급하는 재직증명서',
  about: [
    '입사일을 넣으면 발급일까지 근속 기간을 계산해요',
    '제출 용도(금융기관, 관공서, 비자 등)를 골라 적어요',
    '회사 정보와 직인이 저장돼 있으면 발급란에 바로 들어가요',
    '주민등록번호 대신 생년월일만 적도록 안내합니다',
  ],
  risk: 'low',
  layout: 'standard',
  fields: [
    F.text('docNo', '발급 번호', { group: '발급', placeholder: '제2026-118호' }),
    F.date('issueDate', '발급일', { required: true, group: '발급' }),
    F.select('purpose', '제출 용도', PURPOSES, { group: '발급' }),
    F.text('purposeEtc', '용도 직접 입력', { group: '발급', showIf: (v) => v.purpose === '기타' }),
    F.text('name', '성명', { required: true, group: '인적 사항' }),
    F.date('birth', '생년월일', { required: true, group: '인적 사항' }),
    F.text('homeAddr', '주소', { group: '인적 사항' }),
    F.text('dept', '소속', { required: true, group: '재직 사항' }),
    F.text('position', '직위', { required: true, group: '재직 사항', placeholder: '선임' }),
    F.date('joinDate', '입사일', { required: true, group: '재직 사항' }),
    F.text('duty', '담당 업무', { group: '재직 사항' }),
    ...issuerFields(),
  ],
  build(ctx) {
    const t = tenure(ctx.s('joinDate') ? String(ctx.values.joinDate ?? '') : '', trim(ctx.values.issueDate));
    return [
      ...opt(ctx, 'docNo', () => [para(ctx, 'docNo', '{{docNo}}', 'left')]),
      title('재 직 증 명 서'),
      section('h-person', '인적 사항'),
      kvRows('person', [['성명', val(ctx, 'name')], ['생년월일', val(ctx, 'birth')], ['주소', val(ctx, 'homeAddr')]], 1),
      section('h-job', '재직 사항'),
      kvRows('job', [
        ['소속', val(ctx, 'dept')],
        ['직위', val(ctx, 'position')],
        ['재직 기간', [...ctx.t('{{joinDate|입사일}}부터 현재까지'), ...(t ? [{ text: ` (${t})` }] : [])]],
        ['담당 업무', val(ctx, 'duty')],
      ], 1),
      kvRows('use', [['제출 용도', purposeText(ctx)]], 1),
      para(ctx, 'statement', '위 사람은 현재 당사에 재직하고 있음을 증명합니다.', 'center'),
      issuerSign(ctx),
    ];
  },
  validate(v) {
    return dateOrder(v, 'joinDate', 'issueDate', '발급일이 입사일보다 빠릅니다', 'error');
  },
};

/* ══════════════════════════════════════════════
 * 2. 경력증명서
 * ══════════════════════════════════════════════ */

export const careerCert: TemplateDef = {
  id: 'career-certificate',
  name: '경력증명서',
  category: 'hr',
  summary: '재직 기간, 부서와 직위 이력, 담당 업무를 기간별로 적고 총 근속을 계산하는 경력증명서',
  about: [
    '부서 이동, 승진 이력을 기간별 표로 적어요',
    '입사일과 퇴사일로 총 근속 기간을 계산합니다',
    '퇴직 사유는 본인이 요청할 때만 적도록 했어요(근로기준법 제39조)',
    '기간이 겹치거나 거꾸로 들어가면 알려 줘요',
  ],
  risk: 'low',
  layout: 'standard',
  fields: [
    F.text('docNo', '발급 번호', { group: '발급', placeholder: '제2026-119호' }),
    F.date('issueDate', '발급일', { required: true, group: '발급' }),
    F.select('purpose', '제출 용도', PURPOSES, { group: '발급' }),
    F.text('purposeEtc', '용도 직접 입력', { group: '발급', showIf: (v) => v.purpose === '기타' }),
    F.text('name', '성명', { required: true, group: '인적 사항' }),
    F.date('birth', '생년월일', { required: true, group: '인적 사항' }),
    F.text('homeAddr', '주소', { group: '인적 사항' }),
    F.date('joinDate', '입사일', { required: true, group: '근무 기간' }),
    F.date('leaveDate', '퇴사일', { group: '근무 기간', hint: '재직 중이면 비워 두세요' }),
    F.items(
      'career',
      '경력 사항',
      [
        col('from', '시작', 'date', { width: 15 }),
        col('to', '종료', 'date', { width: 15 }),
        col('dept', '부서', 'text', { width: 20, required: true }),
        col('position', '직위', 'text', { width: 14 }),
        col('duty', '담당 업무', 'text', { width: 36 }),
      ],
      { required: true, group: '경력 사항', emptyRows: 3 }
    ),
    F.text('leaveReason', '퇴직 사유', { group: '근무 기간', hint: '본인이 요청한 경우에만 적으세요', showIf: (v) => !!trim(v.leaveDate) }),
    ...issuerFields(),
  ],
  build(ctx) {
    const end = trim(ctx.values.leaveDate) || trim(ctx.values.issueDate);
    const t = tenure(trim(ctx.values.joinDate), end);
    const period: Inline[] = [
      ...ctx.t('{{joinDate|입사일}}부터 '),
      ...(ctx.has('leaveDate') ? [ctx.v('leaveDate'), { text: '까지' }] : [{ text: '현재까지(재직 중)' }]),
      ...(t ? [{ text: ` (총 ${t})` }] : []),
    ];
    return [
      ...opt(ctx, 'docNo', () => [para(ctx, 'docNo', '{{docNo}}', 'left')]),
      title('경 력 증 명 서'),
      section('h-person', '인적 사항'),
      kvRows('person', [['성명', val(ctx, 'name')], ['생년월일', val(ctx, 'birth')], ['주소', val(ctx, 'homeAddr')]], 1),
      section('h-career', '경력 사항'),
      kvRows('period', [['근무 기간', period], ...(ctx.has('leaveReason') ? [['퇴직 사유', val(ctx, 'leaveReason')] as [string, Inline[]]] : [])], 1),
      itemsTable(ctx, 'career', 'career'),
      kvRows('use', [['제출 용도', purposeText(ctx)]], 1),
      para(ctx, 'statement', '위 사람의 경력이 위와 같음을 증명합니다.', 'center'),
      issuerSign(ctx),
    ];
  },
  validate(v) {
    const issues = [...dateOrder(v, 'joinDate', 'leaveDate', '퇴사일이 입사일보다 빠릅니다', 'error'), ...dateOrder(v, 'joinDate', 'issueDate', '발급일이 입사일보다 빠릅니다')];
    rowsOf(v, 'career').forEach((r, i) => {
      const d = daysBetween(trim(r.from), trim(r.to));
      if (Number.isFinite(d) && d < 0) issues.push({ level: 'warning', field: 'career', message: `${i + 1}행: 종료일이 시작일보다 빠릅니다` });
    });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 3. 급여명세서(임금명세서)
 * ══════════════════════════════════════════════ */

/** 2026년 근로자 부담 요율. 국민연금 9.5%의 절반, 건강보험 7.19%의 절반, 장기요양은 건강보험료의 13.14%, 고용보험 0.9% */
export const PAYROLL_2026 = { pension: 0.0475, health: 0.03595, care: 0.1314, employment: 0.009, pensionMin: 400_000, pensionMax: 6_370_000 };
/** 10원 미만 버림. 0.009 같은 요율 곱의 부동소수 오차를 먼저 걷어 낸다 */
const floor10 = (n: number) => Math.floor(Math.round(n * 1000) / 10000) * 10;

export interface Payroll {
  gross: number;
  base: number;
  pension: number;
  health: number;
  care: number;
  employment: number;
  incomeTax: number;
  localTax: number;
  others: number;
  deduct: number;
  net: number;
}

export function payroll(v: Values): Payroll {
  const gross = rowsOf(v, 'earnings').reduce((a, r) => a + num(r.amount), 0);
  const base = Math.max(0, gross - num(v.nontax));
  const auto = (v.insMode ?? 'auto') === 'auto';
  const R = PAYROLL_2026;
  const pension = auto ? floor10(Math.min(Math.max(base, R.pensionMin), R.pensionMax) * R.pension) * (base > 0 ? 1 : 0) : num(v.pension);
  const health = auto ? floor10(base * R.health) : num(v.health);
  const care = auto ? floor10(health * R.care) : num(v.care);
  const employment = auto ? floor10(base * R.employment) : num(v.employment);
  const incomeTax = num(v.incomeTax);
  const localTax = floor10(incomeTax * 0.1);
  const others = rowsOf(v, 'otherDeduct').reduce((a, r) => a + num(r.amount), 0);
  const deduct = pension + health + care + employment + incomeTax + localTax + others;
  return { gross, base, pension, health, care, employment, incomeTax, localTax, others, deduct, net: gross - deduct };
}

export const payslip: TemplateDef = {
  id: 'payslip',
  name: '급여명세서',
  category: 'hr',
  summary: '지급 항목과 계산 방법, 4대보험과 소득세 공제를 적으면 공제 합계와 실지급액이 계산되는 임금명세서',
  about: [
    '2021년 11월부터 의무인 임금명세서 기재 사항을 모두 담았어요',
    '4대보험 근로자 부담분을 2026년 요율로 자동 계산합니다(직접 입력도 가능)',
    '소득세를 넣으면 지방소득세 10%가 따라 계산돼요',
    '연장, 야간, 휴일 근로 시간과 계산 방법을 함께 적어요',
  ],
  risk: 'low',
  layout: 'trade',
  company: { name: 'company', ceo: 'ceo', bizNo: 'bizNo' },
  fields: [
    F.text('payMonth', '귀속 연월', { required: true, group: '지급 정보', placeholder: '2026년 12월' }),
    F.date('payDate', '지급일', { required: true, group: '지급 정보' }),
    F.text('company', '회사명', { required: true, group: '지급 정보' }),
    F.text('ceo', '대표자', { group: '지급 정보' }),
    F.bizno('bizNo', '사업자등록번호', { group: '지급 정보' }),
    F.text('name', '성명', { required: true, group: '근로자' }),
    F.text('empNo', '사원번호 또는 생년월일', { required: true, group: '근로자', hint: '근로자를 특정할 수 있는 정보가 필요해요' }),
    F.text('dept', '부서', { group: '근로자' }),
    F.text('position', '직위', { group: '근로자' }),
    F.items(
      'earnings',
      '지급 항목',
      [col('name', '항목', 'text', { width: 26, required: true }), col('amount', '금액', 'money', { width: 22, required: true }), col('calc', '계산 방법', 'text', { width: 52 })],
      { required: true, group: '지급', emptyRows: 4 }
    ),
    F.money('nontax', '비과세 금액', { group: '지급', hint: '식대 월 20만원, 자가운전보조금 등. 4대보험 계산에서 빼요' }),
    F.select('insMode', '4대보험', [['auto', '2026년 요율로 자동 계산'], ['manual', '직접 입력']], { group: '공제' }),
    F.money('pension', '국민연금', { group: '공제', showIf: (v) => v.insMode === 'manual' }),
    F.money('health', '건강보험', { group: '공제', showIf: (v) => v.insMode === 'manual' }),
    F.money('care', '장기요양보험', { group: '공제', showIf: (v) => v.insMode === 'manual' }),
    F.money('employment', '고용보험', { group: '공제', showIf: (v) => v.insMode === 'manual' }),
    F.money('incomeTax', '소득세', { group: '공제', hint: '국세청 근로소득 간이세액표 금액' }),
    F.items('otherDeduct', '기타 공제', [col('name', '항목', 'text', { width: 50 }), col('amount', '금액', 'money', { width: 50 })], { group: '공제', emptyRows: 0 }),
    F.num('workDays', '근로일수', { group: '근로 시간' }),
    F.num('workHours', '총 근로시간', { group: '근로 시간' }),
    F.num('overtime', '연장근로 시간', { group: '근로 시간' }),
    F.num('night', '야간근로 시간', { group: '근로 시간' }),
    F.num('holiday', '휴일근로 시간', { group: '근로 시간' }),
  ],
  build(ctx) {
    const p = payroll(ctx.values);
    const auto = (ctx.values.insMode ?? 'auto') === 'auto';
    const w = (n: number): Inline[] => [{ text: formatWon(n) }];
    const hours = (['workDays', 'workHours', 'overtime', 'night', 'holiday'] as const).filter((f) => ctx.has(f));
    const hourLabel: Record<string, string> = { workDays: '근로일수', workHours: '총 근로시간', overtime: '연장근로', night: '야간근로', holiday: '휴일근로' };
    const unit = (f: string) => (f === 'workDays' ? '일' : '시간');
    // 지급과 공제를 한 표에 나란히(한국 급여명세서의 흔한 모양). 계산 방법은 아래 표로
    const earn = rowsOf(ctx.values, 'earnings');
    const ded: Array<[string, number]> = [
      ['국민연금', p.pension],
      ['건강보험', p.health],
      ['장기요양보험', p.care],
      ['고용보험', p.employment],
      ['소득세', p.incomeTax],
      ['지방소득세', p.localTax],
      ...rowsOf(ctx.values, 'otherDeduct').map((r) => [trim(r.name) || '기타', num(r.amount)] as [string, number]),
    ];
    const n = Math.max(earn.length, ded.length);
    const rows: Inline[][][] = Array.from({ length: n }, (_, i) => {
      const e = earn[i];
      const d = ded[i];
      return [
        [{ text: e ? trim(e.name) : '', field: 'earnings' }],
        [{ text: e && trim(e.amount) ? formatWon(num(e.amount)) : '', field: 'earnings' }],
        [{ text: d ? d[0] : '' }],
        d ? w(d[1]) : [{ text: '' }],
      ];
    });
    const calcRows: Array<Array<string | Inline[]>> = earn.filter((r) => trim(r.calc)).map((r) => [trim(r.name), [{ text: trim(r.calc), field: 'earnings' }]]);
    const nontax = num(ctx.values.nontax);
    const base = nontax > 0 ? `과세 급여(비과세 ${formatWon(nontax)} 제외)` : '과세 급여';
    if (auto) calcRows.push(['4대보험', [{ text: `${base} × 국민연금 4.75%, 건강 3.595%, 고용 0.9%, 장기요양은 건강보험료 × 13.14% (2026년 요율)`, field: nontax > 0 ? 'nontax' : undefined }]]);
    else if (nontax > 0) calcRows.push(['비과세', [{ text: `${formatWon(nontax)} (지급 총액에 포함)`, field: 'nontax' }]]);
    if (hours.length) calcRows.push(['근로 시간', hours.map((f) => `${hourLabel[f]} ${formatNumber(num(ctx.values[f]))}${unit(f)}`).join(', ')]);
    return [
      title('급 여 명 세 서'),
      kvRows('meta', [['회사명', val(ctx, 'company')], ['사업자등록번호', val(ctx, 'bizNo')], ['귀속 연월', val(ctx, 'payMonth')], ['지급일', val(ctx, 'payDate')], ['성명', val(ctx, 'name')], ['사원번호', val(ctx, 'empNo')], ['부서', val(ctx, 'dept')], ['직위', val(ctx, 'position')]]),
      stats('totals', [
        { label: '지급 총액', value: p.gross > 0 ? formatWon(p.gross) : '-' },
        { label: '공제 총액', value: p.gross > 0 ? formatWon(p.deduct) : '-' },
        { label: '실지급액', value: p.gross > 0 ? formatWon(p.net) : '-', accent: true },
      ]),
      {
        id: 'pay',
        type: 'table',
        head: ['지급 항목', '금액', '공제 항목', '금액'],
        widths: [28, 22, 28, 22],
        align: ['left', 'right', 'left', 'right'],
        rows: [...rows, [[{ text: '지급 총액', bold: true }], [{ text: formatWon(p.gross), bold: true }], [{ text: '공제 총액', bold: true }], [{ text: formatWon(p.deduct), bold: true }]]],
        foot: [{ label: '실지급액', value: [{ text: formatWon(p.net), bold: true }] }],
      },
      ...(calcRows.length ? [table('calc', ['항목', '계산 방법'], calcRows, { widths: [22, 78], align: ['left', 'left'] })] : []),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const p = payroll(v);
    rowsOf(v, 'earnings').forEach((r, i) => {
      if (/연장|야간|휴일/.test(trim(r.name)) && !trim(r.calc)) issues.push({ level: 'warning', field: 'earnings', message: `${i + 1}행: 연장, 야간, 휴일 수당은 계산 방법(시간 × 시급 × 1.5 등)을 적어야 합니다` });
    });
    if (num(v.nontax) > p.gross && p.gross > 0) issues.push({ level: 'warning', field: 'nontax', message: '비과세 금액이 지급 총액보다 큽니다' });
    if (p.net < 0) issues.push({ level: 'warning', field: 'incomeTax', message: '공제 총액이 지급 총액보다 큽니다' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 4. 사직서
 * ══════════════════════════════════════════════ */

const RESIGN_REASONS: Array<[string, string]> = [
  ['개인 사정', '개인 사정'],
  ['이직', '이직'],
  ['학업', '학업'],
  ['건강', '건강'],
  ['가족 돌봄', '가족 돌봄'],
  ['기타', '기타'],
];

export const resignation: TemplateDef = {
  id: 'resignation',
  name: '사직서',
  category: 'hr',
  summary: '소속, 입사일, 퇴사 예정일, 사직 사유와 인계 계획을 담아 대표자에게 내는 사직서',
  about: [
    '사직 사유를 고르고 필요하면 자세히 적어요',
    '퇴사 예정일이 제출일로부터 30일이 안 되면 알려 줘요(민법 제660조)',
    '업무 인계 계획과 비밀 유지 다짐을 넣을 수 있어요',
    '회사 양식이 따로 있다면 그 양식이 우선입니다',
  ],
  risk: 'low',
  layout: 'standard',
  fields: [
    F.text('name', '성명', { required: true, group: '본인' }),
    F.text('dept', '소속', { required: true, group: '본인' }),
    F.text('position', '직위', { group: '본인' }),
    F.date('joinDate', '입사일', { group: '본인' }),
    F.date('retireDate', '퇴사 예정일', { required: true, group: '사직' }),
    F.select('reason', '사직 사유', RESIGN_REASONS, { group: '사직' }),
    F.area('reasonDetail', '사유 자세히', { group: '사직', placeholder: '새로운 분야에서 경력을 쌓고자 합니다.' }),
    F.area('handover', '업무 인계 계획', { group: '사직', placeholder: '진행 중인 고객사 3곳 인수인계서 작성\n후임자와 2주간 동행 근무' }),
    F.select('secret', '비밀 유지 다짐', [['yes', '넣기'], ['no', '빼기']], { group: '사직' }),
    F.date('submitDate', '제출일', { required: true, group: '제출' }),
    F.text('company', '회사명', { required: true, group: '제출' }),
    F.text('ceo', '대표자', { group: '제출' }),
  ],
  build(ctx) {
    return [
      title('사 직 서'),
      kvRows('person', [['소속', val(ctx, 'dept')], ['직위', val(ctx, 'position')], ['성명', val(ctx, 'name')], ['입사일', val(ctx, 'joinDate')], ['퇴사 예정일', val(ctx, 'retireDate')], ['사직 사유', val(ctx, 'reason')]]),
      ...opt(ctx, 'reasonDetail', () => [section('h-reason', '사유'), textOf(ctx, 'reason-d', 'reasonDetail')]),
      ...opt(ctx, 'handover', () => [section('h-handover', '업무 인계 계획'), listOr(ctx, 'handover', 'handover')]),
      para(ctx, 'body', '본인은 위와 같은 사유로 {{retireDate|퇴사 예정일}}자로 사직하고자 하오니 허락하여 주시기 바랍니다.'),
      ...(ctx.values.secret === 'no' ? [] : [para(ctx, 'secret', '아울러 재직 중 알게 된 회사의 영업비밀과 업무상 정보를 퇴직 후에도 누설하지 않으며, 회사 자산과 자료는 퇴사일까지 모두 반납하겠습니다.')]),
      signature(ctx, 'submitDate', [{ title: '제출자', lines: [['소속', 'dept'], ['성명', 'name']] }]),
      para(ctx, 'to', '{{company|회사명}} 대표이사 {{ceo|대표자}} 귀하'),
    ];
  },
  validate(v) {
    const issues = dateOrder(v, 'submitDate', 'retireDate', '퇴사 예정일이 제출일보다 빠릅니다', 'error');
    const d = daysBetween(trim(v.submitDate), trim(v.retireDate));
    if (Number.isFinite(d) && d >= 0 && d < 30) issues.push({ level: 'info', field: 'retireDate', message: '회사가 사직을 받아들이지 않으면 통보 후 1개월이 지나야 효력이 생길 수 있습니다(민법 제660조). 취업규칙의 제출 기한도 확인하세요' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 5. 시말서
 * ══════════════════════════════════════════════ */

export const apologyStatement: TemplateDef = {
  id: 'apology-statement',
  name: '시말서',
  category: 'hr',
  summary: '잘못한 일의 경위와 원인, 피해와 조치, 재발 방지 다짐을 적어 회사에 내는 시말서',
  about: [
    '일어난 일, 원인, 피해, 조치, 재발 방지를 나눠 적어요',
    '재발 방지 대책은 줄마다 하나씩 구체적으로',
    '사실과 반성을 구분해 쓰도록 안내합니다',
    '사실 관계만 설명하려면 경위서를 쓰세요',
  ],
  risk: 'low',
  layout: 'standard',
  fields: [
    F.text('name', '성명', { required: true, group: '작성자' }),
    F.text('dept', '소속', { group: '작성자' }),
    F.text('position', '직위', { group: '작성자' }),
    F.date('incidentDate', '발생일', { required: true, group: '내용' }),
    F.text('place', '장소', { group: '내용' }),
    F.area('incident', '일어난 일', { required: true, group: '내용', placeholder: '12월 18일 고객사에 견적서를 보내면서 다른 고객사의 견적서를 잘못 첨부했습니다.' }),
    F.area('cause', '원인', { group: '내용' }),
    F.area('damage', '피해', { group: '내용' }),
    F.area('response', '조치한 내용', { group: '내용' }),
    F.area('prevention', '재발 방지 대책', { required: true, group: '다짐', hint: '줄마다 하나씩' }),
    F.date('date', '작성일', { required: true, group: '제출' }),
    F.text('to', '받는 사람', { group: '제출', placeholder: '대표이사' }),
  ],
  build(ctx) {
    return [
      title('시 말 서'),
      kvRows('person', [['소속', val(ctx, 'dept')], ['직위', val(ctx, 'position')], ['성명', val(ctx, 'name')], ['발생일', val(ctx, 'incidentDate')], ['장소', val(ctx, 'place')]]),
      section('h-1', '1. 일어난 일'),
      textOf(ctx, 'incident', 'incident'),
      ...opt(ctx, 'cause', () => [section('h-2', '2. 원인'), listOr(ctx, 'cause', 'cause')]),
      ...opt(ctx, 'damage', () => [section('h-3', '3. 피해'), listOr(ctx, 'damage', 'damage')]),
      ...opt(ctx, 'response', () => [section('h-4', '4. 조치한 내용'), listOr(ctx, 'response', 'response')]),
      section('h-5', '5. 재발 방지 대책'),
      lines(ctx, 'prevention', 'prevention', true),
      para(ctx, 'pledge', '본인은 위 일에 대해 깊이 반성하며, 다시는 같은 일이 일어나지 않도록 위 대책을 지키겠습니다. 이 일로 회사의 처분이 있을 경우 이를 따르겠습니다.'),
      signature(ctx, 'date', [{ title: '작성자', lines: [['소속', 'dept'], ['성명', 'name']] }]),
      ...opt(ctx, 'to', () => [para(ctx, 'to', '{{to}} 귀하')]),
    ];
  },
  validate(v) {
    return dateOrder(v, 'incidentDate', 'date', '작성일이 발생일보다 빠릅니다');
  },
};

/* ══════════════════════════════════════════════
 * 6. 경위서
 * ══════════════════════════════════════════════ */

export const incidentStatement: TemplateDef = {
  id: 'incident-statement',
  name: '경위서',
  category: 'report',
  summary: '일이 벌어진 경위를 시각별로 정리하고 원인, 조치, 앞으로의 대책을 사실대로 설명하는 경위서',
  about: [
    '시각별 경과를 표로 적어 흐름이 한눈에 보여요',
    '사실, 원인, 조치, 대책을 나눠 판단과 사실을 섞지 않게',
    '관련자와 목격자를 함께 적을 수 있어요',
    '잘못을 인정하고 반성하는 문서는 시말서를 쓰세요',
  ],
  risk: 'low',
  layout: 'report',
  fields: [
    F.text('subject', '제목', { required: true, group: '개요', placeholder: '물류센터 출고 지연 경위' }),
    F.date('incidentDate', '발생일', { required: true, group: '개요' }),
    F.text('place', '장소', { group: '개요' }),
    F.text('name', '작성자', { required: true, group: '개요' }),
    F.text('dept', '소속', { group: '개요' }),
    F.text('related', '관련자', { group: '개요', placeholder: '물류팀 김민수, 협력사 기사 1명' }),
    F.area('overview', '개요', { required: true, group: '경위', placeholder: '무엇이, 언제, 얼마나 영향을 주었는지 두세 줄로' }),
    F.items('timeline', '시각별 경과', [col('time', '시각', 'text', { width: 18, required: true, align: 'center' }), col('what', '내용', 'text', { width: 82, required: true })], { group: '경위', emptyRows: 4 }),
    F.area('cause', '원인', { group: '분석' }),
    F.area('response', '조치 결과', { group: '분석' }),
    F.area('plan', '앞으로의 대책', { group: '분석', hint: '줄마다 하나씩' }),
    F.date('date', '작성일', { required: true, group: '제출' }),
    F.text('to', '받는 사람', { group: '제출', placeholder: '대표이사' }),
  ],
  build(ctx) {
    return [
      title('경 위 서'),
      kvRows('meta', [['제목', val(ctx, 'subject')], ['발생일', val(ctx, 'incidentDate')], ['장소', val(ctx, 'place')], ['관련자', val(ctx, 'related')], ['작성자', val(ctx, 'name')], ['소속', val(ctx, 'dept')]]),
      section('h-1', '1. 개요'),
      textOf(ctx, 'overview', 'overview'),
      section('h-2', '2. 경과'),
      itemsTable(ctx, 'timeline', 'timeline'),
      ...opt(ctx, 'cause', () => [section('h-3', '3. 원인'), listOr(ctx, 'cause', 'cause')]),
      ...opt(ctx, 'response', () => [section('h-4', '4. 조치 결과'), listOr(ctx, 'response', 'response')]),
      ...opt(ctx, 'plan', () => [section('h-5', '5. 앞으로의 대책'), lines(ctx, 'plan', 'plan', true)]),
      para(ctx, 'close', '위 내용은 사실과 다름이 없음을 확인합니다.'),
      signature(ctx, 'date', [{ title: '작성자', lines: [['소속', 'dept'], ['성명', 'name']] }]),
      ...opt(ctx, 'to', () => [para(ctx, 'to', '{{to}} 귀하')]),
    ];
  },
  validate(v) {
    return dateOrder(v, 'incidentDate', 'date', '작성일이 발생일보다 빠릅니다');
  },
};

/* ══════════════════════════════════════════════
 * 7. 사실확인서
 * ══════════════════════════════════════════════ */

export const factConfirmation: TemplateDef = {
  id: 'fact-confirmation',
  name: '사실확인서',
  category: 'report',
  summary: '확인하는 사람의 인적 사항과 확인할 사실을 항목별로 적고, 진실함을 다짐하며 서명하는 사실확인서',
  about: [
    '확인할 사실을 줄마다 하나씩 적으면 번호를 붙여요',
    '확인자와 사건의 관계를 적어 신빙성을 높여요',
    '법원, 노동청, 보험사 제출 시 필요한 첨부를 안내합니다',
    '사실과 다르면 책임을 진다는 다짐 문구가 들어가요',
  ],
  risk: 'high',
  layout: 'standard',
  fields: [
    F.text('subject', '확인 사항(제목)', { required: true, group: '확인 내용', placeholder: '2026년 근무 사실 확인' }),
    F.area('facts', '확인하는 사실', { required: true, group: '확인 내용', hint: '줄마다 하나씩. 날짜, 장소, 사람을 구체적으로' }),
    F.text('submitTo', '제출처', { group: '확인 내용', placeholder: '서울지방고용노동청' }),
    F.text('name', '확인자 성명', { required: true, group: '확인자' }),
    F.date('birth', '생년월일', { group: '확인자' }),
    F.text('homeAddr', '주소', { group: '확인자' }),
    F.phone('tel', '연락처', { group: '확인자' }),
    F.text('relation', '사건과의 관계', { group: '확인자', placeholder: '같은 부서 동료' }),
    F.area('attachments', '첨부', { group: '제출', placeholder: '확인자 신분증 사본 1부' }),
    F.date('date', '작성일', { required: true, group: '제출' }),
  ],
  build(ctx) {
    const facts = splitLines(ctx.s('facts'));
    return [
      title('사 실 확 인 서'),
      section('h-who', '확인자'),
      kvRows('who', [['성명', val(ctx, 'name')], ['생년월일', val(ctx, 'birth')], ['연락처', val(ctx, 'tel')], ['관계', val(ctx, 'relation')], ['주소', val(ctx, 'homeAddr')]]),
      section('h-what', '확인 사항'),
      kvRows('subject', [['제목', val(ctx, 'subject')], ['제출처', val(ctx, 'submitTo')]], 1),
      facts.length ? { id: 'facts', type: 'list', ordered: true, items: facts.map((t) => [{ text: t, field: 'facts' }]) } : textOf(ctx, 'facts', 'facts'),
      para(ctx, 'oath', '위 내용은 본인이 직접 보고 들은 사실 그대로이며, 사실과 다를 경우 민사상, 형사상 책임을 지겠습니다.'),
      ...opt(ctx, 'attachments', () => [kvRows('attach', [['첨부', val(ctx, 'attachments')]], 1)]),
      signature(ctx, 'date', [{ title: '확인자', lines: [['성명', 'name']] }]),
      note(ctx, 'n', '※ 법원, 수사기관에 낼 때는 신분증 사본을 붙이고, 필요하면 인감을 찍은 뒤 인감증명서를 함께 냅니다. 거짓으로 작성하면 처벌받을 수 있습니다.'),
    ];
  },
};

/* ══════════════════════════════════════════════
 * 8. 내용증명
 * ══════════════════════════════════════════════ */

export const certifiedLetter: TemplateDef = {
  id: 'certified-letter',
  name: '내용증명',
  category: 'trade',
  summary: '미수금, 계약 해지, 하자 보수 같은 요구를 사실 관계, 요구 사항, 기한, 불이행 시 조치 순으로 정리한 내용증명',
  about: [
    '발신인과 수신인, 제목, 사실 관계, 요구, 기한 순의 정형 구성',
    '청구 금액은 한글 금액과 함께 적어요',
    '기한이 너무 짧거나 거꾸로 들어가면 알려 줘요',
    '우체국 발송에 필요한 부수와 보관 기간을 안내합니다',
  ],
  risk: 'high',
  layout: 'standard',
  company: { name: 'fromName', ceo: 'fromCeo', addr: 'fromAddr', tel: 'fromTel' },
  fields: [
    F.select('kind', '용도', [['payment', '대금 지급 요구'], ['terminate', '계약 해지 통보'], ['repair', '하자 보수 요구'], ['general', '그 밖의 통지']], { group: '제목' }),
    F.text('subject', '제목', { required: true, group: '제목', placeholder: '미지급 용역대금 지급 요청' }),
    F.text('fromName', '발신인(상호 또는 성명)', { required: true, group: '발신인' }),
    F.text('fromCeo', '대표자', { group: '발신인' }),
    F.text('fromAddr', '주소', { required: true, group: '발신인' }),
    F.phone('fromTel', '연락처', { group: '발신인' }),
    F.text('toName', '수신인(상호 또는 성명)', { required: true, group: '수신인' }),
    F.text('toCeo', '대표자', { group: '수신인' }),
    F.text('toAddr', '주소', { required: true, group: '수신인' }),
    F.area('facts', '사실 관계', { required: true, group: '본문', hint: '계약일, 내용, 상대가 하지 않은 일을 줄마다 하나씩', placeholder: '2026년 9월 1일 홈페이지 구축 용역계약을 맺었습니다.\n10월 31일 결과물을 납품하고 검수 확인을 받았습니다.\n잔금 1,320만원이 지급일인 11월 30일이 지나도록 지급되지 않았습니다.' }),
    F.area('demand', '요구 사항', { required: true, group: '본문', placeholder: '미지급 잔금 13,200,000원을 아래 계좌로 지급해 주시기 바랍니다.' }),
    F.money('amount', '청구 금액', { group: '본문', showIf: (v) => (v.kind ?? 'payment') === 'payment' }),
    F.text('account', '입금 계좌', { group: '본문', showIf: (v) => (v.kind ?? 'payment') === 'payment', placeholder: '국민은행 123456-01-234567 (예금주 새벽솔루션)' }),
    F.date('deadline', '이행 기한', { required: true, group: '본문' }),
    F.select('consequence', '기한을 넘기면', [['legal', '법적 조치 예고'], ['soft', '추가 협의 요청']], { group: '본문' }),
    F.date('date', '발송일', { required: true, group: '발송' }),
  ],
  build(ctx) {
    const facts = splitLines(ctx.s('facts'));
    const legal = (ctx.values.consequence ?? 'legal') === 'legal';
    const amt = num(ctx.values.amount);
    return [
      title('내 용 증 명'),
      table(
        'parties',
        ['구분', '상호(성명)', '대표자', '주소'],
        [
          ['발신인', val(ctx, 'fromName', '발신인'), val(ctx, 'fromCeo', '대표자'), val(ctx, 'fromAddr', '주소')],
          ['수신인', val(ctx, 'toName', '수신인'), val(ctx, 'toCeo', '대표자'), val(ctx, 'toAddr', '주소')],
        ],
        { widths: [12, 26, 16, 46], align: ['center', 'left', 'left', 'left'] }
      ),
      { id: 'subject', type: 'paragraph', runs: [{ text: '제목: ', bold: true }, { ...ctx.v('subject'), bold: true }] },
      numbered(ctx, 'greet', ['귀하(귀사)의 무궁한 발전을 기원합니다.']),
      section('h-facts', '사실 관계'),
      facts.length ? { id: 'facts', type: 'list', ordered: true, items: facts.map((t) => [{ text: t, field: 'facts' }]) } : textOf(ctx, 'facts', 'facts'),
      section('h-demand', '요구 사항'),
      textOf(ctx, 'demand', 'demand'),
      ...(amt > 0 ? [callout('amount', '청구 금액', [{ text: amountInWords(amt), field: 'amount' }])] : []),
      ...opt(ctx, 'account', () => [kvRows('account', [['입금 계좌', val(ctx, 'account')]], 1)]),
      para(ctx, 'deadline', '위 요구 사항을 {{deadline|이행 기한}}까지 이행하여 주시기 바랍니다.'),
      para(
        ctx,
        'consequence',
        legal
          ? '기한까지 이행하지 않으면 부득이 지급명령, 소송 등 법적 절차를 진행할 예정이며, 이에 따른 지연손해금과 비용은 귀하(귀사)가 부담하게 됨을 알려 드립니다.'
          : '기한까지 이행이 어려우면 그 사유와 이행 계획을 서면으로 알려 주시기 바랍니다.'
      ),
      signature(ctx, 'date', [{ title: '발신인', self: true, lines: [['상호(성명)', 'fromName'], ['대표자', 'fromCeo']] }]),
      note(ctx, 'post', '※ 같은 내용 3부를 우체국에 가져가 내용증명으로 보내면 발신인, 수신인, 우체국이 1부씩 가집니다. 우체국은 3년간 보관합니다. 내용증명은 통지 사실을 증명할 뿐 그 자체로 강제력은 없습니다.'),
    ];
  },
  validate(v) {
    const issues = dateOrder(v, 'date', 'deadline', '이행 기한이 발송일보다 빠릅니다', 'error');
    const d = daysBetween(trim(v.date), trim(v.deadline));
    if (Number.isFinite(d) && d >= 0 && d < 7) issues.push({ level: 'info', field: 'deadline', message: '수신인이 받는 데 며칠 걸리므로 기한은 보통 발송일로부터 7일에서 14일 뒤로 잡습니다' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 9. 거래명세서
 * ══════════════════════════════════════════════ */

interface LineTax {
  supply: number;
  tax: number;
}

/** 줄마다 공급가액과 세액. 세액은 줄마다 원 단위 버림 */
export function lineTax(r: ItemRow, mode: string): LineTax {
  const q = parseNumber(r.qty);
  const p = parseNumber(r.price);
  if (!Number.isFinite(q) || !Number.isFinite(p)) return { supply: NaN, tax: NaN };
  const amt = Math.round(q * p);
  if (mode === 'included') {
    const supply = Math.round(amt / 1.1);
    return { supply, tax: amt - supply };
  }
  if (mode === 'none') return { supply: amt, tax: 0 };
  return { supply: amt, tax: Math.floor(amt * 0.1) };
}

export function statementTotals(rows: ItemRow[], mode: string) {
  let supply = 0;
  let tax = 0;
  for (const r of rows) {
    const l = lineTax(r, mode);
    if (Number.isFinite(l.supply)) {
      supply += l.supply;
      tax += l.tax;
    }
  }
  return { supply, tax, total: supply + tax };
}

const partyCell = (ctx: Ctx, p: string): Inline[] => {
  const out: Inline[] = [];
  const add = (label: string, f: string, bold = false) => {
    if (out.length) out.push({ text: '\n' });
    out.push({ text: `${label} ` }, { ...ctx.v(f, label), bold });
  };
  add('등록번호', `${p}BizNo`);
  add('상호', `${p}Name`, true);
  add('대표자', `${p}Ceo`);
  add('주소', `${p}Addr`);
  if (ctx.has(`${p}Tel`)) add('연락처', `${p}Tel`);
  if (ctx.has(`${p}Type`) || ctx.has(`${p}Item`)) {
    out.push({ text: '\n업태 ' }, ctx.v(`${p}Type`, '업태'), { text: '  종목 ' }, ctx.v(`${p}Item`, '종목'));
  }
  return out;
};

export const transactionStatement: TemplateDef = {
  id: 'transaction-statement',
  name: '거래명세서',
  category: 'trade',
  summary: '공급자와 공급받는자, 월일별 품목과 수량, 단가를 넣으면 줄마다 공급가액과 세액, 합계와 잔액까지 계산되는 거래명세서',
  about: [
    '줄마다 공급가액과 세액(10%, 원 단위 버림)을 따로 계산해요',
    '전잔금과 입금액을 넣으면 이번 잔액까지 나옵니다',
    '공급자 보관용과 공급받는자 보관용을 골라 찍어요',
    '사업자등록번호 체크섬이 틀리면 알려 줘요',
  ],
  risk: 'low',
  layout: 'trade',
  fields: [
    F.date('date', '거래일', { required: true, group: '기본 정보' }),
    F.text('docNo', '번호', { group: '기본 정보', placeholder: 'TS-2026-0412' }),
    F.select('copy', '보관용', [['buyer', '공급받는자 보관용'], ['supplier', '공급자 보관용']], { group: '기본 정보' }),
    F.text('supName', '공급자 상호', { required: true, group: '공급자' }),
    F.bizno('supBizNo', '공급자 등록번호', { required: true, group: '공급자', placeholder: '123-45-67890' }),
    F.text('supCeo', '공급자 대표자', { group: '공급자' }),
    F.text('supAddr', '공급자 주소', { group: '공급자' }),
    F.text('supType', '업태', { group: '공급자', placeholder: '도소매' }),
    F.text('supItem', '종목', { group: '공급자', placeholder: '사무용품' }),
    F.phone('supTel', '공급자 연락처', { group: '공급자' }),
    F.text('buyName', '공급받는자 상호', { required: true, group: '공급받는자' }),
    F.bizno('buyBizNo', '공급받는자 등록번호', { group: '공급받는자' }),
    F.text('buyCeo', '공급받는자 대표자', { group: '공급받는자' }),
    F.text('buyAddr', '공급받는자 주소', { group: '공급받는자' }),
    F.items(
      'items',
      '품목',
      [
        col('day', '월일', 'text', { width: 8, align: 'center' }),
        col('name', '품목', 'text', { width: 21, required: true }),
        col('spec', '규격', 'text', { width: 10 }),
        col('qty', '수량', 'number', { width: 7, required: true }),
        col('price', '단가', 'money', { width: 12, required: true }),
      ],
      { required: true, group: '품목', emptyRows: 5 }
    ),
    F.select('vat', '부가세', VAT_OPTIONS, { group: '품목' }),
    F.money('prevBalance', '전잔금', { group: '잔액' }),
    F.money('received', '입금액', { group: '잔액' }),
    F.text('receiver', '인수자', { group: '잔액', placeholder: '받은 사람 이름' }),
  ],
  build(ctx) {
    const mode = String(ctx.values.vat ?? 'separate');
    const t = statementTotals(ctx.items('items'), mode);
    const prev = num(ctx.values.prevBalance);
    const recv = num(ctx.values.received);
    const balance = prev + t.total - recv;
    const copy = ctx.values.copy === 'supplier' ? '공급자 보관용' : '공급받는자 보관용';
    const foot: KvRow[] = [
      { label: '공급가액', value: [{ text: formatWon(t.supply) }] },
      { label: mode === 'none' ? '세액(면세)' : '세액', value: [{ text: formatWon(t.tax) }] },
      { label: '합계', value: [{ text: formatWon(t.total), bold: true }] },
    ];
    return [
      title('거 래 명 세 서'),
      kvRows('meta', [['거래일', val(ctx, 'date')], ['번호', [ctx.v('docNo'), { text: `  (${copy})` }]]]),
      table('parties', ['공급자', '공급받는자'], [[partyCell(ctx, 'sup'), partyCell(ctx, 'buy')]], { widths: [50, 50] }),
      callout('total', '합계 금액', t.total > 0 ? [{ text: amountInWords(t.total) }] : [{ text: '[품목을 넣으면 자동 계산]', placeholder: true }]),
      itemsTable(ctx, 'items', 'items', {
        foot,
        extra: [
          { label: '공급가액', width: 14, value: (r) => (Number.isFinite(lineTax(r, mode).supply) ? formatNumber(lineTax(r, mode).supply) : '') },
          { label: '세액', width: 14, value: (r) => (Number.isFinite(lineTax(r, mode).tax) ? formatNumber(lineTax(r, mode).tax) : '') },
        ],
      }),
      ...(prev > 0 || recv > 0
        ? [
            table(
              'balance',
              ['전잔금', '이번 합계', '입금액', '잔액', '인수자'],
              [[won(prev, 'prevBalance', '0원'), won(t.total), won(recv, 'received', '0원'), [{ text: formatWon(balance), bold: true }], [ctx.v('receiver', '인수자'), { text: ' (인)' }]]],
              { widths: [19, 19, 19, 19, 24], align: ['right', 'right', 'right', 'right', 'center'] }
            ),
          ]
        : [kvRows('receive', [['인수자', [ctx.v('receiver', '인수자'), { text: '  (인)' }]]], 1)]),
    ];
  },
};

/* ══════════════════════════════════════════════
 * 10. 합의서
 * ══════════════════════════════════════════════ */

const partyFields = (p: 'a' | 'b', who: string) => [
  F.text(`${p}Name`, `${who} 상호 또는 성명`, { required: true, group: who }),
  F.text(`${p}Id`, '사업자등록번호 또는 생년월일', { group: who }),
  F.text(`${p}Addr`, '주소', { group: who }),
  F.phone(`${p}Tel`, '연락처', { group: who }),
];

const partyTable = (ctx: Ctx, aLabel: string, bLabel: string) =>
  table(
    'parties',
    ['구분', '상호(성명)', '등록번호, 생년월일', '연락처', '주소'],
    [
      [aLabel, val(ctx, 'aName', '성명'), val(ctx, 'aId', '등록번호'), val(ctx, 'aTel', '연락처'), val(ctx, 'aAddr', '주소')],
      [bLabel, val(ctx, 'bName', '성명'), val(ctx, 'bId', '등록번호'), val(ctx, 'bTel', '연락처'), val(ctx, 'bAddr', '주소')],
    ],
    { widths: [10, 22, 20, 16, 32], align: ['center', 'left', 'left', 'left', 'left'] }
  );

export const settlementAgreement: TemplateDef = {
  id: 'settlement-agreement',
  name: '합의서',
  category: 'trade',
  summary: '분쟁이나 사고의 경위, 합의 내용, 합의금과 지급 방법, 더 이상 다투지 않는다는 조항을 갖춘 합의서',
  about: [
    '갑과 을의 신원, 사건 개요, 합의 내용을 조항으로 정리해요',
    '합의금을 넣으면 한글 금액과 지급 기한, 방법이 들어갑니다',
    '부제소, 처벌불원 조항을 골라 넣을 수 있어요',
    '합의금 지급 전에 효력이 생기지 않도록 조건을 걸 수 있어요',
  ],
  risk: 'high',
  layout: 'contract',
  fields: [
    F.select('kind', '합의 종류', [['damage', '손해배상 합의'], ['dispute', '분쟁 해결 합의'], ['general', '일반 합의']], { group: '개요' }),
    F.text('matter', '사건명', { required: true, group: '개요', placeholder: '2026년 12월 3일 차량 접촉 사고' }),
    F.area('background', '사건 개요', { required: true, group: '개요' }),
    ...partyFields('a', '갑'),
    ...partyFields('b', '을'),
    F.area('terms', '합의 내용', { required: true, group: '합의 내용', hint: '줄마다 하나씩' }),
    F.money('amount', '합의금', { group: '합의금' }),
    F.select('payer', '지급하는 쪽', [['a', '갑'], ['b', '을']], { group: '합의금' }),
    F.date('payDate', '지급 기한', { group: '합의금' }),
    F.text('payMethod', '지급 방법', { group: '합의금', placeholder: '을 명의 계좌로 일시 이체' }),
    F.select('noSuit', '민사 청구 포기(부제소)', [['yes', '넣기'], ['no', '빼기']], { group: '조항' }),
    F.select('noPunish', '처벌을 원하지 않음(처벌불원)', [['no', '빼기'], ['yes', '넣기']], { group: '조항', hint: '형사 사건일 때만' }),
    F.date('date', '작성일', { required: true, group: '서명' }),
  ],
  build(ctx) {
    const art = articles(ctx, 'art');
    const amt = num(ctx.values.amount);
    const payer = ctx.values.payer === 'b' ? '을' : '갑';
    const payee = payer === '갑' ? '을' : '갑';
    return [
      title('합 의 서'),
      partyTable(ctx, '갑', '을'),
      kvRows('matter', [['사건', val(ctx, 'matter')]], 1),
      para(ctx, 'intro', '갑과 을은 위 사건에 관하여 다음과 같이 합의한다.'),
      ...art('background', '사건 개요', '{{background|사건 개요}}'),
      ...art('terms', '합의 내용', splitLines(ctx.s('terms')).length ? splitLines(ctx.s('terms')) : ['[합의 내용]']),
      ...(amt > 0
        ? art('pay', '합의금', [
            `${payer}은 ${payee}에게 합의금으로 ${amountInWords(amt)}을 {{payDate|지급 기한}}까지 {{payMethod|지급 방법}}으로 지급한다.`,
            `${payer}이 위 기한까지 합의금을 지급하지 않으면 ${payee}은 이 합의를 해제할 수 있다.`,
          ])
        : []),
      ...(ctx.values.noSuit === 'no' ? [] : art('nosuit', '부제소', `갑과 을은 이 합의로 위 사건에 관한 모든 분쟁이 끝났음을 확인하고, 앞으로 이 사건과 관련하여 서로 민사상 청구를 하거나 이의를 제기하지 않는다.${amt > 0 ? ' 다만 합의금이 모두 지급된 때에 효력이 생긴다.' : ''}`)),
      ...(ctx.values.noPunish === 'yes' ? art('nopunish', '처벌불원', `${payee}은 ${payer}에 대한 형사 처벌을 원하지 않으며, 이미 제출한 고소가 있으면 취하한다.`) : []),
      ...art('effect', '효력', '이 합의서는 갑과 을이 서명 또는 날인한 날부터 효력이 생기며, 2부를 작성하여 각 1부씩 보관한다.'),
      signature(ctx, 'date', [
        { title: '갑', lines: [['상호(성명)', 'aName'], ['주소', 'aAddr']] },
        { title: '을', lines: [['상호(성명)', 'bName'], ['주소', 'bAddr']] },
      ]),
    ];
  },
  validate(v) {
    const issues = dateOrder(v, 'date', 'payDate', '지급 기한이 작성일보다 빠릅니다');
    if (num(v.amount) > 0 && !trim(v.payDate)) issues.push({ level: 'warning', field: 'payDate', message: '합의금이 있으면 지급 기한을 적어야 다툼이 줄어듭니다' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 11. 각서
 * ══════════════════════════════════════════════ */

export const pledgeLetter: TemplateDef = {
  id: 'pledge-letter',
  name: '각서',
  category: 'trade',
  summary: '지킬 일과 기한, 지키지 않았을 때 책임을 적고 서명하는 각서. 금전 약속이면 금액과 연대보증인까지',
  about: [
    '약속할 내용을 줄마다 적으면 번호를 붙여요',
    '금액이 있으면 한글 금액과 기한을 함께 적습니다',
    '연대보증인을 넣을 수 있어요',
    '강제집행까지 필요하면 공정증서로 만들도록 안내합니다',
  ],
  risk: 'high',
  layout: 'standard',
  fields: [
    F.select('kind', '종류', [['money', '돈을 갚는 약속'], ['conduct', '행동 약속(재발 방지 등)'], ['general', '그 밖의 약속']], { group: '내용' }),
    F.text('recipient', '받는 사람', { required: true, group: '내용' }),
    F.area('promises', '약속 내용', { required: true, group: '내용', hint: '줄마다 하나씩' }),
    F.money('amount', '금액', { group: '내용', showIf: (v) => (v.kind ?? 'money') === 'money' }),
    F.date('deadline', '이행 기한', { group: '내용' }),
    F.area('penalty', '지키지 않으면', { group: '내용', placeholder: '남은 금액 전부를 즉시 갚고, 연 12%의 지연이자를 더하여 지급합니다.' }),
    F.text('name', '작성자 성명', { required: true, group: '작성자' }),
    F.date('birth', '생년월일', { group: '작성자' }),
    F.text('homeAddr', '주소', { group: '작성자' }),
    F.phone('tel', '연락처', { group: '작성자' }),
    F.text('guarantor', '연대보증인 성명', { group: '연대보증인', hint: '없으면 비워 두세요' }),
    F.text('guarantorAddr', '연대보증인 주소', { group: '연대보증인' }),
    F.phone('guarantorTel', '연대보증인 연락처', { group: '연대보증인' }),
    F.date('date', '작성일', { required: true, group: '서명' }),
  ],
  build(ctx) {
    const promises = splitLines(ctx.s('promises'));
    const amt = num(ctx.values.amount);
    const parties: Array<{ title: string; lines: Array<[string, string]> }> = [{ title: '작성자', lines: [['성명', 'name'], ['생년월일', 'birth'], ['주소', 'homeAddr'], ['연락처', 'tel']] }];
    if (ctx.has('guarantor')) parties.push({ title: '연대보증인', lines: [['성명', 'guarantor'], ['주소', 'guarantorAddr'], ['연락처', 'guarantorTel']] });
    return [
      title('각 서'),
      para(ctx, 'to', '{{recipient|받는 사람}} 귀하'),
      para(ctx, 'intro', '본인 {{name|작성자}}은(는) 다음 사항을 틀림없이 이행할 것을 각서합니다.'),
      promises.length ? { id: 'promises', type: 'list', ordered: true, items: promises.map((t) => [{ text: t, field: 'promises' }]) } : textOf(ctx, 'promises', 'promises'),
      ...(amt > 0 || ctx.has('deadline')
        ? [kvRows('terms', [...(amt > 0 ? [['금액', [{ text: amountInWords(amt), field: 'amount' }]] as [string, Inline[]]] : []), ['이행 기한', val(ctx, 'deadline')]], 1)]
        : []),
      ...opt(ctx, 'penalty', () => [section('h-penalty', '지키지 않으면'), textOf(ctx, 'penalty', 'penalty')]),
      ...(ctx.has('guarantor') ? [para(ctx, 'guar', '연대보증인 {{guarantor}}은(는) 작성자가 위 사항을 이행하지 않으면 작성자와 연대하여 책임을 집니다.')] : []),
      signature(ctx, 'date', parties),
      note(ctx, 'n', '※ 각서만으로는 바로 강제집행을 할 수 없습니다. 돈을 갚는 약속을 확실히 하려면 공증사무소에서 집행력 있는 공정증서로 만드세요. 보증은 보증인이 기명날인 또는 서명한 서면이어야 효력이 있습니다(민법 제428조의2).'),
    ];
  },
  validate(v) {
    const issues = dateOrder(v, 'date', 'deadline', '이행 기한이 작성일보다 빠릅니다');
    if ((v.kind ?? 'money') === 'money' && !num(v.amount)) issues.push({ level: 'warning', field: 'amount', message: '돈을 갚는 약속이면 금액을 적어야 합니다' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 12. 품의서
 * ══════════════════════════════════════════════ */

export const approvalRequest: TemplateDef = {
  id: 'approval-request',
  name: '품의서',
  category: 'ops',
  summary: '구매, 계약, 지출을 결재받는 품의서. 세부 내역 금액과 부가세, 예산 잔액, 기대 효과를 한 장에',
  about: [
    '세부 내역을 넣으면 공급가액, 부가세, 품의 금액이 계산돼요',
    '예산액과 이미 쓴 금액을 넣으면 집행 후 잔액이 나옵니다',
    '예산을 넘으면 알려 줘요',
    '결재선을 3단계나 4단계로 골라요',
  ],
  risk: 'low',
  layout: 'report',
  fields: [
    F.text('docNo', '문서 번호', { group: '기본 정보', placeholder: '경영지원-2026-112' }),
    F.date('date', '기안일', { required: true, group: '기본 정보' }),
    F.text('dept', '기안 부서', { required: true, group: '기본 정보' }),
    F.text('drafter', '기안자', { required: true, group: '기본 정보' }),
    F.select('line', '결재선', [['3', '담당, 팀장, 대표'], ['4', '담당, 팀장, 본부장, 대표']], { group: '기본 정보' }),
    F.text('subject', '제목', { required: true, group: '품의 내용', placeholder: '업무용 노트북 구매 품의' }),
    F.area('purpose', '품의 사유', { required: true, group: '품의 내용' }),
    F.items(
      'items',
      '세부 내역',
      [col('name', '항목', 'text', { width: 30, required: true }), col('spec', '내용', 'text', { width: 22 }), col('qty', '수량', 'number', { width: 10, required: true }), col('price', '단가', 'money', { width: 18, required: true })],
      { required: true, group: '세부 내역', emptyRows: 3 }
    ),
    F.select('vat', '부가세', VAT_OPTIONS, { group: '세부 내역' }),
    F.text('vendor', '거래처', { group: '집행' }),
    F.date('execDate', '집행 예정일', { group: '집행' }),
    F.text('payMethod', '지급 방법', { group: '집행', placeholder: '법인카드' }),
    F.text('budgetItem', '예산 과목', { group: '예산', placeholder: '비품 구입비' }),
    F.money('budget', '예산액', { group: '예산' }),
    F.money('spent', '이미 쓴 금액', { group: '예산' }),
    F.area('effect', '기대 효과', { group: '그 밖' }),
    F.area('attachments', '붙임', { group: '그 밖', placeholder: '견적서 2부' }),
  ],
  build(ctx) {
    const mode = String(ctx.values.vat ?? 'separate');
    const t = totals(ctx.items('items'), 'qty', 'price', mode);
    const budget = num(ctx.values.budget);
    const spent = num(ctx.values.spent);
    const roles = ctx.values.line === '4' ? ['담당', '팀장', '본부장', '대표'] : ['담당', '팀장', '대표'];
    return [
      title('품 의 서'),
      approval(roles),
      kvRows('meta', [['문서 번호', val(ctx, 'docNo')], ['기안일', val(ctx, 'date')], ['기안 부서', val(ctx, 'dept')], ['기안자', val(ctx, 'drafter')]]),
      kvRows('subject', [['제목', [{ ...ctx.v('subject'), bold: true }]]], 1),
      callout('amount', '품의 금액', t.total > 0 ? [{ text: amountInWords(t.total) }] : [{ text: '[세부 내역을 넣으면 자동 계산]', placeholder: true }]),
      section('h-1', '1. 품의 사유'),
      listOr(ctx, 'purpose', 'purpose'),
      section('h-2', '2. 세부 내역'),
      itemsTable(ctx, 'items', 'items', { numbered: true, foot: totalsFoot(t, mode), extra: [{ label: '금액', width: 18, value: lineAmount('qty', 'price') }] }),
      ...(ctx.has('vendor') || ctx.has('execDate') || ctx.has('payMethod')
        ? [section('h-3', '3. 집행 계획'), kvRows('exec', [['거래처', val(ctx, 'vendor')], ['집행 예정일', val(ctx, 'execDate')], ['지급 방법', val(ctx, 'payMethod')]])]
        : []),
      ...(budget > 0
        ? [
            section('h-4', '4. 예산'),
            table(
              'budget',
              ['예산 과목', '예산액', '이미 쓴 금액', '이번 집행', '집행 후 잔액'],
              [[val(ctx, 'budgetItem'), won(budget), won(spent, 'spent', '0원'), won(t.total), [{ text: formatWon(budget - spent - t.total), bold: budget - spent - t.total < 0 }]]],
              { widths: [24, 19, 19, 19, 19], align: ['left', 'right', 'right', 'right', 'right'] }
            ),
          ]
        : []),
      ...opt(ctx, 'effect', () => [section('h-5', '5. 기대 효과'), listOr(ctx, 'effect', 'effect')]),
      para(ctx, 'close', '위와 같이 품의하오니 재가하여 주시기 바랍니다.'),
      ...opt(ctx, 'attachments', () => [kvRows('attach', [['붙임', val(ctx, 'attachments')]], 1)]),
    ];
  },
  validate(v) {
    const t = totals(rowsOf(v, 'items'), 'qty', 'price', String(v.vat ?? 'separate'));
    const budget = num(v.budget);
    if (budget > 0 && budget - num(v.spent) - t.total < 0) return [{ level: 'warning', field: 'budget', message: `예산 잔액이 ${formatWon(t.total - (budget - num(v.spent)))} 모자랍니다` }];
    return [];
  },
};

/* ══════════════════════════════════════════════
 * 13. 공문
 * ══════════════════════════════════════════════ */

/** 줄 끝에 마침표가 없으면 붙인다 */
const period = (s: string) => (/[.。]$/.test(s) ? s : `${s}.`);

export const officialLetter: TemplateDef = {
  id: 'official-letter',
  name: '공문',
  category: 'org',
  summary: '수신, 경유, 제목, 번호 매긴 본문, 붙임과 "끝" 표시, 발신 명의, 시행 번호와 연락처까지 갖춘 기업 공문',
  about: [
    '행정 공문서 작성 규칙(본문 번호, 붙임, 끝 표시)을 따라요',
    '본문을 줄마다 적으면 1. 2. 번호가 붙고 마지막에 "끝."이 들어갑니다',
    '회사 정보와 직인이 있으면 발신 명의에 바로 찍혀요',
    '기안자, 검토자, 결재권자와 시행 번호를 아래에 적어요',
  ],
  risk: 'low',
  layout: 'standard',
  company: { name: 'company', ceo: 'ceo', addr: 'addr', tel: 'tel', email: 'email' },
  fields: [
    F.text('company', '발신 기관(회사명)', { required: true, group: '발신' }),
    F.text('ceo', '대표자', { group: '발신' }),
    F.text('addr', '주소', { group: '발신' }),
    F.phone('tel', '전화', { group: '발신' }),
    F.phone('fax', '팩스', { group: '발신' }),
    F.email('email', '이메일', { group: '발신' }),
    F.text('to', '수신', { required: true, group: '수신', placeholder: '한빛디자인 대표이사' }),
    F.text('attn', '참조', { group: '수신', placeholder: '경영지원팀장' }),
    F.text('via', '경유', { group: '수신' }),
    F.text('subject', '제목', { required: true, group: '본문', placeholder: '2027년 단가 조정 안내' }),
    F.text('related', '관련', { group: '본문', placeholder: '당사 공문 제2026-087호(2026. 11. 3.)' }),
    F.area('body', '본문', { required: true, group: '본문', hint: '줄마다 한 항목. 번호는 자동으로 붙어요' }),
    F.area('attachments', '붙임', { group: '본문', placeholder: '2027년 단가표 1부\n변경 계약서(안) 1부', hint: '줄마다 하나씩' }),
    F.text('docNo', '시행 번호', { group: '시행', placeholder: '경영지원-2026-112' }),
    F.date('date', '시행일', { required: true, group: '시행' }),
    F.text('drafter', '기안자', { group: '시행' }),
    F.text('reviewer', '검토자', { group: '시행' }),
    F.text('approver', '결재권자', { group: '시행' }),
  ],
  build(ctx) {
    const body = [...(ctx.has('related') ? [`관련: ${ctx.s('related')}`] : []), ...splitLines(ctx.s('body'))];
    const attach = splitLines(ctx.s('attachments'));
    const items: Inline[][] = body.length ? body.map((t, i) => [{ text: t, field: i === 0 && ctx.has('related') ? 'related' : 'body' }]) : [[ctx.v('body')]];
    // 붙임이 없으면 본문 마지막 줄 뒤에 "끝."
    if (!attach.length && body.length) items[items.length - 1] = [...items[items.length - 1], { text: '  끝.' }];
    const attachRuns: Inline[] = attach.flatMap((a, i) => [
      { text: i === 0 ? '붙임  ' : '\n        ' },
      { text: `${attach.length > 1 ? `${i + 1}. ` : ''}${period(a)}`, field: 'attachments' },
      ...(i === attach.length - 1 ? [{ text: '  끝.' }] : []),
    ]);
    return [
      title(ctx.s('company') || '[발신 기관]'),
      kvRows(
        'head',
        [
          ['수신', [ctx.v('to'), ...(ctx.has('attn') ? [{ text: '  (참조: ' }, ctx.v('attn'), { text: ')' }] : [])]],
          ...(ctx.has('via') ? [['(경유)', val(ctx, 'via')] as [string, Inline[]]] : []),
          ['제목', [{ ...ctx.v('subject'), bold: true }]],
        ],
        1
      ),
      { id: 'body', type: 'list', ordered: true, items },
      ...(attach.length ? [{ id: 'attach', type: 'paragraph', runs: attachRuns } as Block] : []),
      signature(ctx, null, [{ title: '발신 명의', self: true, lines: [['기관', 'company'], ['대표', 'ceo']] }]),
      table('chain', ['기안자', '검토자', '결재권자'], [[val(ctx, 'drafter', '기안자'), val(ctx, 'reviewer', '검토자'), val(ctx, 'approver', '결재권자')]], { widths: [34, 33, 33], align: ['center', 'center', 'center'] }),
      kvRows('foot', [
        ['시행', [ctx.v('docNo', '시행 번호'), { text: ' (' }, ctx.v('date', '시행일'), { text: ')' }]],
        ['접수', [{ text: '' }]],
        ['주소', val(ctx, 'addr')],
        ['전화', val(ctx, 'tel')],
        ['팩스', val(ctx, 'fax')],
        ['이메일', val(ctx, 'email')],
      ]),
    ];
  },
};

export const KR2 = [
  employmentCert,
  careerCert,
  payslip,
  resignation,
  apologyStatement,
  incidentStatement,
  factConfirmation,
  certifiedLetter,
  transactionStatement,
  settlementAgreement,
  pledgeLetter,
  approvalRequest,
  officialLetter,
];

/* ── 예시 값(가상 회사와 인물) ───────────────────── */

const CO = { company: '새벽솔루션', ceo: '박서준', bizNo: '220-81-62517', addr: '서울특별시 마포구 월드컵로 12, 5층', tel: '0212345678' };

export const KR2_SAMPLES: Record<string, Values> = {
  'employment-certificate': {
    docNo: '제2026-118호', issueDate: '2026-12-22', purpose: '금융기관 제출용',
    name: '이도윤', birth: '1996-04-18', homeAddr: '서울특별시 은평구 통일로 684',
    dept: '제품개발팀', position: '선임', joinDate: '2023-03-02', duty: '웹 서비스 프론트엔드 개발',
    ...CO,
  },
  'career-certificate': {
    docNo: '제2026-119호', issueDate: '2026-12-22', purpose: '회사 제출용',
    name: '정하은', birth: '1994-07-02', homeAddr: '서울특별시 서대문구 연희로 30',
    joinDate: '2021-01-04', leaveDate: '2026-11-30',
    career: [
      { from: '2021-01-04', to: '2023-02-28', dept: '경영지원팀', position: '사원', duty: '회계, 급여 지급' },
      { from: '2023-03-01', to: '2026-11-30', dept: '경영지원팀', position: '대리', duty: '결산, 세무 신고, 4대보험 관리' },
    ],
    ...CO,
  },
  payslip: {
    payMonth: '2026년 12월', payDate: '2026-12-25', company: '새벽솔루션', ceo: '박서준', bizNo: '220-81-62517',
    name: '이도윤', empNo: 'SW-0231', dept: '제품개발팀', position: '선임',
    earnings: [
      { name: '기본급', amount: '3000000', calc: '' },
      { name: '연장근로수당', amount: '216000', calc: '8시간 × 18,000원 × 1.5' },
      { name: '식대', amount: '200000', calc: '비과세' },
      { name: '직책수당', amount: '100000', calc: '' },
    ],
    nontax: '200000', insMode: 'auto', incomeTax: '84850',
    workDays: '22', workHours: '184', overtime: '8',
  },
  resignation: {
    name: '정하은', dept: '경영지원팀', position: '대리', joinDate: '2021-01-04', retireDate: '2027-01-31', reason: '이직',
    reasonDetail: '새로운 분야에서 경력을 쌓고자 합니다.', handover: '결산 자료와 세무 일정 인수인계서 작성\n후임자와 2주간 함께 근무하며 인계',
    secret: 'yes', submitDate: '2026-12-22', company: '새벽솔루션', ceo: '박서준',
  },
  'apology-statement': {
    name: '김민수', dept: '영업팀', position: '주임', incidentDate: '2026-12-18', place: '본사 영업팀',
    incident: '12월 18일 한빛디자인에 견적서를 보내면서 다른 고객사의 견적서를 잘못 첨부해 보냈습니다. 다음 날 아침 한빛디자인의 연락을 받고 알게 되었습니다.',
    cause: '보내기 전에 첨부 파일의 받는 곳과 내용을 확인하지 않았습니다.\n파일 이름에 고객사 이름을 넣지 않아 헷갈렸습니다.',
    damage: '다른 고객사의 단가 정보가 외부에 노출되었습니다.',
    response: '같은 날 두 고객사에 전화와 이메일로 사과하고, 잘못 보낸 파일의 삭제 확인을 받았습니다.',
    prevention: '견적서 파일 이름에 고객사 이름과 날짜를 넣겠습니다\n외부로 파일을 보내기 전 팀장 또는 동료와 함께 확인하겠습니다\n메일 보내기 취소 기능(10초)을 켜 두겠습니다',
    date: '2026-12-22', to: '대표이사',
  },
  'incident-statement': {
    subject: '물류센터 출고 지연 경위', incidentDate: '2026-12-15', place: '김포 물류센터', name: '최유진', dept: '물류팀', related: '물류팀 김민수, 협력 운송사 기사 1명',
    overview: '12월 15일 오전 출고 예정이던 주문 128건이 오후 4시에 출고되어, 고객 배송이 하루 늦어졌습니다.',
    timeline: [
      { time: '08:30', what: '출고 작업 시작, 송장 출력기 오류 발생' },
      { time: '09:10', what: '예비 출력기로 교체했으나 드라이버 문제로 출력 불가' },
      { time: '11:40', what: '장비 업체 방문 수리 완료' },
      { time: '16:00', what: '128건 출고 완료, 고객 안내 문자 발송' },
    ],
    cause: '주 출력기와 예비 출력기의 드라이버 버전이 달라 예비 장비가 바로 작동하지 않았습니다.',
    response: '지연 고객 128명에게 안내 문자와 배송비 쿠폰을 보냈습니다.',
    plan: '예비 출력기를 매주 월요일 시험 가동\n장비 업체와 4시간 내 방문 계약 체결',
    date: '2026-12-16', to: '대표이사',
  },
  'fact-confirmation': {
    subject: '2026년 근무 사실 확인', submitTo: '서울지방고용노동청',
    facts: '확인자는 2025년 3월부터 2026년 10월까지 새벽솔루션 제품개발팀에서 이도윤과 함께 근무하였습니다.\n이도윤은 위 기간 동안 평일 오전 9시부터 오후 6시까지 사무실에 출근하여 근무하였습니다.\n2026년 8월 한 달 동안 이도윤이 매주 2일 이상 오후 9시 이후까지 일한 것을 직접 보았습니다.',
    name: '한지우', birth: '1993-11-05', homeAddr: '서울특별시 마포구 성미산로 21', tel: '01022223333', relation: '같은 팀 동료',
    attachments: '확인자 신분증 사본 1부', date: '2026-12-22',
  },
  'certified-letter': {
    kind: 'payment', subject: '미지급 용역대금 지급 요청',
    fromName: '새벽솔루션', fromCeo: '박서준', fromAddr: '서울특별시 마포구 월드컵로 12, 5층', fromTel: '0212345678',
    toName: '가람커머스', toCeo: '오세훈', toAddr: '경기도 성남시 분당구 판교역로 166',
    facts: '2026년 9월 1일 귀사와 쇼핑몰 구축 용역계약(계약금액 2,200만원)을 맺었습니다.\n당사는 10월 31일 결과물을 납품하고 11월 5일 귀사의 검수 확인을 받았습니다.\n잔금 13,200,000원의 지급일은 11월 30일이었으나, 현재까지 지급되지 않았습니다.',
    demand: '미지급 잔금 13,200,000원을 아래 계좌로 지급해 주시기 바랍니다.', amount: '13200000', account: '국민은행 123456-01-234567 (예금주 새벽솔루션)',
    deadline: '2027-01-09', consequence: 'legal', date: '2026-12-22',
  },
  'transaction-statement': {
    date: '2026-12-22', docNo: 'TS-2026-0412', copy: 'buyer',
    supName: '동방사무기기', supBizNo: '214-87-65321', supCeo: '윤재석', supAddr: '서울특별시 중구 을지로 100', supType: '도소매', supItem: '사무용품', supTel: '0233334444',
    buyName: '새벽솔루션', buyBizNo: '105-81-87446', buyCeo: '박서준', buyAddr: '서울특별시 마포구 월드컵로 12',
    items: [
      { day: '12/22', name: 'A4 복사용지', spec: '80g 2,500매', qty: '10', price: '24000' },
      { day: '12/22', name: '토너 카트리지', spec: '검정', qty: '3', price: '68000' },
      { day: '12/22', name: '파일 박스', spec: 'A4', qty: '20', price: '3500' },
    ],
    vat: 'separate', prevBalance: '450000', received: '450000', receiver: '정하은',
  },
  'settlement-agreement': {
    kind: 'damage', matter: '2026년 12월 3일 주차장 차량 접촉 사고',
    background: '2026년 12월 3일 오후 2시경 서울 마포구 월드컵로 12 지하주차장에서 갑의 차량이 후진하다 주차 중이던 을의 차량 앞범퍼를 파손하였다.',
    aName: '김지훈', aId: '1988-02-14', aAddr: '서울특별시 마포구 망원로 15', aTel: '01011112222',
    bName: '이서연', bId: '1991-09-30', bAddr: '서울특별시 서대문구 연희로 30', bTel: '01033334444',
    terms: '갑은 이 사고의 책임이 갑에게 있음을 인정한다.\n을의 차량 수리는 을이 정한 정비소에서 하고, 그 비용은 아래 합의금으로 갈음한다.',
    amount: '850000', payer: 'a', payDate: '2026-12-31', payMethod: '을 명의 계좌로 일시 이체', noSuit: 'yes', noPunish: 'no', date: '2026-12-22',
  },
  'pledge-letter': {
    kind: 'money', recipient: '박서준', promises: '2026년 6월 1일 빌린 돈 5,000,000원을 아래 기한까지 모두 갚겠습니다.\n매월 25일 1,000,000원씩 5회에 나누어 갚겠습니다.',
    amount: '5000000', deadline: '2027-05-25', penalty: '두 번 이상 갚지 않으면 남은 금액 전부를 즉시 갚고, 연 12%의 지연이자를 더하여 지급하겠습니다.',
    name: '김지훈', birth: '1988-02-14', homeAddr: '서울특별시 마포구 망원로 15', tel: '01011112222', date: '2026-12-22',
  },
  'approval-request': {
    docNo: '경영지원-2026-112', date: '2026-12-22', dept: '경영지원팀', drafter: '정하은', line: '3',
    subject: '신규 입사자 업무용 노트북 구매 품의',
    purpose: '2027년 1월 입사 예정인 개발자 4명의 업무용 노트북이 필요합니다.\n기존 재고 장비는 사양이 낮아 개발 업무에 쓰기 어렵습니다.',
    items: [
      { name: '노트북', spec: '16GB, 512GB', qty: '4', price: '1650000' },
      { name: '27인치 모니터', spec: 'QHD', qty: '4', price: '280000' },
    ],
    vat: 'separate', vendor: '동방사무기기', execDate: '2026-12-28', payMethod: '법인카드',
    budgetItem: '비품 구입비', budget: '12000000', spent: '2400000',
    effect: '입사 첫날부터 개발 환경을 갖춰 업무 적응 기간을 줄입니다', attachments: '견적서 2부',
  },
  'official-letter': {
    company: '새벽솔루션', ceo: '박서준', addr: '서울특별시 마포구 월드컵로 12, 5층', tel: '0212345678', email: 'office@saebyeok.co.kr',
    to: '한빛디자인 대표이사', attn: '경영지원팀장', subject: '2027년 유지보수 단가 조정 안내',
    related: '귀사와 당사 간 홈페이지 유지보수 계약(2026. 1. 2.)',
    body: '귀사의 무궁한 발전을 기원합니다.\n인건비와 서버 비용 상승에 따라 2027년 1월부터 월 유지보수 단가를 300,000원에서 330,000원으로 조정하고자 합니다.\n조정 내용에 의견이 있으시면 2027년 1월 9일까지 회신하여 주시기 바랍니다.',
    attachments: '2027년 단가표 1부\n변경 계약서(안) 1부',
    docNo: '경영지원-2026-112', date: '2026-12-22', drafter: '정하은', reviewer: '이도윤', approver: '박서준',
  },
};
