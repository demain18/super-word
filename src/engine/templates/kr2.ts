/**
 * 한국 양식 2차(13종). 2026-12 검색 수요 조사(docs/TEMPLATES.md)에서 수요는 큰데 빠져 있던 양식.
 * 증명서, 명세서, 법률 서신, 사내 보고 서식으로 나뉜다.
 */
import type { Block, Inline, Issue, ItemRow, KvRow, TemplateDef, Values } from '../types';
import { amountInWords, daysBetween, formatDateKo, formatDecimal, formatNumber, formatWon, parseDate, parseNumber } from '../format';
import {
  F,
  VAT_OPTIONS,
  approval,
  articles,
  barRow,
  bodyCell,
  callout,
  col,
  form,
  formGroup,
  issuerSignature,
  itemsTable,
  lineAmount,
  lines,
  note,
  numbered,
  para,
  repTitle,
  section,
  signature,
  splitLines,
  table,
  textCell,
  textOf,
  title,
  totals,
  totalsFoot,
  won,
  type Pair,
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

/** 증명서 끝의 회사 확인란: 발급일, 회사 이름, 대표자 */
const issuerSign = (ctx: Ctx) =>
  issuerSignature(ctx, 'issueDate', 'company', 'ceo', [
    ctx.v('addr'),
    ...(ctx.has('bizNo') ? [{ text: '\n사업자등록번호 ' }, ctx.v('bizNo')] : []),
    ...(ctx.has('tel') && !ctx.has('verifyTel') ? [{ text: ctx.has('bizNo') ? ', 연락처 ' : '\n연락처 ' }, ctx.v('tel')] : []),
  ]);
/** 영문 병기 때 칸 이름을 두 줄로 */
const two = (both: boolean, ko: string, en: string) => (both ? `${ko}\n(${en})` : ko);
/** 받는 곳: 회사 이름과 대표자 */
const toCeo = (ctx: Ctx): Inline[] => [ctx.v('company', '회사명'), { text: ` ${repTitle(ctx.s('company'))} ` }, ctx.v('ceo', '대표자'), { text: ' 귀하' }];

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

const EMP_TYPES: Array<[string, string]> = [
  ['정규직', '정규직'],
  ['계약직', '계약직'],
  ['시간제', '시간제'],
  ['인턴', '인턴'],
  ['파견', '파견'],
];
const EMP_EN: Record<string, string> = { 정규직: 'Full-time (permanent)', 계약직: 'Fixed-term contract', 시간제: 'Part-time', 인턴: 'Intern', 파견: 'Dispatched worker' };
const FIXED_TERM = ['계약직', '인턴', '파견'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-12-22" → "December 22, 2026" */
export const enDate = (iso: string): string => {
  const d = parseDate(iso);
  if (!d) return iso;
  const [y, m, day] = d.split('-').map(Number);
  return `${MONTHS_EN[m - 1]} ${day}, ${y}`;
};

/** "2026-12-22" → "2026. 12. 22." (공문서 날짜 표기) */
export const dotDate = (iso: string): string => {
  const d = parseDate(iso);
  if (!d) return iso;
  const [y, m, day] = d.split('-').map(Number);
  return `${y}. ${m}. ${day}.`;
};

/** 만 나이(기준일 기준) */
const ageAt = (birth: string, at: string): number => {
  const a = parseDate(birth);
  const b = parseDate(at);
  if (!a || !b) return NaN;
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  return yb - ya - (mb < ma || (mb === ma && db < da) ? 1 : 0);
};

const langField = () =>
  F.select('lang', '표기 언어', [['ko', '한국어'], ['both', '한국어와 영어 병기']], { group: '발급', hint: '비자 발급, 해외 기관 제출이면 영어를 함께 적어요' });
const verifyFields = () => [
  F.text('verifyName', '발급 담당자', { group: '진위 확인', placeholder: '경영지원팀 정하은', hint: '제출처가 전화로 진위를 확인할 때 연락받을 사람' }),
  F.phone('verifyTel', '담당자 연락처', { group: '진위 확인' }),
];
const verifyNote = (ctx: Ctx, both: boolean): Block[] =>
  ctx.has('verifyName') || ctx.has('verifyTel')
    ? [
        note(
          ctx,
          'verify',
          `※ 이 증명서의 진위는 발급 담당자 {{verifyName|담당자}}({{verifyTel|연락처}})에게 확인할 수 있습니다.${ctx.has('docNo') ? ' 확인할 때 발급 번호를 알려 주세요.' : ''}${both ? ' To verify this certificate, contact the issuer above.' : ''}`
        ),
      ]
    : [];
/** 한글 값 뒤에 영문 값(있을 때만) */
const biVal = (ctx: Ctx, both: boolean, ko: string, en: string): Inline[] => (both && ctx.has(en) ? [ctx.v(ko), { text: ' / ' }, ctx.v(en)] : val(ctx, ko));

const personRows = (ctx: Ctx, both: boolean): Pair[] => [
  [two(both, '성명', 'Name'), biVal(ctx, both, 'name', 'nameEn')],
  [two(both, '생년월일', 'Birth date'), [ctx.v('birth'), ...(both && ctx.has('birth') ? [{ text: ` (${enDate(ctx.s('birth'))})` }] : [])]],
  [two(both, '주소', 'Address'), val(ctx, 'homeAddr')],
];

const certEnFields = () => [
  F.text('nameEn', '영문 성명', { group: '인적 사항', placeholder: 'LEE DOYUN', hint: '여권과 같은 철자로', showIf: (v) => v.lang === 'both' }),
  F.text('deptEn', '영문 소속', { group: '재직 사항', placeholder: 'Product Development Team', showIf: (v) => v.lang === 'both' }),
  F.text('positionEn', '영문 직위', { group: '재직 사항', placeholder: 'Senior Engineer', showIf: (v) => v.lang === 'both' }),
  F.text('companyEn', '영문 상호', { group: '발급 회사', placeholder: 'Saebyeok Solutions Co., Ltd.', showIf: (v) => v.lang === 'both' }),
];

const certCommonIssues = (v: Values): Issue[] => {
  const issues: Issue[] = [];
  const age = ageAt(trim(v.birth), trim(v.joinDate));
  if (Number.isFinite(age) && age < 15) issues.push({ level: 'warning', field: 'birth', message: `입사 당시 만 ${age}세입니다. 15세 미만은 취직인허증이 있어야 고용할 수 있어요(근로기준법 제64조). 생년월일을 확인하세요` });
  if (v.purpose === '비자 발급용' && v.lang !== 'both') issues.push({ level: 'info', field: 'lang', message: '비자 발급용이면 영어를 함께 적는 것이 좋아요' });
  if (v.lang === 'both' && !trim(v.nameEn)) issues.push({ level: 'warning', field: 'nameEn', message: '영문 성명을 여권과 같은 철자로 적어 주세요' });
  return issues;
};

export const employmentCert: TemplateDef = {
  id: 'employment-certificate',
  name: '재직증명서',
  category: 'hr',
  summary: '인적 사항, 소속과 직위, 고용 형태, 근속 기간, 제출 용도를 담아 회사가 발급하는 재직증명서. 영문 병기와 연봉 기재까지',
  parts: ['인적 사항', '소속, 직위와 고용 형태', '재직 기간과 근속 기간', '담당 업무와 제출 용도', '재직 사실 증명 문구', '회사명과 직인'],
  about: [
    '입사일을 넣으면 발급일까지 근속 기간을 계산해요',
    '비자 발급이나 해외 제출이면 한국어와 영어를 함께 적어요',
    '계약직은 계약 종료 예정일, 휴직 중이면 휴직 기간이 들어갑니다',
    '대출 심사처럼 연봉 기재를 요구하면 연봉을 넣을 수 있어요',
    '발급 담당자를 적으면 제출처가 진위를 확인할 수 있는 안내가 붙어요',
  ],
  risk: 'low',
  layout: 'form',
  company: { name: 'company', ceo: 'ceo', bizNo: 'bizNo', addr: 'addr', tel: 'tel' },
  fields: [
    F.text('docNo', '발급 번호', { group: '발급', placeholder: '제2026-118호' }),
    F.date('issueDate', '발급일', { required: true, group: '발급' }),
    F.select('purpose', '제출 용도', PURPOSES, { group: '발급' }),
    F.text('purposeEtc', '용도 직접 입력', { group: '발급', showIf: (v) => v.purpose === '기타' }),
    langField(),
    F.text('name', '성명', { required: true, group: '인적 사항' }),
    F.date('birth', '생년월일', { required: true, group: '인적 사항', hint: '주민등록번호 전체는 적지 않아요' }),
    F.text('homeAddr', '주소', { group: '인적 사항' }),
    F.text('dept', '소속', { required: true, group: '재직 사항' }),
    F.text('position', '직위', { required: true, group: '재직 사항', placeholder: '선임' }),
    F.select('empType', '고용 형태', EMP_TYPES, { group: '재직 사항' }),
    F.date('contractEnd', '계약 종료 예정일', { group: '재직 사항', showIf: (v) => FIXED_TERM.includes(String(v.empType ?? '')) }),
    F.date('joinDate', '입사일', { required: true, group: '재직 사항' }),
    F.select('status', '현재 상태', [['working', '근무 중'], ['leave', '휴직 중']], { group: '재직 사항' }),
    F.date('leaveFrom', '휴직 시작일', { group: '재직 사항', showIf: (v) => v.status === 'leave' }),
    F.date('leaveTo', '복직 예정일', { group: '재직 사항', showIf: (v) => v.status === 'leave' }),
    F.text('workplace', '근무지', { group: '재직 사항', placeholder: '본사(서울 마포구)' }),
    F.text('duty', '담당 업무', { group: '재직 사항' }),
    F.select('salaryShow', '연봉 기재', [['no', '적지 않음'], ['yes', '연봉 적기']], { group: '재직 사항', hint: '대출 심사처럼 제출처가 요구할 때만' }),
    F.money('salary', '연봉(세전)', { group: '재직 사항', showIf: (v) => v.salaryShow === 'yes' }),
    ...certEnFields(),
    ...issuerFields(),
    ...verifyFields(),
  ],
  build(ctx) {
    const both = ctx.values.lang === 'both';
    const join = trim(ctx.values.joinDate);
    const t = tenure(join, trim(ctx.values.issueDate));
    const type = ctx.s('empType') || '정규직';
    const leave = ctx.values.status === 'leave';
    const period: Inline[] = [...ctx.t('{{joinDate|입사일}}부터 현재까지'), ...(t ? [{ text: ` (${t})` }] : []), ...(both && join ? [{ text: `\n${enDate(join)} to present` }] : [])];
    const coEn = ctx.has('companyEn') ? ctx.s('companyEn') : ctx.s('company') || 'the Company';
    const [name, birth, home] = personRows(ctx, both);
    const N = (ko: string, en: string) => two(both, ko, en);
    const job: Pair[][] = [
      [[N('소속', 'Dept.'), biVal(ctx, both, 'dept', 'deptEn')], [N('직위', 'Position'), biVal(ctx, both, 'position', 'positionEn')]],
      [[N('고용 형태', 'Type'), [{ text: both ? `${type} / ${EMP_EN[type] ?? type}` : type, field: 'empType' }]]],
      ...(FIXED_TERM.includes(type) ? [[[N('계약 종료', 'End date'), val(ctx, 'contractEnd')] as Pair]] : []),
      [[N('재직 기간', 'Period'), period]],
      ...(leave ? [[[N('휴직 기간', 'Leave'), ctx.t('{{leaveFrom|휴직 시작일}}부터 {{leaveTo|복직 예정일}}까지')] as Pair]] : []),
      ...(ctx.has('workplace') ? [[[N('근무지', 'Location'), val(ctx, 'workplace')] as Pair]] : []),
      [[N('담당 업무', 'Duties'), val(ctx, 'duty')]],
      ...(ctx.values.salaryShow === 'yes' ? [[[N('연봉(세전)', 'Salary'), won(num(ctx.values.salary), 'salary', '연봉')] as Pair]] : []),
    ];
    return [
      ...opt(ctx, 'docNo', () => [para(ctx, 'docNo', '{{docNo}}', 'left')]),
      title('재 직 증 명 서', both ? 'CERTIFICATE OF EMPLOYMENT' : undefined),
      form('info', [
        formGroup('', [[name, birth], [home], ...job, [[N('제출 용도', 'Purpose'), purposeText(ctx)]]]),
      ]),
      para(ctx, 'statement', leave ? '위 사람은 당사에 재직 중이며, 현재 휴직 중임을 증명합니다.' : '위 사람은 현재 당사에 재직하고 있음을 증명합니다.', 'center'),
      ...(both
        ? [para(ctx, 'statement-en', leave ? `This is to certify that the above person is employed by ${coEn} and is currently on a leave of absence.` : `This is to certify that the above person is currently employed by ${coEn.replace(/\.$/, '')}.`, 'center')]
        : []),
      issuerSign(ctx),
      ...verifyNote(ctx, both),
    ];
  },
  validate(v) {
    const issues: Issue[] = [...dateOrder(v, 'joinDate', 'issueDate', '발급일이 입사일보다 빠릅니다', 'error'), ...certCommonIssues(v)];
    if (FIXED_TERM.includes(String(v.empType ?? '')) && daysBetween(trim(v.issueDate), trim(v.contractEnd)) < 0)
      issues.push({ level: 'warning', field: 'contractEnd', message: '계약 종료일이 이미 지났습니다. 퇴직한 사람이면 경력증명서를 발급하세요' });
    if (v.status === 'leave') issues.push(...dateOrder(v, 'leaveFrom', 'leaveTo', '복직 예정일이 휴직 시작일보다 빠릅니다', 'error'));
    if (v.salaryShow === 'yes' && !num(v.salary)) issues.push({ level: 'warning', field: 'salary', message: '연봉을 적거나 연봉 기재를 끄세요' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 2. 경력증명서
 * ══════════════════════════════════════════════ */

export const careerCert: TemplateDef = {
  id: 'career-certificate',
  name: '경력증명서',
  category: 'hr',
  summary: '재직 기간, 부서와 직위 이력, 담당 업무를 기간별로 적고 구간마다 근속을 계산하는 경력증명서. 영문 병기까지',
  about: [
    '부서 이동, 승진 이력을 기간별 표로 적고, 줄마다 근무 기간을 계산해요',
    '입사일과 퇴사일로 총 근속 기간을 계산합니다',
    '기간이 겹치거나 입사일, 퇴사일 밖으로 나가면 알려 줘요',
    '퇴직 사유는 본인이 요청할 때만 적도록 했어요(근로기준법 제39조)',
    '해외 제출용이면 한국어와 영어를 함께 적어요',
  ],
  risk: 'low',
  layout: 'form',
  company: { name: 'company', ceo: 'ceo', bizNo: 'bizNo', addr: 'addr', tel: 'tel' },
  fields: [
    F.text('docNo', '발급 번호', { group: '발급', placeholder: '제2026-119호' }),
    F.date('issueDate', '발급일', { required: true, group: '발급' }),
    F.select('purpose', '제출 용도', PURPOSES, { group: '발급' }),
    F.text('purposeEtc', '용도 직접 입력', { group: '발급', showIf: (v) => v.purpose === '기타' }),
    langField(),
    F.text('name', '성명', { required: true, group: '인적 사항' }),
    F.date('birth', '생년월일', { required: true, group: '인적 사항', hint: '주민등록번호 전체는 적지 않아요' }),
    F.text('homeAddr', '주소', { group: '인적 사항' }),
    F.select('empType', '고용 형태', EMP_TYPES, { group: '근무 기간' }),
    F.date('joinDate', '입사일', { required: true, group: '근무 기간' }),
    F.date('leaveDate', '퇴사일', { group: '근무 기간', hint: '재직 중이면 비워 두세요' }),
    F.text('leaveReason', '퇴직 사유', { group: '근무 기간', hint: '본인이 요청한 경우에만 적으세요', showIf: (v) => !!trim(v.leaveDate) }),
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
      { required: true, group: '경력 사항', emptyRows: 3, }
    ),
    ...certEnFields().filter((f) => f.id !== 'deptEn' && f.id !== 'positionEn'),
    ...issuerFields(),
    ...verifyFields(),
  ],
  build(ctx) {
    const both = ctx.values.lang === 'both';
    const N = (ko: string, en: string) => two(both, ko, en);
    const issue = trim(ctx.values.issueDate);
    const end = trim(ctx.values.leaveDate) || issue;
    const t = tenure(trim(ctx.values.joinDate), end);
    const type = ctx.s('empType') || '정규직';
    const period: Inline[] = [
      ...ctx.t('{{joinDate|입사일}}부터 '),
      ...(ctx.has('leaveDate') ? [ctx.v('leaveDate'), { text: '까지' }] : [{ text: '현재까지(재직 중)' }]),
      ...(t ? [{ text: ` (총 ${t})` }] : []),
      ...(both && ctx.has('joinDate') ? [{ text: `\n${enDate(ctx.s('joinDate'))} to ${ctx.has('leaveDate') ? enDate(ctx.s('leaveDate')) : 'present'}` }] : []),
    ];
    const rows = ctx.items('career');
    const body: Inline[][][] = rows.map((r) => {
      const to = trim(r.to) || (ctx.has('leaveDate') ? '' : issue);
      const d = tenure(trim(r.from), to || end);
      return [
        [{ text: `${trim(r.from) ? dotDate(trim(r.from)) : ''} ~ ${trim(r.to) ? dotDate(trim(r.to)) : ctx.has('leaveDate') ? '' : '현재'}`, field: 'career' }],
        [{ text: d }],
        [{ text: trim(r.dept), field: 'career' }],
        [{ text: trim(r.position), field: 'career' }],
        [{ text: trim(r.duty), field: 'career' }],
      ];
    });
    while (body.length < (rows.length ? 0 : 3)) body.push([[{ text: '' }], [{ text: '' }], [{ text: '' }], [{ text: '' }], [{ text: '' }]]);
    const coEn = ctx.has('companyEn') ? ctx.s('companyEn') : ctx.s('company') || 'the Company';
    const current = !ctx.has('leaveDate');
    const [name, birth, home] = personRows(ctx, both);
    return [
      ...opt(ctx, 'docNo', () => [para(ctx, 'docNo', '{{docNo}}', 'left')]),
      title('경 력 증 명 서', both ? 'CERTIFICATE OF CAREER' : undefined),
      form('info', [
        formGroup('인적\n사항', [[name, birth], [home]]),
        formGroup('근무\n사항', [
          [[N('근무 기간', 'Period'), period]],
          [[N('고용 형태', 'Type'), [{ text: both ? `${type} / ${EMP_EN[type] ?? type}` : type, field: 'empType' }]]],
          ...(ctx.has('leaveReason') ? [[[N('퇴직 사유', 'Reason'), val(ctx, 'leaveReason')] as Pair]] : []),
          [[N('제출 용도', 'Purpose'), purposeText(ctx)]],
        ]),
      ]),
      {
        id: 'career',
        type: 'table',
        head: both ? ['기간\n(Period)', '근속\n(Length)', '부서\n(Dept.)', '직위\n(Position)', '담당 업무\n(Duties)'] : ['기간', '근속', '부서', '직위', '담당 업무'],
        widths: [31, 13, 17, 11, 28],
        align: ['center', 'center', 'left', 'left', 'left'],
        rows: body,
      },
      para(ctx, 'statement', current ? '위 사람은 현재 당사에 재직 중이며, 경력이 위와 같음을 증명합니다.' : '위 사람의 경력이 위와 같음을 증명합니다.', 'center'),
      ...(both ? [para(ctx, 'statement-en', current ? `This is to certify that the above person is currently employed by ${coEn} with the career history stated above.` : `This is to certify that the above person was employed by ${coEn} as stated above.`, 'center')] : []),
      issuerSign(ctx),
      ...verifyNote(ctx, both),
    ];
  },
  validate(v) {
    const issues = [...dateOrder(v, 'joinDate', 'leaveDate', '퇴사일이 입사일보다 빠릅니다', 'error'), ...dateOrder(v, 'joinDate', 'issueDate', '발급일이 입사일보다 빠릅니다'), ...certCommonIssues(v)];
    const rows = rowsOf(v, 'career');
    const join = trim(v.joinDate);
    const leave = trim(v.leaveDate);
    rows.forEach((r, i) => {
      const n = i + 1;
      if (daysBetween(trim(r.from), trim(r.to)) < 0) issues.push({ level: 'warning', field: 'career', message: `${n}행: 종료일이 시작일보다 빠릅니다` });
      if (join && daysBetween(join, trim(r.from)) < 0) issues.push({ level: 'warning', field: 'career', message: `${n}행: 시작일이 입사일보다 빠릅니다` });
      if (leave && daysBetween(trim(r.to), leave) < 0) issues.push({ level: 'warning', field: 'career', message: `${n}행: 종료일이 퇴사일보다 늦습니다` });
    });
    const sorted = rows.filter((r) => parseDate(trim(r.from)) && parseDate(trim(r.to))).sort((a, b) => trim(a.from).localeCompare(trim(b.from)));
    for (let i = 1; i < sorted.length; i++) {
      if (daysBetween(trim(sorted[i - 1].to), trim(sorted[i].from)) < 0)
        issues.push({ level: 'warning', field: 'career', message: `${trim(sorted[i - 1].dept)}와 ${trim(sorted[i].dept)} 기간이 겹칩니다` });
    }
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 3. 급여명세서(임금명세서)
 * ══════════════════════════════════════════════ */

/** 2026년 근로자 부담 요율. 국민연금 9.5%의 절반, 건강보험 7.19%의 절반, 장기요양은 건강보험료의 13.14%, 고용보험 0.9% */
export const PAYROLL_2026 = { pension: 0.0475, health: 0.03595, care: 0.1314, employment: 0.009, pensionMin: 400_000, pensionMax: 6_370_000 };
/** 2026년 최저임금(시간급) */
export const MIN_WAGE_2026 = 10_320;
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

/** 기본급 ÷ 월 소정근로시간(원 미만 버림). 기본급 줄이 없으면 0 */
export function hourlyWage(v: Values): number {
  const base = rowsOf(v, 'earnings').find((r) => /기본급/.test(trim(r.name)));
  const hours = num(v.baseHours) || 209;
  return base ? Math.floor(num(base.amount) / hours) : 0;
}

/** 가산수당 배율(통상임금에 곱하는 몫). 5인 미만이면 가산 없이 연장, 휴일은 1배, 야간은 0 */
const premium = (v: Values) => (v.smallBiz === 'yes' ? { overtime: 1, night: 0, holiday: 1 } : { overtime: 1.5, night: 0.5, holiday: 1.5 });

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
  layout: 'form',
  company: { name: 'company', ceo: 'ceo', bizNo: 'bizNo' },
  fields: [
    F.select('smallBiz', '사업장 규모', [['no', '상시 5인 이상'], ['yes', '상시 5인 미만']], { group: '지급 정보', hint: '5인 미만이면 연장, 야간, 휴일 가산수당 의무가 없어요(근로기준법 제11조)' }),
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
    F.num('baseHours', '월 소정근로시간', { group: '근로 시간', default: '209', hint: '주 40시간이면 209시간. 통상시급 계산에 써요' }),
    F.text('payAccount', '지급 계좌', { group: '그 밖', placeholder: '국민은행 123456-01-234567' }),
    F.area('memo', '비고', { group: '그 밖' }),
  ],
  build(ctx) {
    const p = payroll(ctx.values);
    const autoIns = (ctx.values.insMode ?? 'auto') === 'auto';
    const w = (n: number): Inline[] => [{ text: formatNumber(n) }];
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
    // 항목이 적어도 칸 수를 맞춰 양식 모양을 지킨다
    const n = Math.max(earn.length, ded.length, 9);
    const rows: Inline[][][] = Array.from({ length: n }, (_, i) => {
      const e = earn[i];
      const d = ded[i];
      return [
        [{ text: e ? trim(e.name) : '', field: 'earnings' }],
        [{ text: e && trim(e.amount) ? formatNumber(num(e.amount)) : '', field: 'earnings' }],
        [{ text: d ? d[0] : '' }],
        d ? w(d[1]) : [{ text: '' }],
      ];
    });
    const hourly = hourlyWage(ctx.values);
    const pr = premium(ctx.values);
    // 계산 방법을 비워 둔 연장, 야간, 휴일 수당은 시간과 통상시급으로 채운다
    const auto = (name: string): string => {
      if (!hourly) return '';
      const pick = /연장/.test(name) ? (['overtime', pr.overtime] as const) : /야간/.test(name) ? (['night', pr.night] as const) : /휴일/.test(name) ? (['holiday', pr.holiday] as const) : null;
      if (!pick || !num(ctx.values[pick[0]])) return '';
      return `${formatDecimal(num(ctx.values[pick[0]]))}시간 × ${formatNumber(hourly)}원 × ${pick[1]}`;
    };
    const calcRows: Array<Array<string | Inline[]>> = earn
      .map((r) => [trim(r.name), trim(r.calc) || auto(trim(r.name))] as const)
      .filter(([, c]) => c)
      .map(([n, c]) => [n, [{ text: c, field: 'earnings' }]]);
    if (hourly) calcRows.unshift(['통상시급', `기본급 ÷ 월 ${formatNumber(num(ctx.values.baseHours) || 209)}시간 = ${formatNumber(hourly)}원`]);
    const nontax = num(ctx.values.nontax);
    const base = nontax > 0 ? `과세 급여(비과세 ${formatWon(nontax)} 제외)` : '과세 급여';
    if (autoIns) calcRows.push(['4대보험', [{ text: `${base} × 국민연금 4.75%, 건강 3.595%, 고용 0.9%, 장기요양은 건강보험료 × 13.14% (2026년 요율)`, field: nontax > 0 ? 'nontax' : undefined }]]);
    else if (nontax > 0) calcRows.push(['비과세', [{ text: `${formatWon(nontax)} (지급 총액에 포함)`, field: 'nontax' }]]);
    return [
      title('급 여 명 세 서'),
      form('meta', [
        formGroup('근로자', [
          [['성명', val(ctx, 'name')], ['사원번호', val(ctx, 'empNo')]],
          [['부서', val(ctx, 'dept')], ['직위', val(ctx, 'position')]],
        ]),
        formGroup('지급\n정보', [
          [['귀속 연월', val(ctx, 'payMonth')], ['지급일', val(ctx, 'payDate')]],
          ...(ctx.has('payAccount') || ctx.has('bizNo')
            ? [[...(ctx.has('payAccount') ? [['지급 계좌', val(ctx, 'payAccount')] as Pair] : []), ...(ctx.has('bizNo') ? [['사업자번호', val(ctx, 'bizNo')] as Pair] : [])]]
            : []),
          ...(hours.length ? [[['근로 시간', hours.map((f, i) => ({ text: `${i ? ',  ' : ''}${hourLabel[f]} ${formatDecimal(num(ctx.values[f]))}${unit(f)}`, field: f }))] as Pair]] : []),
        ]),
      ]),
      {
        id: 'pay',
        type: 'table',
        head: ['지급 항목', '금액(원)', '공제 항목', '금액(원)'],
        widths: [28, 22, 28, 22],
        align: ['left', 'right', 'left', 'right'],
        rows: [...rows, [[{ text: '지급 총액', bold: true }], [{ text: formatNumber(p.gross), bold: true }], [{ text: '공제 총액', bold: true }], [{ text: formatNumber(p.deduct), bold: true }]]],
        foot: [{ label: '실지급액(지급 총액 - 공제 총액)', value: [{ text: p.gross > 0 ? formatNumber(p.net) : '-', bold: true }] }],
      },
      ...(calcRows.length ? [table('calc', ['항목', '계산 방법'], calcRows, { widths: [22, 78], align: ['center', 'left'] })] : []),
      ...opt(ctx, 'memo', () => [form('etc', [formGroup('', [[bodyCell(ctx, '비고', 'memo')]])])]),
      issuerSignature(ctx, 'payDate', 'company', 'ceo'),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    const p = payroll(v);
    rowsOf(v, 'earnings').forEach((r, i) => {
      const hf = /연장/.test(trim(r.name)) ? 'overtime' : /야간/.test(trim(r.name)) ? 'night' : 'holiday';
      if (/연장|야간|휴일/.test(trim(r.name)) && !trim(r.calc) && !(hourlyWage(v) && num(v[hf]))) issues.push({ level: 'warning', field: 'earnings', message: `${i + 1}행: 연장, 야간, 휴일 수당은 계산 방법(시간 × 시급 × 1.5 등)을 적어야 합니다` });
    });
    const hourly = hourlyWage(v);
    if (hourly > 0 && hourly < MIN_WAGE_2026)
      issues.push({ level: 'warning', field: 'earnings', message: `기본급으로 계산한 시급 ${formatNumber(hourly)}원이 2026년 최저임금 ${formatNumber(MIN_WAGE_2026)}원보다 낮습니다. 최저임금에 들어가는 고정 수당이 따로 있으면 그 금액도 확인하세요` });
    const earnNames = rowsOf(v, 'earnings').map((r) => trim(r.name)).join(' ');
    const pr = premium(v);
    (
      [
        ['overtime', '연장', pr.overtime],
        ['night', '야간', pr.night],
        ['holiday', '휴일', pr.holiday],
      ] as const
    ).forEach(([f, label, rate]) => {
      if (num(v[f]) > 0 && rate > 0 && !new RegExp(label).test(earnNames))
        issues.push({
          level: 'warning',
          field: 'earnings',
          message: `${label}근로 ${formatNumber(num(v[f]))}시간이 있는데 ${label}근로수당 항목이 없습니다${hourly ? `. 통상시급 기준 약 ${formatWon(Math.floor(num(v[f]) * hourly * rate))}` : ''}`,
        });
    });
    if (num(v.overtime) / 4.345 > 12) issues.push({ level: 'warning', field: 'overtime', message: `연장근로가 주 평균 ${(num(v.overtime) / 4.345).toFixed(1)}시간입니다. 연장근로는 주 12시간까지예요(근로기준법 제53조)` });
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
  parts: ['결재란', '소속, 직위, 입사일과 퇴사 예정일', '사직 구분과 사유', '업무 인계', '퇴직금과 연차 정산 요청', '제출일과 서명'],
  about: [
    '사직 사유를 고르고 필요하면 자세히 적어요',
    '퇴사 예정일이 제출일로부터 30일이 안 되면 알려 줘요(민법 제660조)',
    '업무 인계 계획과 비밀 유지 다짐을 넣을 수 있어요',
    '회사 양식이 따로 있다면 그 양식이 우선입니다',
  ],
  risk: 'low',
  layout: 'form',
  fields: [
    F.text('name', '성명', { required: true, group: '본인' }),
    F.text('dept', '소속', { required: true, group: '본인' }),
    F.text('position', '직위', { group: '본인' }),
    F.date('joinDate', '입사일', { group: '본인' }),
    F.select('kind', '사직 구분', [['voluntary', '자발적 사직'], ['recommended', '권고사직'], ['contract', '계약 기간 만료']], { group: '사직' }),
    F.date('recommendDate', '사직 권고를 받은 날', { group: '사직', showIf: (v) => v.kind === 'recommended' }),
    F.date('retireDate', '퇴사 예정일', { required: true, group: '사직' }),
    F.select('reason', '사직 사유', RESIGN_REASONS, { group: '사직', showIf: (v) => (v.kind ?? 'voluntary') === 'voluntary' }),
    F.area('reasonDetail', '사유 자세히', { group: '사직', placeholder: '새로운 분야에서 경력을 쌓고자 합니다.' }),
    F.area('handover', '업무 인계 계획', { group: '사직', placeholder: '진행 중인 고객사 3곳 인수인계서 작성\n후임자와 2주간 동행 근무' }),
    F.select('secret', '비밀 유지 다짐', [['yes', '넣기'], ['no', '빼기']], { group: '사직' }),
    F.num('leaveDays', '남은 연차(일)', { group: '퇴사 정산' }),
    F.select('leavePlan', '남은 연차 처리', [['pay', '수당으로 정산'], ['use', '퇴사 전에 사용']], { group: '퇴사 정산', showIf: (v) => num(v.leaveDays) > 0 }),
    F.select('certReq', '경력증명서', [['yes', '발급 요청'], ['no', '요청 안 함']], { group: '퇴사 정산' }),
    F.area('returns', '반납할 물품', { group: '퇴사 정산', placeholder: '노트북 1대\n출입카드' }),
    F.date('submitDate', '제출일', { required: true, group: '제출' }),
    F.text('company', '회사명', { required: true, group: '제출' }),
    F.text('ceo', '대표자', { group: '제출' }),
    F.select('approvalBox', '결재란', [['yes', '넣기'], ['no', '빼기']], { group: '제출' }),
  ],
  build(ctx) {
    const kind = String(ctx.values.kind ?? 'voluntary');
    const kindLabel = kind === 'recommended' ? '권고사직' : kind === 'contract' ? '계약 기간 만료' : '자발적 사직';
    const t = tenure(trim(ctx.values.joinDate), trim(ctx.values.retireDate));
    const months = (() => {
      const m = /(?:(\d+)년)?\s*(?:(\d+)개월)?/.exec(t);
      return m ? +(m[1] ?? 0) * 12 + +(m[2] ?? 0) : 0;
    })();
    const leave = num(ctx.values.leaveDays);
    const settle: string[] = [
      ...(leave > 0 ? [`남은 연차 ${formatNumber(leave)}일은 ${ctx.values.leavePlan === 'use' ? '퇴사 전에 사용하겠습니다' : '연차 미사용 수당으로 정산하여 주시기 바랍니다'}.`] : []),
      ...(months >= 12 ? ['퇴직금은 퇴직일부터 14일 이내에 지급하여 주시기 바랍니다(근로자퇴직급여 보장법 제9조).'] : []),
      ...(ctx.values.certReq === 'no' ? [] : ['퇴사 후 경력증명서 1부를 발급하여 주시기 바랍니다.']),
      ...(ctx.has('returns') ? [`${splitLines(ctx.s('returns')).join(', ')}은(는) 퇴사일까지 반납하겠습니다.`] : []),
    ];
    const body =
      kind === 'recommended'
        ? '본인은 {{recommendDate|권고일}} 회사로부터 받은 사직 권고에 따라 {{retireDate|퇴사 예정일}}자로 사직합니다.'
        : kind === 'contract'
          ? '본인은 근로계약 기간이 끝남에 따라 {{retireDate|퇴사 예정일}}자로 퇴직합니다.'
          : '본인은 위와 같은 사유로 {{retireDate|퇴사 예정일}}자로 사직하고자 하오니 허락하여 주시기 바랍니다.';
    return [
      ...(ctx.values.approvalBox === 'no' ? [] : [approval(['담당', '부서장', '대표'])]),
      title('사 직 서'),
      form('person', [
        formGroup('', [
          [['소속', val(ctx, 'dept')], ['직위', val(ctx, 'position')]],
          [['성명', val(ctx, 'name')], ['입사일', val(ctx, 'joinDate')]],
          [['퇴사 예정일', val(ctx, 'retireDate')], ['근속 기간', t ? [{ text: t }] : [{ text: '[자동 계산]', placeholder: true }]]],
          [['사직 구분', [{ text: kindLabel, field: 'kind' }]], ['사직 사유', kind === 'voluntary' ? val(ctx, 'reason') : [{ text: kindLabel }]]],
          ...(ctx.has('reasonDetail') ? [[bodyCell(ctx, '상세 사유', 'reasonDetail', 26)]] : []),
          ...(ctx.has('handover') ? [[bodyCell(ctx, '업무 인계', 'handover', 22, '1.')]] : []),
        ]),
      ]),
      para(ctx, 'body', body),
      ...(settle.length ? [numbered(ctx, 'settle', settle)] : []),
      ...(ctx.values.secret === 'no' ? [] : [para(ctx, 'secret', '아울러 재직 중 알게 된 회사의 영업비밀과 업무상 정보를 퇴직 후에도 누설하지 않으며, 회사 자산과 자료는 퇴사일까지 모두 반납하겠습니다.')]),
      signature(ctx, 'submitDate', [{ title: '제출자', lines: [['소속', 'dept'], ['성명', 'name']] }], toCeo(ctx)),
    ];
  },
  validate(v) {
    const issues = dateOrder(v, 'submitDate', 'retireDate', '퇴사 예정일이 제출일보다 빠릅니다', 'error');
    const d = daysBetween(trim(v.submitDate), trim(v.retireDate));
    if (Number.isFinite(d) && d >= 0 && d < 30 && (v.kind ?? 'voluntary') === 'voluntary') issues.push({ level: 'info', field: 'retireDate', message: '회사가 사직을 받아들이지 않으면 통보 후 1개월이 지나야 효력이 생길 수 있습니다(민법 제660조). 취업규칙의 제출 기한도 확인하세요' });
    if (v.kind === 'recommended') issues.push({ level: 'info', field: 'kind', message: '권고사직은 실업급여(구직급여)를 받을 수 있는 이직 사유입니다. 회사가 내는 이직확인서에 권고사직으로 적혔는지 확인하세요' });
    if (v.kind === 'recommended' && !trim(v.recommendDate)) issues.push({ level: 'warning', field: 'recommendDate', message: '사직 권고를 받은 날을 적어 두면 권고사직임을 증명하기 쉽습니다' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 5. 시말서
 * ══════════════════════════════════════════════ */

const MISCONDUCT: Array<[string, string]> = [
  ['mistake', '업무 과실'],
  ['attendance', '근태(지각, 조퇴, 결근)'],
  ['security', '보안, 정보 유출'],
  ['asset', '회사 자산 손실'],
  ['customer', '고객 응대'],
  ['etc', '기타'],
];
const labelOf = (list: Array<[string, string]>, key: unknown, fallback = '') => list.find(([k]) => k === key)?.[1] ?? fallback;

const PLEDGE: Record<string, string> = {
  full: '본인은 위 일에 대해 깊이 반성하며, 다시는 같은 일이 일어나지 않도록 위 대책을 지키겠습니다. 이 일로 회사의 처분이 있을 경우 이를 따르겠습니다.',
  reflect: '본인은 위 일에 대해 깊이 반성하며, 다시는 같은 일이 일어나지 않도록 위 대책을 지키겠습니다.',
  fact: '위 내용은 사실과 다름이 없으며, 같은 일이 다시 일어나지 않도록 위 대책을 지키겠습니다.',
};

export const apologyStatement: TemplateDef = {
  id: 'apology-statement',
  name: '시말서',
  category: 'hr',
  summary: '잘못한 일의 유형과 관련 규정, 경위와 원인, 피해 금액과 조치, 재발 방지 다짐을 적어 회사에 내는 시말서',
  about: [
    '업무 과실, 근태, 보안, 자산 손실처럼 유형을 고르고 관련 규정을 적어요',
    '일어난 일, 원인, 피해, 조치, 재발 방지를 나눠 사실과 반성을 구분해요',
    '다짐 문구를 반성과 처분 수용, 반성만, 경위와 대책만 중에서 골라요',
    '회사가 반성이나 사죄를 강제할 수는 없다는 판례가 있어요(대법원 2009두6605)',
    '사실 관계만 설명하려면 경위서를 쓰세요',
  ],
  risk: 'low',
  layout: 'form',
  fields: [
    F.text('name', '성명', { required: true, group: '작성자' }),
    F.text('dept', '소속', { group: '작성자' }),
    F.text('position', '직위', { group: '작성자' }),
    F.select('kind', '유형', MISCONDUCT, { group: '내용' }),
    F.text('rule', '관련 규정', { group: '내용', placeholder: '취업규칙 제45조(성실 의무)' }),
    F.date('incidentDate', '발생일', { required: true, group: '내용' }),
    F.text('place', '장소', { group: '내용' }),
    F.area('incident', '일어난 일', { required: true, group: '내용', placeholder: '12월 18일 고객사에 견적서를 보내면서 다른 고객사의 견적서를 잘못 첨부했습니다.' }),
    F.area('cause', '원인', { group: '내용' }),
    F.area('damage', '피해', { group: '내용' }),
    F.money('lossAmount', '피해 금액', { group: '내용', hint: '돈으로 잴 수 있는 손해가 있을 때' }),
    F.area('response', '조치한 내용', { group: '내용' }),
    F.area('prevention', '재발 방지 대책', { required: true, group: '다짐', hint: '줄마다 하나씩. 언제부터 무엇을 할지 구체적으로' }),
    F.select('pledge', '다짐 문구', [['full', '반성과 처분 수용'], ['reflect', '반성만'], ['fact', '경위와 대책만']], { group: '다짐' }),
    F.date('date', '작성일', { required: true, group: '제출' }),
    F.text('to', '받는 사람', { group: '제출', placeholder: '대표이사' }),
    F.select('approvalBox', '결재란', [['yes', '넣기'], ['no', '빼기']], { group: '제출' }),
  ],
  build(ctx) {
    const loss = num(ctx.values.lossAmount);
    return [
      ...(ctx.values.approvalBox === 'no' ? [] : [approval(['팀장', '부서장', '대표'])]),
      title('시 말 서'),
      form('person', [
        formGroup('', [
          [['소속', val(ctx, 'dept')], ['직위', val(ctx, 'position')]],
          [['성명', val(ctx, 'name')], ['유형', [{ text: labelOf(MISCONDUCT, ctx.values.kind ?? 'mistake'), field: 'kind' }]]],
          [['발생일', val(ctx, 'incidentDate')], ['장소', val(ctx, 'place')]],
          ...(ctx.has('rule') ? [[['관련 규정', val(ctx, 'rule')] as Pair]] : []),
          ...(loss > 0 ? [[['피해 금액', won(loss, 'lossAmount')] as Pair]] : []),
          [bodyCell(ctx, '일어난 일', 'incident', 32)],
          ...(ctx.has('cause') ? [[bodyCell(ctx, '원인', 'cause', 18)]] : []),
          ...(ctx.has('damage') ? [[bodyCell(ctx, '피해 내용', 'damage', 16)]] : []),
          ...(ctx.has('response') ? [[bodyCell(ctx, '조치 내용', 'response', 18)]] : []),
          [bodyCell(ctx, '재발 방지\n대책', 'prevention', 24, '1.')],
        ]),
      ]),
      para(ctx, 'pledge', PLEDGE[String(ctx.values.pledge ?? 'full')] ?? PLEDGE.full),
      signature(ctx, 'date', [{ title: '작성자', lines: [['소속', 'dept'], ['성명', 'name']] }], ctx.has('to') ? [ctx.v('to'), { text: ' 귀하' }] : undefined),
    ];
  },
  validate(v) {
    const issues = dateOrder(v, 'incidentDate', 'date', '작성일이 발생일보다 빠릅니다');
    if (num(v.lossAmount) > 0 && !trim(v.response)) issues.push({ level: 'info', field: 'response', message: '피해가 있으면 어떻게 수습했는지 조치한 내용을 적으세요' });
    if (splitLines(trim(v.prevention)).length === 1 && trim(v.prevention).length < 15) issues.push({ level: 'info', field: 'prevention', message: '재발 방지 대책은 언제부터 무엇을 할지 구체적으로 적어야 설득력이 있어요' });
    if ((v.pledge ?? 'full') === 'full') issues.push({ level: 'info', field: 'pledge', message: '처분 수용 문구는 징계 절차에서 불리하게 쓰일 수 있어요. 사실만 설명하려면 다짐 문구를 바꾸세요' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 6. 경위서
 * ══════════════════════════════════════════════ */

const INCIDENT_KIND: Array<[string, string]> = [
  ['work', '업무 처리'],
  ['customer', '고객 불만'],
  ['system', '장비, 시스템 장애'],
  ['safety', '안전'],
  ['attendance', '근태'],
  ['etc', '기타'],
];

/** "08:30", "8시 30분" → 분. 못 읽으면 NaN */
const minutesOf = (s: string): number => {
  const m = /^(\d{1,2})\s*[:시]\s*(\d{1,2})?/.exec(s.trim());
  return m ? +m[1] * 60 + +(m[2] ?? 0) : NaN;
};

export const incidentStatement: TemplateDef = {
  id: 'incident-statement',
  name: '경위서',
  category: 'report',
  summary: '일이 벌어진 경위를 시각별로 정리하고 영향 범위, 원인, 조치, 담당과 기한이 있는 대책을 사실대로 설명하는 경위서',
  about: [
    '시각별 경과를 표로 적고, 순서가 뒤바뀌면 알려 줘요',
    '피해 금액과 영향 범위를 개요 표에서 바로 볼 수 있어요',
    '대책마다 담당과 기한을 정해요',
    '상급자 확인란과 결재란을 넣을 수 있어요',
    '잘못을 인정하고 반성하는 문서는 시말서를 쓰세요',
  ],
  risk: 'low',
  layout: 'form',
  fields: [
    F.text('subject', '제목', { required: true, group: '개요', placeholder: '물류센터 출고 지연 경위' }),
    F.select('kind', '유형', INCIDENT_KIND, { group: '개요' }),
    F.date('incidentDate', '발생일', { required: true, group: '개요' }),
    F.text('place', '장소', { group: '개요' }),
    F.text('name', '작성자', { required: true, group: '개요' }),
    F.text('dept', '소속', { group: '개요' }),
    F.text('related', '관련자', { group: '개요', placeholder: '물류팀 김민수, 협력사 기사 1명' }),
    F.area('overview', '개요', { required: true, group: '경위', placeholder: '무엇이, 언제, 얼마나 영향을 주었는지 두세 줄로' }),
    F.money('lossAmount', '피해 금액', { group: '경위' }),
    F.text('affected', '영향 범위', { group: '경위', placeholder: '주문 128건, 고객 128명' }),
    F.items('timeline', '시각별 경과', [col('time', '시각', 'text', { width: 18, required: true, align: 'center' }), col('what', '내용', 'text', { width: 82, required: true })], { group: '경위', emptyRows: 4 }),
    F.area('cause', '원인', { group: '분석' }),
    F.area('response', '조치 결과', { group: '분석' }),
    F.items(
      'actions',
      '앞으로의 대책',
      [col('action', '대책', 'text', { width: 58, required: true }), col('owner', '담당', 'text', { width: 18, align: 'center' }), col('due', '기한', 'date', { width: 24 })],
      { group: '분석', emptyRows: 2 }
    ),
    F.area('plan', '앞으로의 대책(글)', { group: '분석', showIf: (v) => !!trim(v.plan) }),
    F.area('attachments', '첨부', { group: '제출', placeholder: 'CCTV 캡처 2매\n장비 수리 확인서 1부' }),
    F.date('date', '작성일', { required: true, group: '제출' }),
    F.text('to', '받는 사람', { group: '제출', placeholder: '대표이사' }),
    F.text('witness', '확인자(상급자)', { group: '제출', placeholder: '물류팀장 오승민' }),
    F.select('approvalBox', '결재란', [['yes', '넣기'], ['no', '빼기']], { group: '제출' }),
  ],
  build(ctx) {
    const loss = num(ctx.values.lossAmount);
    const hasActions = ctx.items('actions').length > 0;
    let n = 1;
    const h = (id: string, t: string) => section(id, `${++n}. ${t}`);
    return [
      ...(ctx.values.approvalBox === 'no' ? [] : [approval(['작성', '팀장', '대표'])]),
      title('경 위 서'),
      form('meta', [
        formGroup('', [
          [['제목', val(ctx, 'subject')]],
          [['작성자', val(ctx, 'name')], ['소속', val(ctx, 'dept')]],
          [['발생일', val(ctx, 'incidentDate')], ['유형', [{ text: labelOf(INCIDENT_KIND, ctx.values.kind ?? 'work'), field: 'kind' }]]],
          [['장소', val(ctx, 'place')]],
          ...(ctx.has('related') ? [[['관련자', val(ctx, 'related')] as Pair]] : []),
          ...(ctx.has('affected') ? [[['영향 범위', val(ctx, 'affected')] as Pair]] : []),
          ...(loss > 0 ? [[['피해 금액', won(loss, 'lossAmount')] as Pair]] : []),
          [bodyCell(ctx, '개요', 'overview', 24)],
        ]),
      ]),
      section('h-2', '1. 시각별 경과'),
      itemsTable(ctx, 'timeline', 'timeline'),
      ...(ctx.has('cause') || ctx.has('response')
        ? [
            h('h-3', '원인과 조치'),
            form('analysis', [formGroup('', [...(ctx.has('cause') ? [[bodyCell(ctx, '원인', 'cause', 20)]] : []), ...(ctx.has('response') ? [[bodyCell(ctx, '조치 결과', 'response', 20)]] : [])])]),
          ]
        : []),
      ...(hasActions ? [h('h-5', '앞으로의 대책'), itemsTable(ctx, 'actions', 'actions', { numbered: true })] : ctx.has('plan') ? [h('h-5', '앞으로의 대책'), lines(ctx, 'plan', 'plan', true)] : []),
      ...opt(ctx, 'attachments', () => [form('attach', [formGroup('', [[bodyCell(ctx, '첨부', 'attachments', undefined, '1.')]])])]),
      para(ctx, 'close', '위 내용은 사실과 다름이 없음을 확인합니다.', 'center'),
      signature(
        ctx,
        'date',
        [{ title: '작성자', lines: [['소속', 'dept'], ['성명', 'name']] }, ...(ctx.has('witness') ? [{ title: '확인자', lines: [['성명', 'witness']] as Array<[string, string]> }] : [])],
        ctx.has('to') ? [ctx.v('to'), { text: ' 귀하' }] : undefined
      ),
    ];
  },
  validate(v) {
    const issues = dateOrder(v, 'incidentDate', 'date', '작성일이 발생일보다 빠릅니다');
    const times = rowsOf(v, 'timeline').map((r) => minutesOf(trim(r.time)));
    for (let i = 1; i < times.length; i++) {
      if (Number.isFinite(times[i]) && Number.isFinite(times[i - 1]) && times[i] < times[i - 1]) {
        issues.push({ level: 'warning', field: 'timeline', message: `${i + 1}행 시각이 앞 줄보다 이릅니다. 날짜가 바뀌었다면 시각 앞에 날짜를 적으세요` });
        break;
      }
    }
    rowsOf(v, 'actions').forEach((r, i) => {
      if (trim(r.action) && !trim(r.owner)) issues.push({ level: 'info', field: 'actions', message: `대책 ${i + 1}: 담당을 정하면 실행이 빨라져요` });
    });
    if (v.kind === 'safety') issues.push({ level: 'info', field: 'kind', message: '사람이 다친 산업재해라면 사고보고서 양식과 법정 신고 기한도 확인하세요' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 7. 사실확인서
 * ══════════════════════════════════════════════ */

const BASIS: Array<[string, string]> = [
  ['direct', '직접 보고 들은 사실'],
  ['heard', '다른 사람에게 전해 들은 사실'],
  ['record', '서류나 기록으로 확인한 사실'],
];
const OATH: Record<string, string> = {
  direct: '위 내용은 본인이 직접 보고 들은 사실 그대로이며, 사실과 다를 경우 민사상, 형사상 책임을 지겠습니다.',
  heard: '위 내용은 본인이 전해 들은 사실을 들은 그대로 적은 것으로, 누구에게서 언제 들었는지는 위에 적은 바와 같습니다. 사실과 다르게 적은 부분이 있으면 민사상, 형사상 책임을 지겠습니다.',
  record: '위 내용은 본인이 관리하거나 열람한 서류와 기록으로 확인한 사실이며, 사실과 다를 경우 민사상, 형사상 책임을 지겠습니다.',
};

export const factConfirmation: TemplateDef = {
  id: 'fact-confirmation',
  name: '사실확인서',
  category: 'report',
  summary: '확인자와 확인 대상자, 사건 번호, 확인할 사실을 항목별로 적고 사실을 안 경위와 진실함을 다짐하며 서명하는 사실확인서',
  about: [
    '확인할 사실을 줄마다 하나씩 적으면 번호를 붙여요',
    '직접 본 사실, 전해 들은 사실, 기록으로 확인한 사실을 구분해 다짐 문구가 달라져요',
    '날짜가 빠진 사실이 있으면 알려 줘요',
    '인감을 찍으면 인감증명서를 첨부 목록에 자동으로 넣어요',
    '법원, 노동청, 보험사 제출 시 필요한 첨부를 안내합니다',
  ],
  risk: 'high',
  layout: 'form',
  fields: [
    F.text('subject', '확인 사항(제목)', { required: true, group: '확인 내용', placeholder: '2026년 근무 사실 확인' }),
    F.text('target', '확인 대상자', { group: '확인 내용', placeholder: '이도윤(새벽솔루션 제품개발팀)', hint: '누구에 관한 사실인지' }),
    F.select('basis', '사실을 안 경위', BASIS, { group: '확인 내용' }),
    F.area('facts', '확인하는 사실', { required: true, group: '확인 내용', hint: '줄마다 하나씩. 날짜, 장소, 사람을 구체적으로' }),
    F.text('submitTo', '제출처', { group: '확인 내용', placeholder: '서울지방고용노동청' }),
    F.text('caseNo', '사건 번호', { group: '확인 내용', placeholder: '2026진정1234' }),
    F.text('name', '확인자 성명', { required: true, group: '확인자' }),
    F.date('birth', '생년월일', { group: '확인자' }),
    F.text('homeAddr', '주소', { group: '확인자' }),
    F.phone('tel', '연락처', { group: '확인자' }),
    F.text('relation', '사건과의 관계', { group: '확인자', placeholder: '같은 부서 동료' }),
    F.select('seal', '서명 방식', [['sign', '서명 또는 도장'], ['seal', '인감 날인(인감증명서 첨부)']], { group: '제출' }),
    F.area('attachments', '첨부', { group: '제출', placeholder: '확인자 신분증 사본 1부' }),
    F.date('date', '작성일', { required: true, group: '제출' }),
  ],
  build(ctx) {
    const attach = splitLines(ctx.s('attachments'));
    if (ctx.values.seal === 'seal' && !attach.some((a) => /인감/.test(a))) attach.push('확인자 인감증명서 1부');
    return [
      title('사 실 확 인 서'),
      form('who', [
        formGroup('확인자', [
          [['성명', val(ctx, 'name')], ['생년월일', val(ctx, 'birth')]],
          [['연락처', val(ctx, 'tel')], ['관계', val(ctx, 'relation')]],
          [['주소', val(ctx, 'homeAddr')]],
        ]),
        formGroup('확인\n사항', [
          [['제목', val(ctx, 'subject')]],
          ...(ctx.has('target') ? [[['대상자', val(ctx, 'target')] as Pair]] : []),
          ...(ctx.has('caseNo') ? [[['사건 번호', val(ctx, 'caseNo')] as Pair]] : []),
          [['안 경위', [{ text: labelOf(BASIS, ctx.values.basis ?? 'direct'), field: 'basis' }]]],
        ]),
        formGroup('', [barRow('확인하는 사실'), [bodyCell(ctx, '', 'facts', 58, '1.')], ...(attach.length ? [[textCell(ctx, '첨부', attach, { mark: '1.' })]] : [])]),
      ]),
      para(ctx, 'oath', OATH[String(ctx.values.basis ?? 'direct')] ?? OATH.direct),
      signature(ctx, 'date', [{ title: '확인자', lines: [['확인자', 'name']] }], ctx.has('submitTo') ? [ctx.v('submitTo'), { text: ' 귀중' }] : undefined),
      note(ctx, 'n', `※ ${ctx.values.seal === 'seal' ? '확인자 이름 옆에 인감을 찍고 인감증명서를 붙입니다. ' : ''}법원, 수사기관에 낼 때는 신분증 사본을 붙입니다. 거짓 내용을 적어 제출하면 위증이 아니더라도 소송사기 등으로 처벌받을 수 있습니다.`),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    splitLines(trim(v.facts)).forEach((f, i) => {
      if (!/\d/.test(f)) issues.push({ level: 'info', field: 'facts', message: `${i + 1}번 사실에 날짜나 시각이 없어요. 언제 일인지 적으면 신빙성이 높아집니다` });
    });
    if (v.basis === 'heard') issues.push({ level: 'info', field: 'basis', message: '전해 들은 사실은 증거 가치가 낮아요. 누구에게서 언제 들었는지 적고, 직접 겪은 사람의 확인서도 받으세요' });
    if (/법원|노동청|경찰|검찰/.test(trim(v.submitTo)) && !trim(v.caseNo)) issues.push({ level: 'info', field: 'caseNo', message: '사건 번호를 적으면 담당자가 바로 찾을 수 있어요' });
    if (trim(v.target) && trim(v.target).startsWith(trim(v.name)) && trim(v.name)) issues.push({ level: 'warning', field: 'target', message: '확인자와 대상자가 같은 사람입니다. 본인의 진술은 진술서로 쓰세요' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 8. 내용증명
 * ══════════════════════════════════════════════ */

const LETTER_KIND: Array<[string, string]> = [
  ['payment', '대금 지급 요구'],
  ['terminate', '계약 해지 통보'],
  ['repair', '하자 보수 요구'],
  ['general', '그 밖의 통지'],
];

/** 지연손해금 = 원금 × 연이율 × 일수 ÷ 365 (원 미만 버림) */
export function lateInterest(principal: number, ratePct: number, days: number): number {
  if (!(principal > 0) || !(ratePct > 0) || !(days > 0)) return 0;
  return Math.floor((principal * ratePct * days) / 36500);
}

const letterRate = (v: Values) => (v.rate === 'custom' ? num(v.customRate) : num(v.rate ?? '6') || 6);

export const certifiedLetter: TemplateDef = {
  id: 'certified-letter',
  name: '내용증명',
  category: 'trade',
  summary: '미수금, 계약 해지, 하자 보수 요구를 근거 계약, 사실 관계, 요구, 기한, 불이행 시 조치 순으로 정리한 내용증명. 지연손해금 자동 계산',
  about: [
    '대금, 해지, 하자 보수마다 필요한 칸과 문장이 달라져요',
    '대금이면 원래 지급일부터 이행 기한까지 지연손해금을 계산합니다(상사 6%, 민사 5%, 약정 이율)',
    '근거 계약과 조항을 적어 요구의 근거를 분명히 해요',
    '기한이 너무 짧거나 거꾸로 들어가면 알려 줘요',
    '우체국 발송에 필요한 부수와 보관 기간을 안내합니다',
  ],
  risk: 'high',
  layout: 'standard',
  company: { name: 'fromName', ceo: 'fromCeo', addr: 'fromAddr', tel: 'fromTel' },
  fields: [
    F.select('kind', '용도', LETTER_KIND, { group: '제목' }),
    F.text('subject', '제목', { required: true, group: '제목', placeholder: '미지급 용역대금 지급 요청' }),
    F.text('fromName', '발신인(상호 또는 성명)', { required: true, group: '발신인' }),
    F.text('fromCeo', '대표자', { group: '발신인' }),
    F.text('fromAddr', '주소', { required: true, group: '발신인' }),
    F.phone('fromTel', '연락처', { group: '발신인' }),
    F.text('toName', '수신인(상호 또는 성명)', { required: true, group: '수신인' }),
    F.text('toCeo', '대표자', { group: '수신인' }),
    F.text('toAddr', '주소', { required: true, group: '수신인', hint: '등기부나 계약서에 적힌 주소로. 주소가 틀리면 도달이 증명되지 않아요' }),
    F.text('contractName', '관련 계약', { group: '근거', placeholder: '쇼핑몰 구축 용역계약' }),
    F.date('contractDate', '계약일', { group: '근거' }),
    F.text('clause', '근거 조항', { group: '근거', placeholder: '계약서 제12조(대금 지급)' }),
    F.area('facts', '사실 관계', { required: true, group: '본문', hint: '계약일, 내용, 상대가 하지 않은 일을 줄마다 하나씩', placeholder: '2026년 9월 1일 홈페이지 구축 용역계약을 맺었습니다.\n10월 31일 결과물을 납품하고 검수 확인을 받았습니다.\n잔금 1,320만원이 지급일인 11월 30일이 지나도록 지급되지 않았습니다.' }),
    F.area('defects', '하자 내용', { group: '본문', hint: '줄마다 하나씩', showIf: (v) => v.kind === 'repair' }),
    F.date('terminateDate', '해지일', { group: '본문', hint: '비우면 이 통지가 도달한 날', showIf: (v) => v.kind === 'terminate' }),
    F.area('demand', '요구 사항', { required: true, group: '본문', placeholder: '미지급 잔금 13,200,000원을 아래 계좌로 지급해 주시기 바랍니다.' }),
    F.money('amount', '청구 금액(원금)', { group: '대금', showIf: (v) => (v.kind ?? 'payment') === 'payment' }),
    F.date('origDue', '원래 지급일', { group: '대금', showIf: (v) => (v.kind ?? 'payment') === 'payment', hint: '다음 날부터 지연손해금을 계산해요' }),
    F.select('rate', '지연손해금 이율', [['6', '연 6%(상거래, 상법 제54조)'], ['5', '연 5%(민사, 민법 제379조)'], ['custom', '계약서의 약정 이율'], ['0', '청구 안 함']], { group: '대금', showIf: (v) => (v.kind ?? 'payment') === 'payment' }),
    F.num('customRate', '약정 이율(연 %)', { group: '대금', showIf: (v) => (v.kind ?? 'payment') === 'payment' && v.rate === 'custom' }),
    F.text('account', '입금 계좌', { group: '대금', showIf: (v) => (v.kind ?? 'payment') === 'payment', placeholder: '국민은행 123456-01-234567 (예금주 새벽솔루션)' }),
    F.date('deadline', '이행 기한', { required: true, group: '기한' }),
    F.select('consequence', '기한을 넘기면', [['legal', '법적 조치 예고'], ['soft', '추가 협의 요청']], { group: '기한' }),
    F.area('attachments', '첨부', { group: '발송', placeholder: '계약서 사본 1부\n검수 확인서 사본 1부' }),
    F.date('date', '발송일', { required: true, group: '발송' }),
  ],
  build(ctx) {
    const kind = String(ctx.values.kind ?? 'payment');
    const facts = splitLines(ctx.s('facts'));
    const legal = (ctx.values.consequence ?? 'legal') === 'legal';
    const amt = num(ctx.values.amount);
    const rate = letterRate(ctx.values);
    const days = daysBetween(trim(ctx.values.origDue), trim(ctx.values.deadline));
    const interest = ctx.values.rate === '0' ? 0 : lateInterest(amt, rate, days);
    const attach = splitLines(ctx.s('attachments'));
    const basis: Array<[string, Inline[]]> = [
      ...(ctx.has('contractName') ? [['관련 계약', [ctx.v('contractName'), ...(ctx.has('contractDate') ? [{ text: ' (' }, ctx.v('contractDate'), { text: ' 체결)' }] : [])]] as [string, Inline[]]] : []),
      ...(ctx.has('clause') ? [['근거 조항', val(ctx, 'clause')] as [string, Inline[]]] : []),
    ];
    const consequence = !legal
      ? '기한까지 이행이 어려우면 그 사유와 이행 계획을 서면으로 알려 주시기 바랍니다.'
      : kind === 'payment'
        ? '기한까지 이행하지 않으면 부득이 지급명령, 소송 등 법적 절차를 진행할 예정이며, 이에 따른 지연손해금과 소송 비용은 귀하(귀사)가 부담하게 됨을 알려 드립니다.'
        : kind === 'repair'
          ? '기한까지 보수하지 않으면 당사가 다른 업체에 보수를 맡기고 그 비용과 손해의 배상을 청구하겠습니다.'
          : '기한까지 이행하지 않으면 손해배상 청구 등 법적 절차를 진행할 예정임을 알려 드립니다.';
    return [
      title('내 용 증 명'),
      form('parties', [
        formGroup('발신인', [
          [[ctx.has('fromCeo') ? '상호' : '성명', val(ctx, 'fromName', '발신인')], ...(ctx.has('fromCeo') ? [['대표자', val(ctx, 'fromCeo')] as Pair] : [])],
          [['주소', val(ctx, 'fromAddr', '주소')]],
          ...(ctx.has('fromTel') ? [[['연락처', val(ctx, 'fromTel')] as Pair]] : []),
        ]),
        formGroup('수신인', [
          [[ctx.has('toCeo') ? '상호' : '성명', val(ctx, 'toName', '수신인')], ...(ctx.has('toCeo') ? [['대표자', val(ctx, 'toCeo')] as Pair] : [])],
          [['주소', val(ctx, 'toAddr', '주소')]],
        ]),
        formGroup('', [[['제목', [{ ...ctx.v('subject'), bold: true }]]], ...basis.map((b): Pair[] => [b])]),
      ]),
      para(ctx, 'greet', '귀하(귀사)의 무궁한 발전을 기원하며, 아래와 같이 통지합니다.'),
      section('h-facts', '1. 사실 관계'),
      facts.length ? { id: 'facts', type: 'list', ordered: true, items: facts.map((t) => [{ text: t, field: 'facts' }]) } : textOf(ctx, 'facts', 'facts'),
      ...(kind === 'repair' ? [section('h-defects', '2. 하자 내용'), lines(ctx, 'defects', 'defects', true)] : []),
      ...(kind === 'terminate'
        ? [
            section('h-term', '2. 해지 통지'),
            para(
              ctx,
              'term',
              `이에 ${ctx.has('clause') ? '{{clause}}에 따라 ' : ''}위 계약을 ${ctx.has('terminateDate') ? '{{terminateDate}}자로' : '이 통지가 귀하(귀사)에게 도달한 날'} 해지함을 통지합니다. 해지에 따라 이미 이행된 부분의 대금 정산과 제공한 자료의 반환을 요청합니다.`
            ),
          ]
        : []),
      section('h-demand', `${kind === 'repair' || kind === 'terminate' ? 3 : 2}. 요구 사항`),
      textOf(ctx, 'demand', 'demand'),
      ...(kind === 'payment' && amt > 0
        ? [
            { ...callout('amount', '청구 금액', [{ text: amountInWords(amt + interest), field: 'amount' }]), join: interest > 0 } as Block,
            ...(interest > 0
              ? [
                  table(
                    'interest',
                    ['원금', '지연 기간', '이율', '지연손해금', '합계'],
                    [[won(amt, 'amount'), [{ text: `${formatNumber(days)}일`, field: 'origDue' }], [{ text: `연 ${rate}%`, field: 'rate' }], [{ text: formatWon(interest) }], [{ text: formatWon(amt + interest), bold: true }]]],
                    { widths: [22, 18, 14, 22, 24], align: ['right', 'center', 'center', 'right', 'right'] }
                  ),
                  note(ctx, 'interest-n', '※ 지연손해금은 원래 지급일 다음 날부터 이행 기한까지로 계산했으며, 실제 지급일까지 계속 늘어납니다.'),
                ]
              : []),
          ]
        : []),
      ...opt(ctx, 'account', () => [form('account', [formGroup('', [[['입금 계좌', val(ctx, 'account')]]])])]),
      para(ctx, 'deadline', '위 요구 사항을 {{deadline|이행 기한}}까지 이행하여 주시기 바랍니다.'),
      para(ctx, 'consequence', consequence),
      ...(attach.length ? [form('attach', [formGroup('', [[bodyCell(ctx, '첨부', 'attachments', undefined, '1.')]])])] : []),
      signature(ctx, 'date', [{ title: '발신인', self: true, lines: ctx.has('fromCeo') ? [['상호', 'fromName'], ['대표자', 'fromCeo']] : [['발신인', 'fromName']] }]),
      note(ctx, 'post', '※ 같은 내용 3부를 우체국에 가져가 내용증명으로 보내면 발신인, 수신인, 우체국이 1부씩 가집니다. 우체국은 3년간 보관합니다. 내용증명은 통지 사실을 증명할 뿐 그 자체로 강제력은 없습니다.'),
    ];
  },
  validate(v) {
    const kind = String(v.kind ?? 'payment');
    const issues = dateOrder(v, 'date', 'deadline', '이행 기한이 발송일보다 빠릅니다', 'error');
    const d = daysBetween(trim(v.date), trim(v.deadline));
    if (Number.isFinite(d) && d >= 0 && d < 7) issues.push({ level: 'info', field: 'deadline', message: '수신인이 받는 데 며칠 걸리므로 기한은 보통 발송일로부터 7일에서 14일 뒤로 잡습니다' });
    if (kind === 'payment') {
      if (!num(v.amount)) issues.push({ level: 'warning', field: 'amount', message: '청구 금액을 적어야 요구가 분명해집니다' });
      if (num(v.amount) && !trim(v.origDue) && v.rate !== '0') issues.push({ level: 'info', field: 'origDue', message: '원래 지급일을 넣으면 지연손해금을 함께 청구할 수 있어요' });
      if (v.rate === 'custom' && num(v.customRate) > 20) issues.push({ level: 'warning', field: 'customRate', message: '금전 거래의 이자와 지연손해금은 연 20%를 넘을 수 없습니다(이자제한법)' });
    }
    if (kind === 'terminate' && !trim(v.clause)) issues.push({ level: 'warning', field: 'clause', message: '해지 근거(계약 조항이나 상대의 위반 사실)를 적어야 해지의 효력을 두고 다툼이 줄어요' });
    if (kind === 'repair' && !trim(v.defects)) issues.push({ level: 'warning', field: 'defects', message: '어떤 하자인지 구체적으로 적으세요' });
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
    '결제 조건과 입금 계좌를 함께 적어 대금 회수가 빨라져요. 세금계산서를 대신하지는 않아요',
  ],
  risk: 'low',
  layout: 'form',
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
        col('qty', '수량', 'number', { width: 10, required: true }),
        col('price', '단가', 'money', { width: 12, required: true }),
      ],
      { required: true, group: '품목', emptyRows: 5 }
    ),
    F.select('vat', '부가세', VAT_OPTIONS, { group: '품목' }),
    F.money('prevBalance', '전잔금', { group: '잔액' }),
    F.money('received', '입금액', { group: '잔액' }),
    F.text('receiver', '인수자', { group: '잔액', placeholder: '받은 사람 이름' }),
    F.text('payTerms', '결제 조건', { group: '결제', placeholder: '월말 마감, 다음 달 10일 현금' }),
    F.text('bank', '입금 계좌', { group: '결제', placeholder: '신한은행 110-123-456789 (예금주 동방사무기기)' }),
    F.text('memo', '비고', { group: '결제' }),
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
      title('거 래 명 세 서', `(${copy})`),
      {
        id: 'parties',
        type: 'masthead',
        to: [ctx.v('buyName', '공급받는자'), { text: ' 귀중' }],
        lines: [
          [{ text: '거 래 일 : ' }, ctx.v('date')],
          [{ text: '번      호 : ' }, ctx.v('docNo')],
          ...(ctx.has('buyBizNo') ? [[{ text: '등록번호 : ' }, ctx.v('buyBizNo')]] : []),
          ...(ctx.has('buyCeo') ? [[{ text: '대 표 자 : ' }, ctx.v('buyCeo')]] : []),
          ...(ctx.has('buyAddr') ? [[ctx.v('buyAddr')]] : []),
        ],
        party: formGroup('공\n급\n자', [
          [['등록번호', val(ctx, 'supBizNo')]],
          [['상호', val(ctx, 'supName', '상호')], ['대표자', val(ctx, 'supCeo', '대표자'), 'seal']],
          [['주소', val(ctx, 'supAddr', '주소')]],
          ...(ctx.has('supType') || ctx.has('supItem') ? [[['업태', val(ctx, 'supType', '업태')], ['종목', val(ctx, 'supItem', '종목')]] as Pair[]] : []),
          ...(ctx.has('supTel') ? [[['연락처', val(ctx, 'supTel')] as Pair]] : []),
        ]),
      },
      { ...callout('total', '합계 금액', t.total > 0 ? [{ text: `${amountInWords(t.total)}  ${mode === 'none' ? '면세' : '부가세 포함'}` }] : [{ text: '[품목을 넣으면 자동 계산]', placeholder: true }]), join: true } as Block,
      itemsTable(ctx, 'items', 'items', {
        foot,
        fill: true,
        join: true,
        extra: [
          { label: '공급가액', width: 14, value: (r) => (Number.isFinite(lineTax(r, mode).supply) ? formatNumber(lineTax(r, mode).supply) : '') },
          { label: '세액', width: 15, value: (r) => (Number.isFinite(lineTax(r, mode).tax) ? formatNumber(lineTax(r, mode).tax) : '') },
        ],
      }),
      form('balance', [
        formGroup('잔액', [
          [['전잔금', won(prev, 'prevBalance', '0원')], ['입금액', won(recv, 'received', '0원')]],
          [['이번 잔액', [{ text: formatWon(balance), bold: true }]], { label: '인수자', value: val(ctx, 'receiver', '인수자'), seal: 'text' }],
        ]),
        ...(ctx.has('payTerms') || ctx.has('bank') || ctx.has('memo')
          ? [
              formGroup('결제', [
                ...(ctx.has('payTerms') ? [[['결제 조건', val(ctx, 'payTerms')] as Pair]] : []),
                ...(ctx.has('bank') ? [[['입금 계좌', val(ctx, 'bank')] as Pair]] : []),
                ...(ctx.has('memo') ? [[['비고', val(ctx, 'memo')] as Pair]] : []),
              ]),
            ]
          : []),
      ]),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    rowsOf(v, 'items').forEach((r, i) => {
      if (trim(r.name) && (!Number.isFinite(parseNumber(r.qty)) || !Number.isFinite(parseNumber(r.price)))) issues.push({ level: 'warning', field: 'items', message: `${i + 1}행: 수량과 단가를 숫자로 적어야 금액이 계산돼요` });
    });
    if (num(v.received) > num(v.prevBalance) + statementTotals(rowsOf(v, 'items'), String(v.vat ?? 'separate')).total) issues.push({ level: 'warning', field: 'received', message: '입금액이 전잔금과 이번 합계를 더한 금액보다 큽니다' });
    if (trim(v.supBizNo) && trim(v.supBizNo) === trim(v.buyBizNo)) issues.push({ level: 'warning', field: 'buyBizNo', message: '공급자와 공급받는자의 등록번호가 같습니다' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 10. 합의서
 * ══════════════════════════════════════════════ */

/** ISO 날짜에 달 수를 더한다. 말일을 넘으면 그 달 말일 */
export function addMonths(iso: string, n: number): string {
  const d = parseDate(iso);
  if (!d) return '';
  const [y, m, day] = d.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(day, last))).toISOString().slice(0, 10);
}

/** 금액을 n회로 나눈 일정. 끝 회차에 나머지. 매달 같은 날 */
export function installments(total: number, n: number, first: string): Array<{ no: number; date: string; amount: number }> {
  const cnt = Math.max(1, Math.min(120, Math.floor(n)));
  // 금액이 비어 있으면 회차와 날짜만 채우고 금액은 손으로 쓸 빈칸으로 둔다
  const each = total > 0 ? Math.floor(total / cnt / 10) * 10 : 0;
  return Array.from({ length: cnt }, (_, i) => ({ no: i + 1, date: first ? addMonths(first, i) : '', amount: !(total > 0) ? 0 : i === cnt - 1 ? total - each * (cnt - 1) : each }));
}

const scheduleTable = (id: string, plan: ReturnType<typeof installments>, field: string): Block =>
  table(
    id,
    ['회차', '지급일', '금액'],
    plan.map((p) => [`${p.no}회`, [{ text: p.date ? formatDateKo(p.date) : '[지급일]', placeholder: !p.date || undefined, field }], won(p.amount)]),
    { widths: [16, 44, 40], align: ['center', 'center', 'right'], foot: [{ label: '합계', value: won(plan.reduce((a, p) => a + p.amount, 0)).map((r) => ({ ...r, bold: true })) }] }
  );

const partyFields = (p: 'a' | 'b', who: string) => [
  F.text(`${p}Name`, `${who} 상호 또는 성명`, { required: true, group: who }),
  F.text(`${p}Id`, '사업자등록번호 또는 생년월일', { group: who }),
  F.text(`${p}Addr`, '주소', { group: who }),
  F.phone(`${p}Tel`, '연락처', { group: who }),
];

/** 합의금: 직접 적은 금액, 없으면 내역 합계 */
const settleAmount = (v: Values) => num(v.amount) || rowsOf(v, 'breakdown').reduce((a, r) => a + num(r.amount), 0);

export const settlementAgreement: TemplateDef = {
  id: 'settlement-agreement',
  name: '합의서',
  category: 'trade',
  summary: '분쟁이나 사고의 경위, 합의 내용, 합의금 내역과 분할 지급 일정, 부제소, 후유증 유보, 위약금, 관할 법원까지 갖춘 합의서',
  about: [
    '갑과 을의 신원, 사건 개요, 합의 내용을 조항으로 정리해요',
    '치료비, 수리비, 위자료처럼 합의금 내역을 적으면 합계를 계산해요',
    '나누어 지급하면 회차별 지급일과 금액 표를 만들고, 연체 시 남은 금액을 한 번에 받는 조항이 들어가요',
    '손해배상 합의엔 예상 못 한 후유증을 따로 청구할 수 있는 유보 조항을 넣을 수 있어요',
    '부제소, 처벌불원, 비밀 유지, 위약금, 관할 법원 조항을 골라 넣어요',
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
    F.items('breakdown', '합의금 내역', [col('name', '항목', 'text', { width: 60, required: true }), col('amount', '금액', 'money', { width: 40, required: true })], { group: '합의금', emptyRows: 0 }),
    F.money('amount', '합의금', { group: '합의금', hint: '비우면 내역 합계를 써요' }),
    F.select('payer', '지급하는 쪽', [['a', '갑'], ['b', '을']], { group: '합의금' }),
    F.select('payPlan', '지급 방식', [['once', '한 번에'], ['split', '나누어 지급']], { group: '합의금' }),
    F.date('payDate', '지급 기한', { group: '합의금', showIf: (v) => v.payPlan !== 'split' }),
    F.num('splitCount', '나누는 횟수', { group: '합의금', default: '3', showIf: (v) => v.payPlan === 'split' }),
    F.date('firstPayDate', '첫 지급일', { group: '합의금', hint: '이후 매달 같은 날', showIf: (v) => v.payPlan === 'split' }),
    F.text('payMethod', '지급 방법', { group: '합의금', placeholder: '을 명의 계좌로 이체' }),
    F.select('noSuit', '민사 청구 포기(부제소)', [['yes', '넣기'], ['no', '빼기']], { group: '조항' }),
    F.select('reserve', '예상 못 한 후유증 유보', [['yes', '넣기'], ['no', '빼기']], { group: '조항', hint: '합의 때 예상할 수 없었던 후유증은 따로 청구할 수 있게', showIf: (v) => (v.kind ?? 'damage') === 'damage' }),
    F.select('noPunish', '처벌을 원하지 않음(처벌불원)', [['no', '빼기'], ['yes', '넣기']], { group: '조항', hint: '형사 사건일 때만' }),
    F.select('secret', '비밀 유지', [['no', '빼기'], ['yes', '넣기']], { group: '조항' }),
    F.money('penalty', '위약금', { group: '조항', hint: '합의를 어긴 쪽이 물 금액' }),
    F.text('court', '관할 법원', { group: '조항', placeholder: '서울서부지방법원' }),
    F.text('witness', '입회인 성명', { group: '서명' }),
    F.date('date', '작성일', { required: true, group: '서명' }),
  ],
  build(ctx) {
    const art = articles(ctx, 'art');
    const amt = settleAmount(ctx.values);
    const payer = ctx.values.payer === 'b' ? '을' : '갑';
    const payee = payer === '갑' ? '을' : '갑';
    const split = ctx.values.payPlan === 'split';
    const plan = split ? installments(amt, num(ctx.values.splitCount) || 3, trim(ctx.values.firstPayDate)) : [];
    const bd = ctx.items('breakdown');
    const damage = (ctx.values.kind ?? 'damage') === 'damage';
    const penalty = num(ctx.values.penalty);
    const method = ctx.has('payMethod') ? '{{payMethod}}으로 ' : '';
    return [
      title('합 의 서'),
      form('parties', [
        ...(['a', 'b'] as const).map((p) =>
          formGroup(p === 'a' ? '갑' : '을', [
            [['상호(성명)', val(ctx, `${p}Name`, '상호 또는 성명')], ['연락처', val(ctx, `${p}Tel`, '연락처')]],
            [['등록번호\n(생년월일)', val(ctx, `${p}Id`, '등록번호 또는 생년월일')]],
          ])
        ),
        formGroup('', [[['사건', val(ctx, 'matter')]]]),
      ]),
      para(ctx, 'intro', '갑과 을은 위 사건에 관하여 다음과 같이 합의한다.'),
      ...art('background', '사건 개요', '{{background|사건 개요}}'),
      ...art('terms', '합의 내용', splitLines(ctx.s('terms')).length ? splitLines(ctx.s('terms')) : ['{{terms|합의 내용}}']),
      ...(amt > 0
        ? [
            ...art(
              'pay',
              '합의금',
              split
                ? [
                    `${payer}은 ${payee}에게 합의금으로 ${amountInWords(amt)}을 아래 표와 같이 ${plan.length}회에 나누어 ${method}지급한다.`,
                    `${payer}이 2회 이상 지급하지 않으면 기한의 이익을 잃고 남은 금액 전부를 즉시 지급한다.`,
                  ]
                : [
                    `${payer}은 ${payee}에게 합의금으로 ${amountInWords(amt)}을 {{payDate|지급 기한}}까지 ${method}지급한다.`,
                    `${payer}이 위 기한까지 합의금을 지급하지 않으면 ${payee}은 이 합의를 해제할 수 있다.`,
                  ]
            ),
            ...(bd.length
              ? [table('breakdown', ['합의금 내역', '금액'], bd.map((r) => [[{ text: trim(r.name), field: 'breakdown' }], [{ text: formatWon(num(r.amount)), field: 'breakdown' }]]), { widths: [60, 40], align: ['left', 'right'], foot: [{ label: '합계', value: [{ text: formatWon(bd.reduce((a, r) => a + num(r.amount), 0)), bold: true }] }] })]
              : []),
            ...(split ? [scheduleTable('schedule', plan, 'firstPayDate')] : []),
          ]
        : []),
      ...(ctx.values.noSuit === 'no'
        ? []
        : art('nosuit', '부제소', `갑과 을은 이 합의로 위 사건에 관한 모든 분쟁이 끝났음을 확인하고, 앞으로 이 사건과 관련하여 서로 민사상 청구를 하거나 이의를 제기하지 않는다.${amt > 0 ? ' 다만 합의금이 모두 지급된 때에 효력이 생긴다.' : ''}`)),
      ...(damage && ctx.values.reserve !== 'no' ? art('reserve', '후유증', '이 합의는 합의 당시 예상할 수 없었던 후유증이나 추가 손해에는 미치지 않으며, 그러한 손해가 생기면 갑과 을이 따로 협의한다.') : []),
      ...(ctx.values.noPunish === 'yes' ? art('nopunish', '처벌불원', `${payee}은 ${payer}에 대한 형사 처벌을 원하지 않으며, 이미 제출한 고소가 있으면 취하한다.`) : []),
      ...(ctx.values.secret === 'yes' ? art('secret', '비밀 유지', '갑과 을은 이 합의의 내용과 합의금을 제3자에게 알리지 않는다. 다만 법령에 따라 공개해야 하거나 변호사, 세무사 등 전문가에게 알리는 경우는 예외로 한다.') : []),
      ...(penalty > 0 ? art('penalty', '위약금', `갑 또는 을이 이 합의를 위반하면 상대방에게 위약금으로 ${amountInWords(penalty)}을 지급한다.`) : []),
      ...(ctx.has('court') ? art('court', '관할', '이 합의와 관련한 분쟁은 {{court}}을 관할 법원으로 한다.') : []),
      ...art('effect', '효력', `이 합의서는 갑과 을이 서명 또는 날인한 날부터 효력이 생기며, ${ctx.has('witness') ? '3부를 작성하여 갑, 을, 입회인이' : '2부를 작성하여 갑과 을이'} 각 1부씩 보관한다.`),
      signature(ctx, 'date', [
        { title: '갑', lines: [['상호(성명)', 'aName'], ['주소', 'aAddr']] },
        { title: '을', lines: [['상호(성명)', 'bName'], ['주소', 'bAddr']] },
        ...(ctx.has('witness') ? [{ title: '입회인', lines: [['성명', 'witness']] as Array<[string, string]> }] : []),
      ]),
    ];
  },
  validate(v) {
    const issues = dateOrder(v, 'date', v.payPlan === 'split' ? 'firstPayDate' : 'payDate', '지급일이 작성일보다 빠릅니다');
    const amt = settleAmount(v);
    const bdSum = rowsOf(v, 'breakdown').reduce((a, r) => a + num(r.amount), 0);
    if (num(v.amount) > 0 && bdSum > 0 && bdSum !== num(v.amount)) issues.push({ level: 'warning', field: 'amount', message: `합의금 ${formatWon(num(v.amount))}과 내역 합계 ${formatWon(bdSum)}가 다릅니다` });
    if (amt > 0 && v.payPlan !== 'split' && !trim(v.payDate)) issues.push({ level: 'warning', field: 'payDate', message: '합의금이 있으면 지급 기한을 적어야 다툼이 줄어듭니다' });
    if (amt > 0 && v.payPlan === 'split' && !trim(v.firstPayDate)) issues.push({ level: 'warning', field: 'firstPayDate', message: '첫 지급일을 넣어야 회차별 지급일이 정해져요' });
    if (v.noPunish === 'yes') issues.push({ level: 'info', field: 'noPunish', message: '처벌불원은 폭행, 과실치상처럼 피해자가 원하지 않으면 처벌할 수 없는 죄(반의사불벌죄)에서 효력이 큽니다. 그 밖의 죄에서는 형을 정할 때 참작됩니다' });
    if ((v.kind ?? 'damage') === 'damage' && v.reserve === 'no') issues.push({ level: 'info', field: 'reserve', message: '후유증 유보 조항이 없으면 나중에 생긴 손해를 청구하기 어려워질 수 있어요' });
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
  summary: '지킬 일과 기한, 지키지 않았을 때 책임을 적고 서명하는 각서. 돈을 갚는 약속이면 이자, 분할 상환 일정, 연대보증인까지',
  about: [
    '약속할 내용을 줄마다 적으면 번호를 붙여요',
    '나누어 갚으면 회차별 상환일과 금액 표를 만들고, 연체 시 남은 금액을 한 번에 갚는 조항이 들어가요',
    '이자와 지연이자가 연 20%를 넘으면 알려 줘요(이자제한법)',
    '연대보증인을 넣을 수 있어요',
    '강제집행까지 필요하면 공정증서로 만들도록 안내합니다',
  ],
  risk: 'high',
  layout: 'form',
  fields: [
    F.select('kind', '종류', [['money', '돈을 갚는 약속'], ['conduct', '행동 약속(재발 방지 등)'], ['general', '그 밖의 약속']], { group: '내용' }),
    F.text('recipient', '받는 사람', { required: true, group: '내용' }),
    F.area('promises', '약속 내용', { required: true, group: '내용', hint: '줄마다 하나씩' }),
    F.date('deadline', '이행 기한', { group: '내용', hint: '나누어 갚으면 비워 둬도 돼요' }),
    F.area('penalty', '지키지 않으면', { group: '내용', placeholder: '남은 금액 전부를 즉시 갚고, 연 12%의 지연이자를 더하여 지급합니다.' }),
    F.money('amount', '금액', { group: '금전', showIf: (v) => (v.kind ?? 'money') === 'money' }),
    F.num('interest', '이자(연 %)', { group: '금전', hint: '없으면 비워 두세요', showIf: (v) => (v.kind ?? 'money') === 'money' }),
    F.num('lateRate', '지연이자(연 %)', { group: '금전', showIf: (v) => (v.kind ?? 'money') === 'money' }),
    F.select('payPlan', '갚는 방식', [['once', '한 번에'], ['split', '나누어 갚기']], { group: '금전', showIf: (v) => (v.kind ?? 'money') === 'money' }),
    F.num('splitCount', '나누는 횟수', { group: '금전', default: '5', showIf: (v) => (v.kind ?? 'money') === 'money' && v.payPlan === 'split' }),
    F.date('firstPayDate', '첫 상환일', { group: '금전', hint: '이후 매달 같은 날', showIf: (v) => (v.kind ?? 'money') === 'money' && v.payPlan === 'split' }),
    F.text('account', '입금 계좌', { group: '금전', showIf: (v) => (v.kind ?? 'money') === 'money' }),
    F.text('name', '작성자 성명', { required: true, group: '작성자' }),
    F.date('birth', '생년월일', { group: '작성자' }),
    F.text('homeAddr', '주소', { group: '작성자' }),
    F.phone('tel', '연락처', { group: '작성자' }),
    F.text('guarantor', '연대보증인 성명', { group: '연대보증인', hint: '없으면 비워 두세요' }),
    F.text('guarantorAddr', '연대보증인 주소', { group: '연대보증인' }),
    F.phone('guarantorTel', '연대보증인 연락처', { group: '연대보증인' }),
    F.money('guaranteeMax', '보증 한도', { group: '연대보증인', hint: '앞으로 생길 빚까지 보증하는 근보증이면 최고액을 꼭 정해야 해요(민법 제428조의3)' }),
    F.date('date', '작성일', { required: true, group: '서명' }),
  ],
  build(ctx) {
    const money = (ctx.values.kind ?? 'money') === 'money';
    const amt = money ? num(ctx.values.amount) : 0;
    const split = money && ctx.values.payPlan === 'split';
    const plan = split ? installments(amt, num(ctx.values.splitCount) || 5, trim(ctx.values.firstPayDate)) : [];
    const rate = num(ctx.values.interest);
    const late = num(ctx.values.lateRate);
    const parties: Array<{ title: string; lines: Array<[string, string]> }> = [{ title: '작성자', lines: [['작성자', 'name']] }];
    if (ctx.has('guarantor')) parties.push({ title: '연대\n보증인', lines: [['성명', 'guarantor']] });
    const terms: Array<[string, Inline[]]> = [
      ...(amt > 0 ? [['금액', [{ text: amountInWords(amt), field: 'amount' }]] as [string, Inline[]]] : []),
      ...(money && rate > 0 ? [['이자', [{ text: `연 ${rate}%`, field: 'interest' }]] as [string, Inline[]]] : []),
      ...(split ? [['갚는 방식', [{ text: `${plan.length}회 분할, 매달 `, field: 'payPlan' }, ...(plan[0]?.date ? [{ text: `${Number(plan[0].date.slice(8))}일`, field: 'firstPayDate' }] : [{ text: '[상환일]', field: 'firstPayDate', placeholder: true, blank: 2.5 }, { text: '일' }])]] as [string, Inline[]]] : []),
      ...(!split && (ctx.has('deadline') || amt > 0) ? [['이행 기한', val(ctx, 'deadline')] as [string, Inline[]]] : []),
      ...(money && ctx.has('account') ? [['입금 계좌', val(ctx, 'account')] as [string, Inline[]]] : []),
    ];
    return [
      title('각 서'),
      form('who', [
        formGroup('작성자', [
          [['성명', val(ctx, 'name')], ['생년월일', val(ctx, 'birth')]],
          [['주소', val(ctx, 'homeAddr')]],
          [['연락처', val(ctx, 'tel')]],
        ]),
        ...(ctx.has('guarantor')
          ? [
              formGroup('연대\n보증인', [
                [['성명', val(ctx, 'guarantor')], ['연락처', val(ctx, 'guarantorTel', '연락처')]],
                [['주소', val(ctx, 'guarantorAddr', '주소')]],
              ]),
            ]
          : []),
      ]),
      para(ctx, 'intro', '본인 {{name|작성자}}은(는) 다음 사항을 틀림없이 이행할 것을 각서합니다.'),
      form('promise', [
        formGroup('', [
          ...terms.map((x): Pair[] => [x]),
          [bodyCell(ctx, '약속 내용', 'promises', 32, '1.')],
          ...(ctx.has('penalty') ? [[bodyCell(ctx, '지키지\n않으면', 'penalty', 16, '')]] : []),
        ]),
      ]),
      ...(split ? [scheduleTable('schedule', plan, 'firstPayDate'), para(ctx, 'accel', '위 상환을 2회 이상 하지 않으면 기한의 이익을 잃고 남은 금액 전부를 즉시 갚겠습니다.')] : []),
      ...(money && late > 0 ? [para(ctx, 'late', `갚아야 할 날까지 갚지 않은 금액에는 그다음 날부터 다 갚는 날까지 연 ${late}%의 지연이자를 더하여 갚겠습니다.`)] : []),
      ...(ctx.has('guarantor')
        ? [para(ctx, 'guar', `연대보증인 {{guarantor}}은(는) 작성자가 위 사항을 이행하지 않으면 작성자와 연대하여 책임을 집니다.${num(ctx.values.guaranteeMax) > 0 ? ` 보증 한도는 ${amountInWords(num(ctx.values.guaranteeMax))}으로 합니다.` : ''}`)]
        : []),
      signature(ctx, 'date', parties, [ctx.v('recipient', '받는 사람'), { text: ' 귀하' }]),
      note(ctx, 'n', '※ 각서만으로는 바로 강제집행을 할 수 없습니다. 돈을 갚는 약속을 확실히 하려면 공증사무소에서 집행력 있는 공정증서로 만드세요. 보증은 보증인이 기명날인 또는 서명한 서면이어야 효력이 있습니다(민법 제428조의2).'),
    ];
  },
  validate(v) {
    const money = (v.kind ?? 'money') === 'money';
    const issues = dateOrder(v, 'date', v.payPlan === 'split' ? 'firstPayDate' : 'deadline', '기한이 작성일보다 빠릅니다');
    if (money && !num(v.amount)) issues.push({ level: 'warning', field: 'amount', message: '돈을 갚는 약속이면 금액을 적어야 합니다' });
    if (money && num(v.interest) > 20) issues.push({ level: 'error', field: 'interest', message: '이자가 법정 최고 이율 연 20%를 넘습니다. 넘는 부분은 무효입니다(이자제한법)' });
    if (money && num(v.lateRate) > 20) issues.push({ level: 'warning', field: 'lateRate', message: '금전 거래의 지연이자도 연 20%를 넘을 수 없습니다' });
    if (money && v.payPlan === 'split' && !trim(v.firstPayDate)) issues.push({ level: 'warning', field: 'firstPayDate', message: '첫 상환일을 넣어야 회차별 상환일이 정해져요' });
    if (trim(v.guarantor) && !num(v.guaranteeMax) && !num(v.amount)) issues.push({ level: 'info', field: 'guaranteeMax', message: '금액이 정해지지 않은 채무를 보증하면 보증 최고액을 적어야 효력이 있어요(민법 제428조의3)' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 12. 품의서
 * ══════════════════════════════════════════════ */

const QUOTE_KIND: Array<[string, string]> = [
  ['purchase', '구매'],
  ['contract', '계약'],
  ['expense', '지출'],
  ['etc', '기타'],
];

export const approvalRequest: TemplateDef = {
  id: 'approval-request',
  name: '품의서',
  category: 'ops',
  summary: '구매, 계약, 지출을 결재받는 품의서. 세부 내역 금액과 부가세, 예산 잔액, 기대 효과까지',
  about: [
    '세부 내역을 넣으면 공급가액, 부가세, 품의 금액이 계산돼요',
    '예산액과 이미 쓴 금액을 넣으면 집행 후 잔액이 나옵니다',
    '예산을 넘으면 알려 줘요',
    '업체별 비교 견적을 표로 붙이고, 최저가가 아닌 업체를 고르면 선정 사유를 묻습니다',
    '결재선을 3단계나 4단계로 고르고 협조 부서를 적어요',
  ],
  risk: 'low',
  layout: 'report',
  fields: [
    F.text('docNo', '문서 번호', { group: '기본 정보', placeholder: '경영지원-2026-112' }),
    F.date('date', '기안일', { required: true, group: '기본 정보' }),
    F.text('dept', '기안 부서', { required: true, group: '기본 정보' }),
    F.text('drafter', '기안자', { required: true, group: '기본 정보' }),
    F.select('line', '결재선', [['3', '담당, 팀장, 대표'], ['4', '담당, 팀장, 본부장, 대표']], { group: '기본 정보' }),
    F.text('coop', '협조 부서', { group: '기본 정보', placeholder: '재무팀' }),
    F.select('kind', '품의 구분', [['purchase', '구매'], ['contract', '계약'], ['expense', '지출'], ['etc', '기타']], { group: '품의 내용' }),
    F.text('subject', '제목', { required: true, group: '품의 내용', placeholder: '업무용 노트북 구매 품의' }),
    F.area('purpose', '품의 사유', { required: true, group: '품의 내용' }),
    F.items(
      'items',
      '세부 내역',
      [col('name', '항목', 'text', { width: 30, required: true }), col('spec', '내용', 'text', { width: 22 }), col('qty', '수량', 'number', { width: 10, required: true }), col('price', '단가', 'money', { width: 18, required: true })],
      { required: true, group: '세부 내역', emptyRows: 3 }
    ),
    F.select('vat', '부가세', VAT_OPTIONS, { group: '세부 내역' }),
    F.items(
      'quotes',
      '비교 견적',
      [col('vendor', '업체', 'text', { width: 34, required: true }), col('amount', '견적 금액(부가세 포함)', 'money', { width: 30, required: true }), col('note', '조건', 'text', { width: 36 })],
      { group: '비교 견적', emptyRows: 0 }
    ),
    F.text('selectReason', '선정 사유', { group: '비교 견적', placeholder: '최저가, 재고 보유로 납기 2일' }),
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
    const quotes = ctx.items('quotes');
    const low = quotes.length ? Math.min(...quotes.map((q) => num(q.amount) || Infinity)) : 0;
    const chosen = (q: ItemRow) => !!trim(q.vendor) && trim(q.vendor) === ctx.s('vendor');
    let sec = 1;
    const h = (id: string, t: string) => section(id, `${++sec}. ${t}`);
    return [
      title('품 의 서'),
      approval(roles),
      form('meta', [
        formGroup('', [
          [['문서 번호', val(ctx, 'docNo')], ['기안일', val(ctx, 'date')]],
          [['기안 부서', val(ctx, 'dept')], ['기안자', val(ctx, 'drafter')]],
          [['구분', [{ text: labelOf(QUOTE_KIND, ctx.values.kind ?? 'purchase'), field: 'kind' }]], ['협조 부서', val(ctx, 'coop')]],
          [['제목', [{ ...ctx.v('subject'), bold: true }]]],
          [['품의 금액', t.total > 0 ? [{ text: amountInWords(t.total), bold: true }] : [{ text: '[세부 내역을 넣으면 자동 계산]', placeholder: true }]]],
          [bodyCell(ctx, '품의 사유', 'purpose', 26)],
        ]),
      ]),
      section('h-2', '1. 세부 내역'),
      itemsTable(ctx, 'items', 'items', { numbered: true, foot: totalsFoot(t, mode), extra: [{ label: '금액', width: 18, value: lineAmount('qty', 'price') }] }),
      ...(quotes.length
        ? [
            h('h-q', '비교 견적'),
            table(
              'quotes',
              ['업체', '견적 금액', '조건', '선정'],
              quotes.map((q) => [[{ text: trim(q.vendor), field: 'quotes' }], [{ text: formatWon(num(q.amount)), field: 'quotes', bold: num(q.amount) === low }], [{ text: trim(q.note), field: 'quotes' }], [{ text: chosen(q) ? '선정' : '', bold: true }]]),
              { widths: [30, 24, 34, 12], align: ['left', 'right', 'left', 'center'], join: ctx.has('selectReason') }
            ),
            ...opt(ctx, 'selectReason', () => [form('reason', [formGroup('', [[['선정 사유', val(ctx, 'selectReason')]]])])]),
          ]
        : []),
      ...(ctx.has('vendor') || ctx.has('execDate') || ctx.has('payMethod')
        ? [h('h-3', '집행 계획'), form('exec', [formGroup('', [[['거래처', val(ctx, 'vendor')], ['집행 예정일', val(ctx, 'execDate')]], [['지급 방법', val(ctx, 'payMethod')]]])])]
        : []),
      ...(budget > 0
        ? [
            h('h-4', '예산'),
            table(
              'budget',
              ['예산 과목', '예산액', '이미 쓴 금액', '이번 집행', '집행 후 잔액'],
              [[val(ctx, 'budgetItem'), won(budget), won(spent, 'spent', '0원'), won(t.total), [{ text: formatWon(budget - spent - t.total), bold: budget - spent - t.total < 0 }]]],
              { widths: [24, 19, 19, 19, 19], align: ['left', 'right', 'right', 'right', 'right'] }
            ),
          ]
        : []),
      ...opt(ctx, 'effect', () => [h('h-5', '기대 효과'), listOr(ctx, 'effect', 'effect')]),
      ...opt(ctx, 'attachments', () => [form('attach', [formGroup('', [[bodyCell(ctx, '붙임', 'attachments', undefined, '1.')]])])]),
      para(ctx, 'close', '위와 같이 품의하오니 재가하여 주시기 바랍니다.', 'center'),
      signature(ctx, 'date', [{ title: '기안자', lines: [['소속', 'dept'], ['성명', 'drafter']] }]),
    ];
  },
  validate(v) {
    const t = totals(rowsOf(v, 'items'), 'qty', 'price', String(v.vat ?? 'separate'));
    const budget = num(v.budget);
    const issues: Issue[] = [];
    if (budget > 0 && budget - num(v.spent) - t.total < 0) issues.push({ level: 'warning', field: 'budget', message: `예산 잔액이 ${formatWon(t.total - (budget - num(v.spent)))} 모자랍니다` });
    const quotes = rowsOf(v, 'quotes').filter((q) => num(q.amount) > 0);
    if (quotes.length >= 2) {
      const low = quotes.reduce((a, q) => (num(q.amount) < num(a.amount) ? q : a));
      if (trim(v.vendor) && trim(v.vendor) !== trim(low.vendor) && !trim(v.selectReason))
        issues.push({ level: 'warning', field: 'selectReason', message: `최저가 업체(${trim(low.vendor)})가 아닌 곳을 골랐어요. 선정 사유를 적어 주세요` });
      if (trim(v.vendor) && !quotes.some((q) => trim(q.vendor) === trim(v.vendor))) issues.push({ level: 'info', field: 'vendor', message: '거래처 이름이 비교 견적의 업체 이름과 달라 선정 표시가 붙지 않아요' });
    } else if (t.total >= 5_000_000 && (v.kind ?? 'purchase') === 'purchase') {
      issues.push({ level: 'info', field: 'quotes', message: '500만원 이상 구매는 비교 견적을 2곳 이상 붙이는 회사가 많아요' });
    }
    return issues;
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
    '수신처가 여럿이면 "수신자 참조"로 쓰고 아래에 수신자 목록을 붙여요',
    '날짜는 공문서 표기(2026. 12. 22.)로 바꾸고, 회신 기한과 담당자를 적을 수 있어요',
  ],
  risk: 'low',
  layout: 'form',
  company: { name: 'company', ceo: 'ceo', addr: 'addr', tel: 'tel', email: 'email' },
  fields: [
    F.text('company', '발신 기관(회사명)', { required: true, group: '발신' }),
    F.text('ceo', '대표자', { group: '발신' }),
    F.text('addr', '주소', { group: '발신' }),
    F.phone('tel', '전화', { group: '발신' }),
    F.phone('fax', '팩스', { group: '발신' }),
    F.email('email', '이메일', { group: '발신' }),
    F.text('to', '수신', { required: true, group: '수신', placeholder: '한빛디자인 대표이사', hint: '여러 곳이면 쉼표로 나눠 적어요' }),
    F.text('attn', '참조', { group: '수신', placeholder: '경영지원팀장' }),
    F.text('via', '경유', { group: '수신' }),
    F.text('subject', '제목', { required: true, group: '본문', placeholder: '2027년 단가 조정 안내' }),
    F.text('related', '관련', { group: '본문', placeholder: '당사 공문 제2026-087호(2026. 11. 3.)' }),
    F.area('body', '본문', { required: true, group: '본문', hint: '줄마다 한 항목. 번호는 자동으로 붙어요' }),
    F.area('attachments', '붙임', { group: '본문', placeholder: '2027년 단가표 1부\n변경 계약서(안) 1부', hint: '줄마다 하나씩' }),
    F.date('replyBy', '회신 기한', { group: '본문', hint: '넣으면 본문 끝에 회신 요청이 붙어요' }),
    F.text('docNo', '시행 번호', { group: '시행', placeholder: '경영지원-2026-112' }),
    F.date('date', '시행일', { required: true, group: '시행' }),
    F.text('drafter', '기안자', { group: '시행' }),
    F.text('reviewer', '검토자', { group: '시행' }),
    F.text('approver', '결재권자', { group: '시행' }),
    F.text('handler', '담당자', { group: '시행', placeholder: '경영지원팀 정하은' }),
    F.select('disclose', '공개 구분', [['공개', '공개'], ['부분공개', '부분공개'], ['비공개', '비공개']], { group: '시행' }),
  ],
  build(ctx) {
    const recipients = ctx.s('to').split(/[,，]/).map((x) => x.trim()).filter(Boolean);
    const many = recipients.length > 1;
    const replyLine = ctx.has('replyBy') && !/회신/.test(ctx.s('body')) ? [`${dotDate(ctx.s('replyBy'))}까지 회신하여 주시기 바랍니다.`] : [];
    const body = [...(ctx.has('related') ? [`관련: ${ctx.s('related')}`] : []), ...splitLines(ctx.s('body')), ...replyLine];
    const attach = splitLines(ctx.s('attachments'));
    const items: Inline[][] = body.length
      ? body.map((t, i) => [{ text: t, field: i === 0 && ctx.has('related') ? 'related' : replyLine.length && i === body.length - 1 ? 'replyBy' : 'body' }])
      : [[ctx.v('body')]];
    // 붙임이 없으면 본문 마지막 줄 뒤에 "끝."
    if (!attach.length && body.length) items[items.length - 1] = [...items[items.length - 1], { text: '  끝.' }];
    const attachRuns: Inline[] = attach.flatMap((a, i) => [
      { text: i === 0 ? '붙임  ' : '\n        ' },
      { text: `${attach.length > 1 ? `${i + 1}. ` : ''}${period(a)}`, field: 'attachments' },
      ...(i === attach.length - 1 ? [{ text: '  끝.' }] : []),
    ]);
    return [
      { ...title(ctx.s('company') || '[발신 기관]'), ...(ctx.has('company') ? {} : { placeholder: true }) } as Block,
      form('head', [
        formGroup('', [
          [['수신', [many ? { text: '수신자 참조', field: 'to' } : ctx.v('to'), ...(ctx.has('attn') ? [{ text: '  (참조: ' }, ctx.v('attn'), { text: ')' }] : [])]]],
          ...(ctx.has('via') ? [[['경유', val(ctx, 'via')] as Pair]] : []),
          [['제목', [{ ...ctx.v('subject'), bold: true }]]],
        ]),
      ]),
      { id: 'body', type: 'list', ordered: true, items },
      ...(attach.length ? [{ id: 'attach', type: 'paragraph', runs: attachRuns } as Block] : []),
      // 발신 명의: 날짜는 시행 칸에 적으므로 뺀다
      { ...issuerSignature(ctx, 'date', 'company', 'ceo'), date: undefined } as Block,
      form('foot', [
        ...(many ? [formGroup('', [[['수신자', [{ text: recipients.join(', '), field: 'to' }]]]])] : []),
        formGroup('', [
          [['기안자', val(ctx, 'drafter', '기안자')], ['검토자', val(ctx, 'reviewer', '검토자')]],
          [['결재권자', val(ctx, 'approver', '결재권자')], ['담당자', val(ctx, 'handler', '담당자')]],
          [['시행', [ctx.v('docNo', '시행 번호'), { text: ' (' }, ctx.has('date') ? { text: dotDate(ctx.s('date')), field: 'date' } : ctx.v('date', '시행일'), { text: ')' }]]],
          [['접수', [{ text: '' }]], ['공개 구분', val(ctx, 'disclose')]],
          [['주소', val(ctx, 'addr')]],
          [['전화', val(ctx, 'tel')], ['팩스', val(ctx, 'fax')]],
          [['이메일', val(ctx, 'email')]],
        ]),
      ]),
    ];
  },
  validate(v) {
    const issues = dateOrder(v, 'date', 'replyBy', '회신 기한이 시행일보다 빠릅니다', 'error');
    splitLines(trim(v.attachments)).forEach((a, i) => {
      if (!/\d+\s*(부|매|권|개|건|장)/.test(a)) issues.push({ level: 'info', field: 'attachments', message: `붙임 ${i + 1}: "문서명 1부"처럼 부수를 적어요` });
    });
    if (trim(v.subject).length > 40) issues.push({ level: 'info', field: 'subject', message: '제목은 내용을 짧게 요약해 한 줄로 쓰는 것이 좋아요' });
    const d = daysBetween(trim(v.date), trim(v.replyBy));
    if (Number.isFinite(d) && d >= 0 && d < 5) issues.push({ level: 'info', field: 'replyBy', message: '받는 쪽이 내부 결재를 거쳐야 하므로 회신 기한은 보통 1주 이상 줍니다' });
    return issues;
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
    dept: '제품개발팀', position: '선임', empType: '정규직', joinDate: '2023-03-02', status: 'working', workplace: '본사(서울 마포구)', duty: '웹 서비스 프론트엔드 개발',
    lang: 'ko', salaryShow: 'yes', salary: '52000000', verifyName: '경영지원팀 정하은', verifyTel: '0212345679',
    ...CO,
  },
  'career-certificate': {
    docNo: '제2026-119호', issueDate: '2026-12-22', purpose: '회사 제출용',
    name: '정하은', birth: '1994-07-02', homeAddr: '서울특별시 서대문구 연희로 30',
    empType: '정규직', joinDate: '2021-01-04', leaveDate: '2026-11-30', lang: 'ko', nameEn: 'JUNG HAEUN', companyEn: 'Saebyeok Solutions Co., Ltd.',
    verifyName: '경영지원팀 김민지', verifyTel: '0212345679',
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
      { name: '식대', amount: '200000', calc: '' },
      { name: '직책수당', amount: '100000', calc: '' },
    ],
    nontax: '200000', insMode: 'auto', incomeTax: '84850',
    workDays: '22', workHours: '184', overtime: '8', baseHours: '209', smallBiz: 'no', payAccount: '국민은행 123456-01-234567',
  },
  resignation: {
    name: '정하은', dept: '경영지원팀', position: '대리', joinDate: '2021-01-04', retireDate: '2027-01-31', reason: '이직',
    kind: 'voluntary', leaveDays: '6', leavePlan: 'pay', certReq: 'yes', returns: '노트북 1대\n출입카드 1장',
    reasonDetail: '새로운 분야에서 경력을 쌓고자 합니다.', handover: '결산 자료와 세무 일정 인수인계서 작성\n후임자와 2주간 함께 근무하며 인계',
    secret: 'yes', submitDate: '2026-12-22', company: '새벽솔루션', ceo: '박서준',
  },
  'apology-statement': {
    name: '김민수', dept: '영업팀', position: '주임', kind: 'security', rule: '정보보안 규정 제8조(외부 발송)', incidentDate: '2026-12-18', place: '본사 영업팀', pledge: 'reflect', approvalBox: 'yes',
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
    kind: 'system', lossAmount: '640000', affected: '주문 128건, 고객 128명',
    actions: [
      { action: '예비 출력기를 매주 월요일 시험 가동', owner: '최유진', due: '2026-12-21' },
      { action: '장비 업체와 4시간 내 방문 계약 체결', owner: '김민수', due: '2026-12-31' },
    ],
    date: '2026-12-16', to: '대표이사', witness: '물류팀장 오승민', approvalBox: 'yes',
  },
  'fact-confirmation': {
    subject: '2026년 근무 사실 확인', submitTo: '서울지방고용노동청', target: '이도윤(새벽솔루션 제품개발팀)', caseNo: '2026진정1234', basis: 'direct', seal: 'sign',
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
    contractName: '쇼핑몰 구축 용역계약', contractDate: '2026-09-01', clause: '계약서 제7조(대금 지급)',
    origDue: '2026-11-30', rate: '6', attachments: '계약서 사본 1부\n검수 확인서 사본 1부',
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
    vat: 'separate', prevBalance: '450000', received: '450000', receiver: '정하은', payTerms: '월말 마감, 다음 달 10일 현금',
  },
  'settlement-agreement': {
    kind: 'damage', matter: '2026년 12월 3일 주차장 차량 접촉 사고',
    background: '2026년 12월 3일 오후 2시경 서울 마포구 월드컵로 12 지하주차장에서 갑의 차량이 후진하다 주차 중이던 을의 차량 앞범퍼를 파손하였다.',
    aName: '김지훈', aId: '1988-02-14', aAddr: '서울특별시 마포구 망원로 15', aTel: '01011112222',
    bName: '이서연', bId: '1991-09-30', bAddr: '서울특별시 서대문구 연희로 30', bTel: '01033334444',
    terms: '갑은 이 사고의 책임이 갑에게 있음을 인정한다.\n을의 차량 수리는 을이 정한 정비소에서 하고, 그 비용은 아래 합의금으로 갈음한다.',
    breakdown: [
      { name: '차량 수리비', amount: '720000' },
      { name: '렌트 비용(3일)', amount: '130000' },
    ],
    amount: '850000', payer: 'a', payPlan: 'once', payDate: '2026-12-31', payMethod: '을 명의 계좌로 일시 이체', noSuit: 'yes', reserve: 'no', noPunish: 'no', court: '서울서부지방법원', date: '2026-12-22',
  },
  'pledge-letter': {
    kind: 'money', recipient: '박서준', promises: '2026년 6월 1일 빌린 돈 5,000,000원을 아래 기한까지 모두 갚겠습니다.\n매월 25일 1,000,000원씩 5회에 나누어 갚겠습니다.',
    amount: '5000000', payPlan: 'split', splitCount: '5', firstPayDate: '2027-01-25', lateRate: '12', account: '신한은행 110-123-456789 (예금주 박서준)', penalty: '약속을 지키지 않으면 받는 사람이 이 각서를 근거로 지급명령 등 법적 절차를 밟아도 이의를 제기하지 않겠습니다.',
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
    coop: '재무팀', kind: 'purchase',
    quotes: [
      { vendor: '동방사무기기', amount: '8492000', note: '재고 보유, 납기 2일' },
      { vendor: '한결전자', amount: '8360000', note: '납기 3주' },
    ],
    selectReason: '1월 입사일 전에 받을 수 있는 곳은 동방사무기기뿐',
    vat: 'separate', vendor: '동방사무기기', execDate: '2026-12-28', payMethod: '법인카드',
    budgetItem: '비품 구입비', budget: '12000000', spent: '2400000',
    effect: '입사 첫날부터 개발 환경을 갖춰 업무 적응 기간을 줄입니다', attachments: '견적서 2부',
  },
  'official-letter': {
    company: '새벽솔루션', ceo: '박서준', addr: '서울특별시 마포구 월드컵로 12, 5층', tel: '0212345678', fax: '0212345679', email: 'office@saebyeok.co.kr',
    to: '한빛디자인 대표이사', attn: '경영지원팀장', subject: '2027년 유지보수 단가 조정 안내',
    related: '귀사와 당사 간 홈페이지 유지보수 계약(2026. 1. 2.)',
    body: '귀사의 무궁한 발전을 기원합니다.\n인건비와 서버 비용 상승에 따라 2027년 1월부터 월 유지보수 단가를 300,000원에서 330,000원으로 조정하고자 합니다.\n조정 내용에 대한 귀사의 의견을 요청합니다.', replyBy: '2027-01-09',
    attachments: '2027년 단가표 1부\n변경 계약서(안) 1부',
    docNo: '경영지원-2026-112', date: '2026-12-22', drafter: '정하은', reviewer: '이도윤', approver: '박서준', handler: '경영지원팀 정하은', disclose: '공개',
  },
};
