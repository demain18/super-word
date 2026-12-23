import type { Block, BuildCtx, Inline, Issue, TemplateDef, Values } from '../types';
import { amountInWords, daysBetween, formatNumber, formatWon, parseNumber } from '../format';
import {
  F,
  approval,
  articles,
  bodyCell,
  chapter,
  col,
  form,
  formGroup,
  heading,
  itemsTable,
  kv,
  lines,
  note,
  numbered,
  para,
  section,
  signature,
  table,
  textOf,
  title,
} from './kit';

/** 2026년 최저임금(시급). 고시가 바뀌면 이 값만 고친다 */
export const MIN_WAGE_2026 = 10320;

/* ── 공통 도우미 ───────────────────────────────── */

const num = (v: Values, id: string) => {
  const n = parseNumber(String(v[id] ?? ''));
  return Number.isFinite(n) ? n : 0;
};

/** 주 소정근로시간 → 월 소정근로시간(주휴 포함, 4.345주) */
const monthlyHours = (weekly: number) => Math.round((weekly + weekly / 5) * (365 / 7 / 12));

/** 주 소정근로시간: 단시간이면 요일별 표의 합, 아니면 입력값(기본 40) */
const weeklyOf = (v: Values): number => {
  if (v.termType === 'part') {
    const rows = Array.isArray(v.partSchedule) ? v.partSchedule : [];
    return Math.round(rows.reduce((a, r) => a + (parseNumber(String(r.hours ?? '')) || 0), 0) * 10) / 10;
  }
  return num(v, 'weeklyHours') || 40;
};

/** 입력값이 있으면 그 값(필드 표시), 없으면 자리 표시 */
const val = (ctx: BuildCtx, id: string, label?: string): Inline[] => [ctx.v(id, label)];
const won = (n: number, field?: string, ph?: string): Inline[] =>
  n > 0 ? [{ text: formatWon(n), field }] : [{ text: `[${ph ?? '금액'}]`, field, placeholder: true }];

/* ══════════════════════════════════════════════
 * 1. 근로계약서
 * ══════════════════════════════════════════════ */

export const employmentContract: TemplateDef = {
  id: 'employment-contract',
  name: '근로계약서',
  category: 'hr',
  summary: '근로기준법 제17조 서면 명시사항, 임금 구성표, 수습과 퇴직급여 조항까지 갖춘 정규직, 계약직 겸용 계약서',
  about: [
    '임금, 소정근로시간, 휴일, 연차 등 서면 명시사항 전부 포함',
    '기본급과 수당을 표로 나누고 월 임금 총액과 통상시급을 자동 계산',
    '2026년 최저임금(시급 10,320원) 미달이면 바로 알려 줍니다',
    '수습 90% 감액은 1년 이상 계약일 때만 허용돼 조건을 따져 봐요',
    '기간제는 2년 초과 여부, 고정 연장수당은 법정 가산액 부족 여부까지 확인',
    '단시간(파트타임)은 요일별 근로시간 표, 주휴수당과 연차 비례 조항을 자동으로 넣어요',
    '재택근무, 직무발명, 경업금지 조항을 골라 넣을 수 있어요',
  ],
  risk: 'high',
  fields: [
    F.text('employer', '사업체명', { required: true, group: '사업주' }),
    F.text('employerCeo', '대표자', { group: '사업주' }),
    F.bizno('employerBizNo', '사업자등록번호', { group: '사업주', placeholder: '123-45-67890' }),
    F.text('employerAddr', '사업장 소재지', { group: '사업주' }),

    F.text('employee', '근로자 성명', { required: true, group: '근로자' }),
    F.date('employeeBirth', '생년월일', { group: '근로자' }),
    F.text('employeeAddr', '근로자 주소', { group: '근로자' }),

    F.date('start', '근로 시작일', { required: true, group: '계약 기간' }),
    F.select('termType', '계약 형태', [['indefinite', '기간의 정함 없음(정규직)'], ['fixed', '기간제(계약직)'], ['part', '단시간(파트타임)']], { group: '계약 기간' }),
    F.date('end', '근로 종료일', { group: '계약 기간', showIf: (v) => v.termType === 'fixed' || v.termType === 'part', hint: '단시간은 기간이 없으면 비워 두세요' }),
    F.select('probation', '수습 기간', [['3', '3개월'], ['1', '1개월'], ['2', '2개월'], ['0', '없음']], { group: '계약 기간' }),
    F.select('probationPay', '수습 중 임금', [['100', '100% 지급'], ['90', '90% 지급']], {
      group: '계약 기간',
      hint: '90%는 1년 이상 계약이고 단순노무직이 아닐 때만 가능',
      showIf: (v) => v.probation !== '0',
    }),

    F.text('place', '근무 장소', { required: true, group: '업무', placeholder: '서울특별시 마포구 본사' }),
    F.text('position', '소속, 직위', { group: '업무', placeholder: '개발팀 선임' }),
    F.text('duty', '업무 내용', { required: true, group: '업무', placeholder: '웹 서비스 프론트엔드 개발' }),

    F.text('workStart', '시업 시각', { group: '근로시간', default: '09:00' }),
    F.text('workEnd', '종업 시각', { group: '근로시간', default: '18:00' }),
    F.text('breakTime', '휴게 시간', { group: '근로시간', default: '12:00 ~ 13:00 (1시간)' }),
    F.num('weeklyHours', '주 소정근로시간', { group: '근로시간', default: '40', showIf: (v) => v.termType !== 'part' }),
    F.items(
      'partSchedule',
      '요일별 근로시간',
      [
        col('day', '근로일', 'text', { width: 20, required: true }),
        col('start', '시작', 'text', { width: 18, align: 'center' }),
        col('end', '종료', 'text', { width: 18, align: 'center' }),
        col('rest', '휴게', 'text', { width: 24, align: 'center' }),
        col('hours', '근로시간', 'number', { width: 20, align: 'center', required: true }),
      ],
      { group: '근로시간', emptyRows: 3, showIf: (v) => v.termType === 'part', hint: '단시간 근로자는 근로일과 근로일별 근로시간을 반드시 적어야 해요' }
    ),
    F.text('workdays', '근무일', { group: '근로시간', default: '주 5일, 월요일부터 금요일까지' }),
    F.text('holiday', '주휴일', { group: '근로시간', default: '매주 일요일' }),

    F.money('salary', '월 기본급', { required: true, group: '임금', showIf: (v) => v.termType !== 'part' }),
    F.money('hourly', '시급', { group: '임금', showIf: (v) => v.termType === 'part', hint: '2026년 최저임금 10,320원' }),
    F.money('fixedOT', '고정 연장근로수당', { group: '임금', hint: '없으면 비워 두세요', showIf: (v) => v.termType !== 'part' }),
    F.num('fixedOTHours', '고정 연장근로 시간(월)', { group: '임금', showIf: (v) => v.termType !== 'part' && !!String(v.fixedOT ?? '').trim() }),
    F.money('meal', '식대', { group: '임금', placeholder: '200,000' }),
    F.text('otherName', '기타 수당 이름', { group: '임금', placeholder: '직책수당' }),
    F.money('other', '기타 수당 금액', { group: '임금' }),
    F.text('payday', '임금 지급일', { group: '임금', default: '매월 25일' }),

    F.select('clauseRemote', '재택근무 조항', [['none', '넣지 않음'], ['yes', '넣기']], { group: '선택 조항' }),
    F.text('remoteDays', '재택근무 한도', { group: '선택 조항', default: '주 2일', showIf: (v) => v.clauseRemote === 'yes' }),
    F.select('clauseInvention', '직무발명 조항', [['none', '넣지 않음'], ['yes', '넣기']], { group: '선택 조항', hint: '개발, 연구 직무에 권해요' }),
    F.select('clauseNonCompete', '퇴직 후 경업금지', [['none', '넣지 않음'], ['6', '퇴직 후 6개월'], ['12', '퇴직 후 1년']], { group: '선택 조항', hint: '대가 없이 길게 묶으면 무효가 될 수 있어요' }),
    F.area('extra', '특약 사항', { group: '기타', placeholder: '교육 이수 후 자격 수당을 별도로 지급한다.' }),
    F.date('signDate', '계약일', { required: true, group: '서명' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const part = v.termType === 'part';
    const fixed = v.termType === 'fixed' || (part && ctx.has('end'));
    const prob = String(v.probation ?? '3');
    const weekly = weeklyOf(v);
    const short = part && weekly > 0 && weekly < 15;
    const ot = part ? 0 : num(v, 'fixedOT');
    const otH = num(v, 'fixedOTHours');
    const meal = num(v, 'meal');
    const other = num(v, 'other');
    const partHourly = num(v, 'hourly');
    const weekToMonth = 365 / 7 / 12;
    // 단시간: 시급 × 주 시간 × 4.345주, 주 15시간 이상이면 주휴수당(주 시간/40 × 8시간)을 더한다
    const weeklyRest = part && !short ? (weekly / 40) * 8 : 0;
    const partBase = part ? Math.round(partHourly * (weekly + weeklyRest) * weekToMonth) : 0;
    const base = part ? partBase : num(v, 'salary');
    const total = base + ot + meal + other;
    const mh = part ? Math.round((weekly + weeklyRest) * weekToMonth) : monthlyHours(weekly);
    const hourly = part ? partHourly : base > 0 ? Math.floor((base + meal + other) / mh) : 0;

    const art = articles(ctx, 'c');

    const wageRows: Array<Array<string | Inline[]>> = part
      ? [
          ['시급', won(partHourly, 'hourly', '시급'), '소정근로시간 1시간당'],
          ['월 예상 기본급', partBase > 0 ? [{ text: formatWon(partBase) }] : [{ text: '[자동 계산]', placeholder: true }], short ? `주 ${formatNumber(weekly)}시간 × 4.345주(주휴 없음)` : `주 ${formatNumber(weekly)}시간 + 주휴 ${formatNumber(Math.round(weeklyRest * 10) / 10)}시간, 4.345주 기준`],
        ]
      : [['기본급', won(base, 'salary', '월 기본급'), '소정근로시간에 대한 기본 임금']];
    if (ot > 0) wageRows.push(['고정 연장근로수당', won(ot, 'fixedOT'), otH > 0 ? `월 ${formatNumber(otH)}시간분 연장근로 포함` : '포함 시간을 적어 주세요']);
    if (meal > 0) wageRows.push(['식대', won(meal, 'meal'), '월 20만원까지 비과세']);
    if (other > 0) wageRows.push([ctx.s('otherName') || '기타 수당', won(other, 'other'), '매월 고정 지급']);

    const probationItems =
      prob === '0'
        ? []
        : [
            `입사일부터 ${prob}개월은 수습기간으로 한다.`,
            v.probationPay === '90'
              ? '수습기간 중 임금은 제5조에서 정한 임금의 90%를 지급한다. 다만, 최저임금법에 따라 감액할 수 없는 경우에는 100%를 지급한다.'
              : '수습기간 중에도 제5조에서 정한 임금을 전액 지급한다.',
            '사업주는 수습기간 중 근무성적과 업무 적격성을 평가하여 정당한 이유가 있는 경우 본채용을 거부할 수 있으며, 이때에도 근로기준법이 정한 절차를 따른다.',
          ];

    return [
      title('근로계약서'),
      para(ctx, 'intro', '{{employer|사업주}}(이하 "사업주"라 한다)와 {{employee|근로자}}(이하 "근로자"라 한다)는 다음과 같이 근로계약을 체결하고, 성실히 이행할 것을 약정한다.'),
      form('parties', [
        formGroup('사업주', [
          [['사업체명', val(ctx, 'employer', '사업체명')], ['대표자', val(ctx, 'employerCeo', '대표자')]],
          [['소재지', val(ctx, 'employerAddr', '소재지')]],
          ...(ctx.has('employerBizNo') ? [[['사업자등록번호', val(ctx, 'employerBizNo')] as [string, Inline[]]]] : []),
        ]),
        formGroup('근로자', [
          [['성명', val(ctx, 'employee', '성명')], ['생년월일', val(ctx, 'employeeBirth', '생년월일')]],
          [['주소', val(ctx, 'employeeAddr', '주소')]],
        ]),
      ]),

      ...art('term', '근로계약기간', [
        fixed ? '근로계약기간은 {{start}}부터 {{end|종료일}}까지로 한다.' : '근로계약기간은 {{start}}부터 기간의 정함이 없는 것으로 한다.',
        ...probationItems,
      ]),
      ...art('place', '근무 장소 및 업무', [
        '근무 장소: {{place}}',
        '소속 및 직위: {{position|소속, 직위}}',
        '업무 내용: {{duty}}',
        '사업주는 업무상 필요한 경우 근로자와 협의하여 근무 장소와 업무를 변경할 수 있다.',
      ]),
      ...(part
        ? [
            ...art('hours', '근로일 및 근로시간', ['근로일과 근로일별 근로시간은 다음 표와 같다.']),
            itemsTable(ctx, 'c-part-table', 'partSchedule', {}),
            { id: 'c-hours-more', type: 'list', circled: true, start: 2, items: [
              `1주 소정근로시간은 ${weekly > 0 ? `${formatNumber(weekly)}시간` : '[근로시간 합계]'}으로 한다.`,
              '휴게시간은 근로시간이 4시간이면 30분 이상, 8시간이면 1시간 이상을 근로시간 도중에 준다.',
              '사업주는 근로자의 동의를 얻어 소정근로시간을 초과하여 근로하게 할 수 있으며, 이 경우 1주 12시간을 넘지 않고 초과근로에 대하여 통상임금의 50% 이상을 가산하여 지급한다(기간제 및 단시간근로자 보호 등에 관한 법률 제6조).',
            ].map((t) => ctx.t(t)) } as Block,
            ...art('days', '휴일', short
              ? ['1주 소정근로시간이 15시간 미만이므로 주휴일은 적용하지 않는다(근로기준법 제18조 제3항).', '근로자의 날과 관공서 공휴일이 근로일에 해당하는 경우 유급휴일로 한다.']
              : ['주휴일은 {{holiday}}로 하며, 1주간 소정근로일을 개근한 경우 유급으로 한다.', '근로자의 날(5월 1일)과 관공서의 공휴일에 관한 규정에 따른 공휴일 및 대체공휴일이 근로일에 해당하면 유급휴일로 한다.']),
          ]
        : [
            ...art('hours', '근로시간 및 휴게', [
              '소정근로시간은 {{workStart}}부터 {{workEnd}}까지로 하고, 휴게시간은 {{breakTime}}로 한다.',
              `1주 소정근로시간은 ${formatNumber(weekly)}시간으로 한다.`,
              '휴게시간은 근로시간 도중에 주며, 근로자는 휴게시간을 자유롭게 이용할 수 있다.',
              '업무상 필요한 경우 사업주와 근로자가 합의하여 1주 12시간 한도에서 연장근로를 할 수 있다.',
            ]),
            ...art('days', '근무일 및 휴일', [
              '근무일은 {{workdays}}로 한다.',
              '주휴일은 {{holiday}}로 하며, 1주간 소정근로일을 개근한 경우 유급으로 한다.',
              '근로자의 날(5월 1일)과 관공서의 공휴일에 관한 규정에 따른 공휴일 및 대체공휴일은 유급휴일로 한다.',
            ]),
          ]),
      ...art('wage', '임금', ['근로자의 월 임금은 다음과 같이 구성한다.']),
      table('wage-table', ['항목', '월 금액', '비고'], wageRows, {
        widths: [26, 26, 48],
        align: ['center', 'right', 'left'],
        foot: [{ label: '월 임금 총액', at: 1, value: total > 0 ? [{ text: formatWon(total), bold: true }] : [{ text: '[자동 계산]', placeholder: true }] }],
      }),
      ...(hourly > 0
        ? [note(ctx, 'wage-note', `※ ${part ? '시급' : '통상시급 환산액'} ${formatWon(hourly)}(월 ${mh}시간 기준), 2026년 최저시급 ${formatWon(MIN_WAGE_2026)}`)]
        : []),
      ...(() => {
        // 표 뒤에 ②항부터 이어 쓴다
        const items = [
          '임금 산정기간은 매월 1일부터 말일까지로 하고, 지급일은 {{payday}}로 한다. 지급일이 휴일이면 그 전날 지급한다.',
          '임금은 근로자 명의의 예금계좌에 입금하여 지급하며, 상여금과 성과급은 회사 규정에 따른다.',
          '사업주는 근로소득세, 사회보험료 근로자 부담분 등 법령에 따른 금액을 공제한 후 지급한다.',
        ];
        return [{ id: 'c-wage-more', type: 'list', circled: true, start: 2, items: items.map((t) => ctx.t(t)) } as Block];
      })(),
      ...art('overtime', '연장, 야간 및 휴일근로', [
        '연장근로, 야간근로(오후 10시부터 다음 날 오전 6시까지) 및 휴일근로에 대하여는 통상임금의 50% 이상을 가산하여 지급한다.',
        '휴일근로 중 8시간을 초과하는 부분은 통상임금의 100% 이상을 가산하여 지급한다.',
        ...(ot > 0 ? ['제5조의 고정 연장근로수당에 포함된 시간을 초과한 연장근로는 별도로 정산하여 지급한다.'] : []),
      ]),
      ...(part
        ? art('leave', '연차유급휴가', short
            ? '1주 소정근로시간이 15시간 미만이므로 연차유급휴가는 적용하지 않는다(근로기준법 제18조 제3항).'
            : [
                '연차유급휴가는 통상 근로자의 연차일수에 "단시간 근로자의 소정근로시간 ÷ 통상 근로자의 소정근로시간"을 곱하고 8시간을 곱한 시간 단위로 준다(근로기준법 시행령 별표 2).',
                '그 밖의 사항은 근로기준법 제60조에 따른다.',
              ])
        : []),
      ...(part ? [] : art('leave', '연차유급휴가', [
        '사업주는 1년간 80% 이상 출근한 근로자에게 15일의 유급휴가를 주고, 3년 이상 계속 근로한 경우 최초 1년을 초과하는 계속근로 연수 매 2년에 1일을 가산한다(총 25일 한도).',
        '계속근로기간이 1년 미만이거나 1년간 80% 미만 출근한 근로자에게는 1개월 개근 시 1일의 유급휴가를 준다.',
        '그 밖의 사항은 근로기준법 제60조 및 제61조에 따른다.',
      ])),
      ...art('insurance', '사회보험', '사업주는 근로자를 고용보험, 산업재해보상보험, 국민연금, 국민건강보험에 가입시킨다.'),
      ...(short
        ? art('retire', '퇴직급여', '4주 평균 1주 소정근로시간이 15시간 미만인 기간은 근로자퇴직급여 보장법에 따른 퇴직급여 산정에서 제외한다.')
        : art('retire', '퇴직급여', '계속근로기간이 1년 이상이고 4주 평균 1주 소정근로시간이 15시간 이상인 근로자가 퇴직하는 경우, 사업주는 근로자퇴직급여 보장법에 따라 퇴직급여를 지급한다.')),
      ...art('secret', '비밀유지 및 겸업', [
        '근로자는 재직 중은 물론 퇴직 후에도 업무상 알게 된 사업주의 영업비밀과 고객 정보를 누설하거나 부당하게 사용하지 않는다.',
        '근로자는 사업주의 사전 동의 없이 사업주와 경쟁 관계에 있는 업무에 종사하지 않는다.',
      ]),
      ...art('end', '계약의 해지', [
        '근로자가 퇴직하려는 경우 퇴직 예정일 30일 전까지 사업주에게 알린다.',
        '사업주가 근로자를 해고하려는 경우 근로기준법 제23조부터 제27조까지의 규정에 따르며, 해고 사유와 시기를 서면으로 알린다.',
      ]),
      ...art('copy', '근로계약서 교부', '사업주는 이 계약을 체결함과 동시에 계약서 사본을 근로자에게 교부하며(근로기준법 제17조), 근로자는 교부받았음을 아래 서명으로 확인한다.'),
      ...(v.clauseRemote === 'yes'
        ? art('remote', '재택근무', [
            '근로자는 사업주와 사전에 협의하여 {{remoteDays|주 2일}} 이내에서 재택근무를 할 수 있다.',
            '재택근무 중에도 소정근로시간과 휴게시간은 이 계약에 따르며, 근로자는 업무 시간 중 연락이 가능하도록 한다.',
            '재택근무에 필요한 업무 장비는 사업주가 제공하며, 근로자는 회사 정보보호 규정을 지킨다.',
          ])
        : []),
      ...(v.clauseInvention === 'yes'
        ? art('invention', '직무발명', [
            '근로자가 직무와 관련하여 완성한 발명, 고안, 저작물에 관한 권리는 발명진흥법과 저작권법에 따라 사업주가 승계하거나 사업주에게 귀속한다.',
            '사업주가 직무발명에 관한 권리를 승계한 경우 근로자에게 정당한 보상을 하며, 보상 기준은 회사 직무발명 보상 규정에 따른다.',
          ])
        : []),
      ...(v.clauseNonCompete === '6' || v.clauseNonCompete === '12'
        ? art('noncompete', '퇴직 후 경업금지', [
            `근로자는 퇴직일부터 ${v.clauseNonCompete === '6' ? '6개월' : '1년'} 동안 사업주와 직접 경쟁 관계에 있는 사업체에 취업하거나 같은 사업을 직접 영위하지 않는다.`,
            '사업주는 전항의 의무에 대하여 별도로 합의한 대가를 지급하며, 이 의무는 사업주의 정당한 영업상 이익을 보호하는 데 필요한 범위에서만 효력이 있다.',
          ])
        : []),
      ...(ctx.has('extra') ? [...art('extra', '특약 사항', []), lines(ctx, 'c-extra-list', 'extra', true)] : []),
      ...art('etc', '기타', '이 계약에 정하지 않은 사항은 근로기준법 등 관계 법령과 사업주의 취업규칙에 따른다.'),

      para(ctx, 'copies', '이 계약의 성립을 증명하기 위하여 계약서 2부를 작성하여 사업주와 근로자가 서명 또는 날인한 후 각 1부씩 보관한다.'),
      signature(ctx, 'signDate', [
        { title: '사업주', self: true, lines: [['사업체명', 'employer'], ['대표자', 'employerCeo'], ['소재지', 'employerAddr']] },
        { title: '근로자', lines: [['성명', 'employee'], ['생년월일', 'employeeBirth'], ['주소', 'employeeAddr']] },
      ]),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    const weekly = weeklyOf(v);
    if (v.clauseNonCompete === '6' || v.clauseNonCompete === '12') {
      out.push({ level: 'warning', field: 'clauseNonCompete', message: '경업금지는 대가와 범위가 없으면 무효가 될 수 있어요. 지급할 대가를 특약에 적어 두세요' });
    }
    if (v.termType === 'part') {
      const h = num(v, 'hourly');
      if (!h) out.push({ level: 'error', field: 'hourly', message: '단시간 근로자의 시급을 적어 주세요' });
      else if (h < MIN_WAGE_2026) out.push({ level: 'error', field: 'hourly', message: `시급이 2026년 최저임금 ${formatWon(MIN_WAGE_2026)}보다 낮습니다` });
      if (!weekly) out.push({ level: 'error', field: 'partSchedule', message: '근로일과 근로일별 근로시간을 적어 주세요' });
      else if (weekly >= 40) out.push({ level: 'warning', field: 'partSchedule', message: '주 40시간 이상이면 단시간 근로자가 아니에요. 계약 형태를 바꿔 주세요' });
      else if (weekly < 15) out.push({ level: 'info', field: 'partSchedule', message: '주 15시간 미만이라 주휴일, 연차, 퇴직금이 적용되지 않아요' });
      return out;
    }
    const base = num(v, 'salary');
    if (weekly > 40) out.push({ level: 'warning', field: 'weeklyHours', message: '주 소정근로시간은 40시간을 넘을 수 없어요(연장근로는 따로 합의)' });
    if (base > 0) {
      const hourly = (base + num(v, 'meal') + num(v, 'other')) / monthlyHours(weekly);
      if (hourly < MIN_WAGE_2026) {
        out.push({
          level: 'error',
          field: 'salary',
          message: `시급 환산 약 ${formatWon(Math.floor(hourly))}으로 2026년 최저임금 ${formatWon(MIN_WAGE_2026)}보다 낮습니다`,
        });
      }
      const ot = num(v, 'fixedOT');
      const otH = num(v, 'fixedOTHours');
      if (ot > 0 && !otH) out.push({ level: 'warning', field: 'fixedOTHours', message: '고정 연장근로수당에 포함된 월 시간을 적어야 분쟁을 막을 수 있어요' });
      if (ot > 0 && otH > 0) {
        const need = Math.ceil((base / monthlyHours(weekly)) * 1.5 * otH);
        if (ot < need) out.push({ level: 'warning', field: 'fixedOT', message: `월 ${otH}시간이면 법정 가산 기준 약 ${formatWon(need)} 이상이어야 합니다` });
      }
    }
    if (v.termType === 'fixed') {
      const d = daysBetween(String(v.start ?? ''), String(v.end ?? ''));
      if (!String(v.end ?? '').trim()) out.push({ level: 'error', field: 'end', message: '기간제 계약은 종료일이 필요합니다' });
      else if (Number.isFinite(d) && d < 0) out.push({ level: 'error', field: 'end', message: '종료일이 시작일보다 앞섭니다' });
      else if (Number.isFinite(d) && d > 730) out.push({ level: 'warning', field: 'end', message: '기간제 근로자는 원칙적으로 2년을 넘겨 쓸 수 없습니다' });
      if (v.probationPay === '90' && v.probation !== '0' && Number.isFinite(d) && d < 364) {
        out.push({ level: 'error', field: 'probationPay', message: '1년 미만 계약은 수습 중에도 임금을 감액할 수 없습니다' });
      }
    }
    return out;
  },
};

/* ══════════════════════════════════════════════
 * 2. 비밀유지계약서(NDA)
 * ══════════════════════════════════════════════ */

export const nda: TemplateDef = {
  id: 'nda',
  name: '비밀유지계약서(NDA)',
  category: 'hr',
  summary: '상호, 일방 선택형. 비밀정보 정의와 예외, 반환과 파기, 존속기간, 위약벌까지 13개 조항',
  about: [
    '상호 비밀유지와 일방 비밀유지 중 고를 수 있음',
    '비밀정보의 정의, 예외 5가지, 법령상 공개 절차를 조항으로 정리',
    '계약기간과 종료 후 존속기간을 따로 정합니다',
    '위약벌 금액을 넣으면 한글 금액까지 자동 표기',
    '계약 체결 전 법률 검토를 권해요',
  ],
  risk: 'high',
  fields: [
    F.select('ndaType', '계약 방식', [['mutual', '상호 비밀유지'], ['oneway', '일방 비밀유지(갑이 정보 제공)']], { group: '계약' }),
    F.text('purpose', '정보 제공 목적', { required: true, group: '계약', placeholder: '공동 서비스 개발 검토' }),
    F.area('scope', '비밀정보 범위', { group: '계약', placeholder: '서비스 기획서와 화면 설계\n고객 및 매출 자료\n소스코드와 API 문서', hint: '줄마다 하나씩. 비우면 일반 범위로 적어요' }),
    F.select('term', '계약기간', [['2', '2년'], ['1', '1년'], ['3', '3년']], { group: '계약' }),
    F.select('survival', '종료 후 비밀유지', [['3', '3년'], ['1', '1년'], ['2', '2년'], ['5', '5년']], { group: '계약' }),
    F.money('penalty', '위약벌', { group: '계약', hint: '없으면 비워 두세요' }),
    F.text('court', '관할 법원', { group: '계약', default: '서울중앙지방법원' }),

    F.text('partyA', '갑 상호', { required: true, group: '갑' }),
    F.text('partyACeo', '갑 대표자', { group: '갑' }),
    F.text('partyAAddr', '갑 주소', { group: '갑' }),

    F.text('partyB', '을 상호', { required: true, group: '을' }),
    F.text('partyBCeo', '을 대표자', { group: '을' }),
    F.text('partyBAddr', '을 주소', { group: '을' }),

    F.date('signDate', '계약일', { required: true, group: '서명' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const mutual = v.ndaType !== 'oneway';
    const discloser = mutual ? '공개 당사자' : '갑';
    const recipient = mutual ? '수령 당사자' : '을';
    const penalty = num(v, 'penalty');
    const art = articles(ctx, 'n');
    const scopeLines = ctx
      .s('scope')
      .split('\n')
      .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
      .filter(Boolean);
    const scope = scopeLines.length
      ? scopeLines
      : ['기술 정보: 설계, 소스코드, 알고리즘, 노하우, 시험 결과 등', '영업 정보: 고객, 가격, 거래 조건, 사업 계획, 재무 자료 등', '그 밖에 비밀로 표시되었거나 성질상 비밀로 다루어야 하는 정보'];

    return [
      title('비밀유지계약서'),
      para(
        ctx,
        'intro',
        mutual
          ? '{{partyA|갑}}(이하 "갑"이라 한다)과 {{partyB|을}}(이하 "을"이라 한다)은 {{purpose}}(이하 "본 목적"이라 한다)와 관련하여 서로 제공하는 비밀정보를 보호하기 위하여 다음과 같이 계약을 체결한다.'
          : '{{partyA|갑}}(이하 "갑"이라 한다)과 {{partyB|을}}(이하 "을"이라 한다)은 {{purpose}}(이하 "본 목적"이라 한다)와 관련하여 갑이 을에게 제공하는 비밀정보를 보호하기 위하여 다음과 같이 계약을 체결한다.'
      ),
      form('parties', [
        formGroup(mutual ? '갑' : '갑\n(제공자)', [
          [['상호', val(ctx, 'partyA', '상호')], ['대표자', val(ctx, 'partyACeo', '대표자')]],
          [['주소', val(ctx, 'partyAAddr', '주소')]],
        ]),
        formGroup(mutual ? '을' : '을\n(수령자)', [
          [['상호', val(ctx, 'partyB', '상호')], ['대표자', val(ctx, 'partyBCeo', '대표자')]],
          [['주소', val(ctx, 'partyBAddr', '주소')]],
        ]),
        formGroup('계약\n개요', [
          [['제공 목적', val(ctx, 'purpose')]],
          [['계약기간', [{ text: `계약일부터 ${ctx.s('term') || '2년'}`, field: 'term' }]], ['종료 후 유지', [{ text: ctx.s('survival') || '3년', field: 'survival' }]]],
        ]),
      ]),
      ...art('purpose', '목적', `이 계약은 본 목적을 위하여 ${mutual ? '각 당사자가 상대방에게' : '갑이 을에게'} 제공하는 비밀정보의 보호와 사용에 관한 사항을 정함을 목적으로 한다.`),
      ...art('def', '비밀정보의 정의', [
        `이 계약에서 "비밀정보"란 서면, 구두, 전자적 형태 등 제공 방법과 관계없이 ${discloser}${mutual ? '가' : '이'} ${recipient}에게 제공하는 정보로서 다음 각 호의 것을 말한다.`,
        scope,
        `구두나 시각적 방법으로 제공한 정보는 제공 후 15일 이내에 그 내용과 비밀임을 서면으로 알린 경우에 비밀정보로 본다.`,
        ...(mutual ? ['"공개 당사자"는 비밀정보를 제공하는 당사자를, "수령 당사자"는 이를 제공받는 당사자를 말한다.'] : []),
      ]),
      ...art('except', '비밀정보의 예외', [
        `다음 각 호의 정보는 비밀정보로 보지 않는다. 다만, 이에 해당한다는 사실은 ${recipient}${mutual ? '가' : '이'} 증명하여야 한다.`,
        [
          '제공받을 당시 이미 공지된 정보',
          `제공받은 후 ${recipient}의 책임 없이 공지된 정보`,
          `제공받기 전에 ${recipient}${mutual ? '가' : '이'} 정당하게 보유하고 있던 정보`,
          '비밀유지 의무가 없는 제3자로부터 적법하게 취득한 정보',
          '비밀정보를 이용하지 않고 독자적으로 개발한 정보',
        ],
      ]),
      ...art('duty', '비밀유지 의무', [
        `${recipient}${mutual ? '는' : '은'} 비밀정보를 선량한 관리자의 주의로 관리하며, ${discloser}의 사전 서면 동의 없이 제3자에게 공개하거나 누설하지 않는다.`,
        `${recipient}${mutual ? '는' : '은'} 비밀정보를 본 목적 외의 용도로 사용하지 않는다.`,
        `${recipient}${mutual ? '는' : '은'} 본 목적을 위하여 알 필요가 있는 임직원과 자문인에게만 비밀정보를 공개할 수 있으며, 이들에게 이 계약과 같은 수준의 의무를 부과하고 그 위반에 대하여 책임을 진다.`,
        '비밀정보는 본 목적에 필요한 범위에서만 복제할 수 있으며, 복제물에도 원본과 같은 비밀 표시를 한다.',
      ]),
      ...art('law', '법령에 따른 공개', `${recipient}${mutual ? '가' : '이'} 법령이나 법원, 행정기관의 적법한 요구에 따라 비밀정보를 공개해야 하는 경우에는 지체 없이 ${discloser}에게 알려 대응할 기회를 주고, 요구된 최소한의 범위에서만 공개한다.`),
      ...art('return', '자료의 반환 및 파기', [
        `${recipient}${mutual ? '는' : '은'} 이 계약이 종료되거나 ${discloser}${mutual ? '가' : '이'} 요청한 경우 7일 이내에 비밀정보가 담긴 자료와 복제물을 반환하거나 파기한다.`,
        `파기한 경우 ${recipient}${mutual ? '는' : '은'} 파기 사실을 확인하는 서면을 ${discloser}에게 제출한다.`,
      ]),
      ...art('rights', '권리의 유보', [
        `비밀정보에 대한 소유권과 지식재산권은 ${discloser}에게 있으며, 이 계약은 ${recipient}에게 어떠한 권리나 사용권도 부여하지 않는다.`,
        `${discloser}${mutual ? '는' : '은'} 비밀정보의 정확성이나 완전성을 보증하지 않으며, 이 계약은 당사자에게 거래를 체결할 의무를 지우지 않는다.`,
      ]),
      ...art('term', '계약기간', [
        `이 계약의 기간은 계약일부터 ${ctx.s('term') || '2년'}으로 한다.`,
        `제4조의 비밀유지 의무는 이 계약이 종료된 후에도 ${ctx.s('survival') || '3년'}간 존속한다.`,
      ]),
      ...art('damage', '손해배상', [
        '어느 당사자가 이 계약을 위반하여 상대방에게 손해를 입힌 경우 그 손해를 배상한다.',
        ...(penalty > 0
          ? [`비밀유지 의무를 위반한 당사자는 상대방에게 위약벌로 ${amountInWords(penalty)}을 지급하며, 손해가 이를 초과하는 경우 상대방은 초과분의 배상을 따로 청구할 수 있다.`]
          : []),
      ]),
      ...art('injunction', '침해의 금지', `${discloser}${mutual ? '는' : '은'} 이 계약의 위반이 있거나 그 우려가 있는 경우 손해배상과 별도로 침해의 금지나 예방을 청구할 수 있다.`),
      ...art('assign', '양도 금지', '어느 당사자도 상대방의 사전 서면 동의 없이 이 계약상의 권리와 의무를 제3자에게 양도하거나 담보로 제공할 수 없다.'),
      ...art('whole', '완전합의 및 변경', '이 계약은 비밀정보에 관한 당사자 간의 완전한 합의이며, 양 당사자가 서명한 서면으로만 변경할 수 있다.'),
      ...art('dispute', '분쟁 해결', '이 계약과 관련한 분쟁은 당사자 간 협의로 해결하되, 협의가 이루어지지 않으면 {{court}}을 제1심 관할 법원으로 한다.'),

      para(ctx, 'closing', '이 계약을 증명하기 위하여 계약서 2부를 작성하여 갑과 을이 서명 또는 날인한 후 각 1부씩 보관한다.'),
      signature(ctx, 'signDate', [
        { title: '갑', lines: [['상호', 'partyA'], ['대표자', 'partyACeo'], ['주소', 'partyAAddr']] },
        { title: '을', lines: [['상호', 'partyB'], ['대표자', 'partyBCeo'], ['주소', 'partyBAddr']] },
      ]),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    if (String(v.partyA ?? '').trim() && String(v.partyA ?? '').trim() === String(v.partyB ?? '').trim()) {
      out.push({ level: 'error', field: 'partyB', message: '갑과 을이 같은 회사입니다' });
    }
    if (Number(v.survival ?? 3) >= 5) out.push({ level: 'info', field: 'survival', message: '존속기간이 너무 길면 효력을 다툴 여지가 생겨요' });
    return out;
  },
};

/* ══════════════════════════════════════════════
 * 3. 직무기술서
 * ══════════════════════════════════════════════ */

export const jobDescription: TemplateDef = {
  id: 'job-description',
  name: '직무기술서',
  category: 'hr',
  summary: '직무 개요, 책임과 과업(비중, 성과지표), 자격 요건, 필요 역량을 담은 채용, 평가 겸용 양식',
  about: [
    '채용 공고, 평가, 보상 설계에 함께 쓰는 7개 항목 구성',
    '과업마다 비중과 성과지표를 적고 비중 합계를 자동으로 계산',
    '합계가 100%가 아니면 바로 알려 줘요',
    '작성, 검토, 승인 결재란과 담당자 확인란 포함',
  ],
  risk: 'low',
  fields: [
    F.text('jobTitle', '직무명', { required: true, group: '직무 개요', placeholder: '프론트엔드 개발자' }),
    F.text('dept', '소속 부서', { required: true, group: '직무 개요' }),
    F.text('grade', '직급', { group: '직무 개요' }),
    F.text('reportsTo', '보고 대상', { group: '직무 개요', placeholder: '개발팀장' }),
    F.select('workType', '고용 형태', [['정규직', '정규직'], ['계약직', '계약직'], ['인턴', '인턴']], { group: '직무 개요' }),
    F.area('purpose', '직무 목적', { required: true, group: '직무 목적', hint: '이 직무가 왜 있는지 2~3문장' }),
    F.items(
      'duties',
      '책임과 과업',
      [
        col('area', '책임 영역', 'text', { width: 18, required: true }),
        col('task', '주요 과업', 'text', { width: 44 }),
        col('weight', '비중(%)', 'number', { width: 10, align: 'center' }),
        col('kpi', '성과 지표', 'text', { width: 22 }),
      ],
      { group: '책임과 과업', emptyRows: 4 }
    ),
    F.text('edu', '학력', { group: '자격 요건', default: '학사 이상 또는 동등한 경력' }),
    F.text('career', '경력', { group: '자격 요건', placeholder: '관련 경력 3년 이상' }),
    F.text('certs', '자격 및 면허', { group: '자격 요건', placeholder: '없음' }),
    F.area('prefer', '우대 사항', { group: '자격 요건' }),
    F.area('skills', '필요 역량', { group: '필요 역량', hint: '줄마다 하나씩', placeholder: 'React, TypeScript 실무 경험\n화면 성능 개선 경험\n문서로 소통하는 습관' }),
    F.text('hours', '근무시간', { group: '근무 조건', default: '주 40시간, 09:00 ~ 18:00' }),
    F.select('travel', '출장', [['없음', '없음'], ['가끔(월 1회 이하)', '가끔(월 1회 이하)'], ['잦음(주 1회 이상)', '잦음(주 1회 이상)']], { group: '근무 조건' }),
    F.text('collab', '주요 협업 부서', { group: '근무 조건', placeholder: '기획팀, 디자인팀' }),
    F.text('writer', '작성자', { group: '작성' }),
    F.date('writeDate', '작성일', { required: true, group: '작성' }),
  ],
  build(ctx) {
    const rows = ctx.items('duties');
    const sum = rows.reduce((a, r) => a + (Number.isFinite(parseNumber(r.weight)) ? parseNumber(r.weight) : 0), 0);
    return [
      title('직무기술서'),
      approval(['작성', '검토', '승인']),
      section('h-1', '1. 직무 개요'),
      form('overview', [
        formGroup('', [
          [['직무명', val(ctx, 'jobTitle')], ['소속 부서', val(ctx, 'dept')]],
          [['직급', val(ctx, 'grade')], ['보고 대상', val(ctx, 'reportsTo')]],
          [['고용 형태', val(ctx, 'workType')], ['근무시간', val(ctx, 'hours')]],
          [['출장', val(ctx, 'travel')], ['협업 부서', val(ctx, 'collab')]],
          [bodyCell(ctx, '직무 목적', 'purpose', 18)],
        ]),
      ]),
      section('h-3', '2. 주요 책임과 과업'),
      itemsTable(ctx, 'duties-table', 'duties', {
        numbered: true,
        foot: [{ label: '비중 합계', at: 3, value: [{ text: sum > 0 ? `${formatNumber(sum)}%` : '[자동 계산]', bold: sum > 0, placeholder: sum === 0 || undefined }] }],
      }),
      note(ctx, 'duties-note', '※ 비중은 연간 업무시간 기준이며 합계가 100%가 되도록 작성한다. 성과 지표는 측정할 수 있는 기준으로 적는다.'),
      section('h-4', '3. 자격 요건과 역량'),
      form('qual', [
        formGroup('자격\n요건', [
          [['학력', val(ctx, 'edu')]],
          [['경력', val(ctx, 'career')]],
          [['자격, 면허', val(ctx, 'certs')]],
          [bodyCell(ctx, '우대 사항', 'prefer', 12)],
        ]),
        formGroup('역량', [[bodyCell(ctx, '필요 역량', 'skills', 20)]]),
      ]),
      para(ctx, 'confirm', '위 직무 내용을 확인하였으며, 직무 내용이 바뀌는 경우 이 기술서를 개정한다.'),
      signature(ctx, 'writeDate', [
        { title: '작성자', lines: [['성명', 'writer'], ['소속', 'dept']] },
        { title: '직무\n담당자', lines: [['직무', 'jobTitle']] },
      ]),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    const rows = Array.isArray(v.duties) ? v.duties : [];
    const ws = rows.map((r) => parseNumber(r.weight)).filter((n) => Number.isFinite(n));
    if (ws.length) {
      const sum = ws.reduce((a, b) => a + b, 0);
      if (Math.round(sum) !== 100) out.push({ level: 'warning', field: 'duties', message: `과업 비중 합계가 ${formatNumber(sum)}%입니다. 100%로 맞춰 주세요` });
    }
    return out;
  },
};

/* ══════════════════════════════════════════════
 * 4. 취업규칙
 * ══════════════════════════════════════════════ */

const SPECIAL_LEAVE: Array<[string, string, string]> = [
  ['결혼', '본인', '5일'],
  ['결혼', '자녀', '1일'],
  ['사망', '배우자, 본인 및 배우자의 부모', '5일'],
  ['사망', '본인 및 배우자의 조부모, 형제자매', '3일'],
  ['사망', '자녀 및 그 배우자', '3일'],
];

const DISCIPLINE: Array<[string, string]> = [
  ['견책', '시말서를 받고 훈계한다.'],
  ['감봉', '1회 금액이 평균임금 1일분의 2분의 1을, 총액이 1임금지급기 임금 총액의 10분의 1을 넘지 않는 범위에서 감액한다.'],
  ['정직', '1개월 이내의 기간을 정하여 출근을 정지하며, 그 기간 중 임금을 지급하지 않는다.'],
  ['해고', '근로계약을 해지한다.'],
];

export const workRules: TemplateDef = {
  id: 'work-rules',
  name: '취업규칙',
  category: 'hr',
  summary: '총칙부터 부칙까지 13개 장, 60여 개 조항. 2026년 기준 휴가, 육아, 괴롭힘 예방 규정을 반영한 표준형',
  about: [
    '채용, 복무, 근로시간, 휴가, 임금, 징계, 해고 등 근로기준법 제93조 필수 기재사항 포함',
    '배우자 출산휴가 20일, 육아휴직 등 2025년 개정 법령 반영',
    '경조휴가와 징계 종류는 표로 정리',
    '상시 10인 이상이면 고용노동부 신고 대상이라 알려 줘요',
    '불리하게 바꾸는 경우 근로자 과반수 동의가 필요합니다',
  ],
  risk: 'high',
  fields: [
    F.text('company', '회사명', { required: true, group: '회사' }),
    F.text('ceo', '대표자', { group: '회사' }),
    F.num('employees', '상시 근로자 수', { group: '회사', placeholder: '12' }),
    F.date('effectiveDate', '시행일', { required: true, group: '회사' }),
    F.text('workStart', '시업 시각', { group: '근로시간', default: '09:00' }),
    F.text('workEnd', '종업 시각', { group: '근로시간', default: '18:00' }),
    F.text('breakTime', '휴게 시간', { group: '근로시간', default: '12:00부터 13:00까지' }),
    F.select('probation', '수습 기간', [['3', '3개월'], ['1', '1개월'], ['2', '2개월'], ['0', '두지 않음']], { group: '인사' }),
    F.num('retireAge', '정년', { group: '인사', default: '60', hint: '법정 60세 이상' }),
    F.text('payPeriod', '임금 산정기간', { group: '임금', default: '매월 1일부터 말일까지' }),
    F.text('payday', '임금 지급일', { group: '임금', default: '매월 25일' }),
    F.select('retirePlan', '퇴직급여 제도', [['severance', '퇴직금'], ['db', '확정급여형 퇴직연금(DB)'], ['dc', '확정기여형 퇴직연금(DC)']], { group: '임금' }),
    F.text('hrDept', '고충, 신고 담당 부서', { group: '인사', default: '경영지원팀' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const prob = String(v.probation ?? '3');
    const retire = num(v, 'retireAge') || 60;
    const plan = String(v.retirePlan ?? 'severance');
    const art = articles(ctx, 'r');
    const planText =
      plan === 'severance'
        ? '회사는 계속근로기간 1년에 대하여 30일분 이상의 평균임금을 퇴직금으로 지급한다.'
        : plan === 'db'
          ? '회사는 확정급여형 퇴직연금제도를 설정하며, 급여 수준은 계속근로기간 1년에 대하여 30일분 이상의 평균임금에 해당하는 금액 이상으로 한다.'
          : '회사는 확정기여형 퇴직연금제도를 설정하며, 매년 연간 임금 총액의 12분의 1 이상을 근로자의 계정에 납입한다.';

    return [
      {
        id: 'cover',
        type: 'cover',
        title: '취 업 규 칙',
        lines: [
          { label: '시행일', value: [ctx.v('effectiveDate', '시행일')] },
          { label: '관리 부서', value: [ctx.v('hrDept', '관리 부서')] },
          ...(ctx.has('ceo') ? [{ label: '대표자', value: [ctx.v('ceo', '대표자')] }] : []),
        ],
        org: [ctx.v('company', '회사명')],
      },
      { id: 'toc', type: 'toc' },
      title('취업규칙'),

      chapter('ch1', '제1장 총칙'),
      ...art('purpose', '목적', '이 규칙은 {{company|회사}}(이하 "회사"라 한다)에 근무하는 근로자의 근로조건과 복무에 관한 사항을 정함을 목적으로 한다.'),
      ...art('scope', '적용 범위', [
        '이 규칙은 회사에 근무하는 모든 근로자에게 적용한다.',
        '단시간 근로자와 기간제 근로자에 관하여 따로 정한 사항이 있으면 그에 따르고, 정하지 않은 사항은 이 규칙을 적용한다.',
      ]),
      ...art('equal', '차별 금지', '회사는 근로자의 성별, 나이, 국적, 신앙, 사회적 신분, 혼인, 임신, 출산, 장애 등을 이유로 채용과 근로조건, 교육, 승진, 퇴직에서 차별하지 않는다.'),
      ...art('change', '규칙의 변경', '회사가 이 규칙을 변경할 때에는 근로자 과반수의 의견을 들어야 하며, 근로자에게 불리하게 변경하는 경우에는 그 동의를 받는다.'),

      chapter('ch2', '제2장 채용 및 근로계약'),
      ...art('hire', '채용', '회사는 입사를 희망하는 사람 중 소정의 전형 절차를 거쳐 적격자를 채용하며, 채용 과정에서 직무와 무관한 개인정보를 요구하지 않는다.'),
      ...art('docs', '제출 서류', [
        '채용된 사람은 다음 각 호의 서류를 제출한다.',
        ['주민등록등본 또는 가족관계증명서(필요한 경우)', '학력 및 경력 증명서', '자격증 사본(해당하는 경우)', '급여 계좌 사본'],
        '회사는 제출받은 서류를 인사 관리 목적으로만 사용하고 관계 법령에 따라 보관한다.',
      ]),
      ...art('contract', '근로계약', '회사는 근로계약을 체결할 때 임금, 소정근로시간, 휴일, 연차유급휴가 등 근로조건을 서면으로 명시하고 그 서면을 근로자에게 교부한다.'),
      ...(prob === '0'
        ? []
        : art('probation', '수습기간', [
            `신규 채용된 근로자는 입사일부터 ${prob}개월간 수습기간을 둔다. 다만, 경력자 등은 수습기간을 단축하거나 두지 않을 수 있다.`,
            '수습기간은 근속연수에 포함하며, 회사는 수습기간 중 근무성적과 적격성을 평가하여 본채용 여부를 결정한다.',
          ])),

      chapter('ch3', '제3장 복무'),
      ...art('duty', '복무 의무', [
        '근로자는 다음 각 호의 사항을 지켜야 한다.',
        [
          '맡은 직무를 성실히 수행하고 동료를 존중한다.',
          '업무상 알게 된 회사와 고객의 비밀을 누설하지 않는다.',
          '회사의 명예를 훼손하거나 신용을 해치는 행위를 하지 않는다.',
          '회사의 허가 없이 회사의 자산을 사적으로 사용하지 않는다.',
          '직무와 관련하여 부당한 금품이나 향응을 받지 않는다.',
        ],
      ]),
      ...art('attend', '출퇴근', '근로자는 시업 시각 전에 출근하여 업무를 준비하고, 회사가 정한 방법으로 출퇴근 시각을 기록한다.'),
      ...art('late', '지각, 조퇴 및 외출', '근로자가 지각, 조퇴 또는 근무 중 외출을 하려는 경우 사전에 소속 부서장의 승인을 받아야 하며, 부득이한 사유로 사전 승인을 받지 못한 경우 사후에 지체 없이 알린다.'),
      ...art('absent', '결근', '질병이나 그 밖의 사유로 결근하려는 경우 사전에 부서장에게 알리고, 결근이 3일 이상 계속되면 증빙 서류를 제출한다.'),

      chapter('ch4', '제4장 인사'),
      ...art('assign', '배치, 전환 및 승진', '회사는 근로자의 능력과 적성, 경력을 고려하여 배치하고, 업무상 필요한 경우 근로자의 생활상 불이익을 고려하여 부서나 직무를 전환할 수 있다.'),
      ...art('leaveOfAbsence', '휴직', [
        '근로자가 다음 각 호의 어느 하나에 해당하는 경우 회사는 휴직을 명하거나 허가할 수 있다.',
        ['업무 외 질병이나 부상으로 3개월 이상 요양이 필요한 경우: 1년 이내', '병역 의무를 이행하는 경우: 복무 기간', '그 밖에 회사가 인정하는 사유가 있는 경우: 회사가 정한 기간'],
        '휴직 기간 중에는 법령에 정한 경우를 제외하고 임금을 지급하지 않는다.',
      ]),
      ...art('return', '복직', '휴직 사유가 소멸한 근로자는 30일 이내에 복직을 신청하여야 하며, 회사는 원직 또는 동등한 수준의 직무에 복직시킨다.'),

      chapter('ch5', '제5장 근로시간'),
      ...art('hours', '근로시간', [
        '1주간의 근로시간은 휴게시간을 제외하고 40시간으로 하며, 1일의 근로시간은 휴게시간을 제외하고 8시간으로 한다.',
        '시업 시각은 {{workStart}}, 종업 시각은 {{workEnd}}로 한다. 다만, 업무상 필요한 경우 근로자 대표와 서면 합의하여 탄력적 근로시간제나 선택적 근로시간제를 운영할 수 있다.',
      ]),
      ...art('break', '휴게', '휴게시간은 {{breakTime}}로 하며, 근로자는 휴게시간을 자유롭게 이용할 수 있다.'),
      ...art('overtime', '연장, 야간 및 휴일근로', [
        '연장근로는 근로자와 합의하여 1주 12시간 한도로 한다.',
        '연장근로, 야간근로(오후 10시부터 다음 날 오전 6시까지) 및 휴일근로에는 통상임금의 50% 이상을 가산하여 지급하고, 휴일근로 중 8시간을 초과한 부분은 100% 이상을 가산한다.',
        '임신 중이거나 산후 1년이 지나지 않은 여성과 18세 미만인 사람의 야간근로와 휴일근로는 근로기준법이 정한 바에 따른다.',
      ]),

      chapter('ch6', '제6장 휴일 및 휴가'),
      ...art('holiday', '유급휴일', [
        '1주간 소정근로일을 개근한 근로자에게는 일요일을 유급 주휴일로 준다.',
        '근로자의 날(5월 1일)과 관공서의 공휴일에 관한 규정에 따른 공휴일 및 대체공휴일은 유급휴일로 한다.',
      ]),
      ...art('annual', '연차유급휴가', [
        '1년간 80% 이상 출근한 근로자에게 15일의 유급휴가를 준다.',
        '계속근로기간이 1년 미만이거나 1년간 80% 미만 출근한 근로자에게는 1개월 개근 시 1일의 유급휴가를 준다.',
        '3년 이상 계속 근로한 근로자에게는 최초 1년을 초과하는 계속근로 연수 매 2년에 1일을 가산하며, 가산휴가를 포함한 총 휴가 일수는 25일을 한도로 한다.',
        '연차휴가는 근로자가 청구한 시기에 주며, 사업 운영에 막대한 지장이 있는 경우에만 시기를 변경할 수 있다.',
      ]),
      ...art('promote', '연차휴가 사용 촉진', '회사는 근로기준법 제61조에 따라 연차휴가 사용을 촉진할 수 있으며, 촉진 조치에도 사용하지 않은 휴가에 대하여는 보상하지 않는다.'),
      ...art('special', '경조휴가', ['근로자가 다음 경조사에 해당하는 경우 유급 경조휴가를 준다.']),
      table('special-table', ['구분', '대상', '휴가 일수'], SPECIAL_LEAVE.map((r) => [...r]), { merge: 1, widths: [18, 62, 20], align: ['center', 'left', 'center'] }),
      ...art('maternity', '출산전후휴가 및 유산, 사산 휴가', [
        '임신 중인 여성 근로자에게 출산 전과 출산 후를 통하여 90일(한 번에 둘 이상 자녀를 임신한 경우 120일)의 출산전후휴가를 주며, 출산 후에 45일(둘 이상 자녀의 경우 60일) 이상이 되도록 한다.',
        '유산이나 사산한 근로자가 청구하면 임신 기간에 따라 법령이 정한 기간의 휴가를 준다.',
      ]),
      ...art('paternity', '배우자 출산휴가', '근로자가 배우자의 출산을 이유로 휴가를 청구하는 경우 20일의 유급휴가를 주며, 출산일부터 120일 이내에 청구하여야 하고 3회까지 나누어 사용할 수 있다.'),
      ...art('parental', '육아휴직 및 육아기 근로시간 단축', [
        '만 8세 이하 또는 초등학교 2학년 이하의 자녀를 양육하기 위하여 근로자가 신청하는 경우 1년 이내의 육아휴직을 허용한다. 다만, 법령에서 정한 요건을 갖추면 6개월을 더 사용할 수 있다.',
        '육아휴직 대신 육아기 근로시간 단축을 신청하는 경우 법령에서 정한 바에 따라 허용한다.',
        '회사는 육아휴직을 이유로 해고나 그 밖의 불리한 처우를 하지 않으며, 휴직을 마친 후에는 휴직 전과 같은 업무 또는 같은 수준의 임금을 지급하는 직무에 복귀시킨다.',
      ]),
      ...art('family', '가족돌봄휴직 및 휴가', '근로자가 가족의 질병, 사고, 노령 등으로 가족을 돌보기 위하여 신청하는 경우 연간 최장 90일의 가족돌봄휴직과, 그중 연간 최장 10일의 가족돌봄휴가를 허용한다.'),
      ...art('menstrual', '생리휴가', '여성 근로자가 청구하는 경우 월 1일의 생리휴가를 준다. 생리휴가는 무급으로 한다.'),

      chapter('ch7', '제7장 임금'),
      ...art('wageForm', '임금의 구성', '임금은 기본급과 제 수당으로 구성하며, 구체적인 금액은 근로계약 또는 연봉계약으로 정한다.'),
      ...art('wagePay', '임금의 계산 및 지급', [
        '임금은 {{payPeriod}}를 산정기간으로 하여 {{payday}}에 근로자 명의의 예금계좌로 지급한다. 지급일이 휴일이면 그 전날 지급한다.',
        '신규 채용, 퇴직 등으로 산정기간 중 일부만 근무한 경우에는 일할 계산하여 지급한다.',
        '회사는 임금을 지급할 때 임금의 구성항목, 계산 방법, 공제 내역을 적은 임금명세서를 교부한다.',
      ]),
      ...art('emergency', '비상시 지급', '근로자가 출산, 질병, 재해 등 비상한 경우의 비용에 충당하기 위하여 청구하면 지급일 전이라도 이미 제공한 근로에 대한 임금을 지급한다.'),
      ...art('shutdown', '휴업수당', '회사의 귀책사유로 휴업하는 경우 휴업 기간 동안 평균임금의 70% 이상의 수당을 지급한다.'),

      chapter('ch8', '제8장 퇴직, 해고 및 퇴직급여'),
      ...art('retire', '퇴직', [
        '근로자가 다음 각 호의 어느 하나에 해당하는 경우 퇴직으로 한다.',
        ['본인이 퇴직을 원하여 회사가 수리한 경우', '근로계약 기간이 끝난 경우', '사망한 경우', '정년에 이른 경우'],
        '퇴직을 원하는 근로자는 퇴직 예정일 30일 전까지 사직서를 제출한다.',
      ]),
      ...art('retireAge', '정년', `근로자의 정년은 만 ${retire}세로 하며, 정년에 이른 날이 속하는 달의 말일에 퇴직한다.`),
      ...art('dismiss', '해고', [
        '회사는 정당한 이유 없이 근로자를 해고하지 않으며, 다음 각 호의 어느 하나에 해당하는 경우에 해고할 수 있다.',
        ['신체 또는 정신상의 장애로 직무를 감당할 수 없다고 인정되는 경우', '징계위원회에서 해고가 의결된 경우', '그 밖에 사회 통념상 근로관계를 계속할 수 없는 사유가 있는 경우'],
        '회사는 해고 사유와 해고 시기를 서면으로 알린다.',
      ]),
      ...art('notice', '해고의 예고', '회사가 근로자를 해고하려면 적어도 30일 전에 예고하여야 하며, 30일 전에 예고하지 않은 경우에는 30일분 이상의 통상임금을 지급한다. 다만, 근로기준법 제26조 단서에 해당하는 경우에는 그러하지 아니하다.'),
      ...art('retirePay', '퇴직급여', [
        '계속근로기간이 1년 이상이고 4주 평균 1주 소정근로시간이 15시간 이상인 근로자에게 퇴직급여를 지급한다.',
        planText,
        '퇴직급여는 퇴직일부터 14일 이내에 지급한다. 다만, 특별한 사정이 있으면 당사자 간 합의로 지급 기일을 연장할 수 있다.',
      ]),

      chapter('ch9', '제9장 표창 및 징계'),
      ...art('award', '표창', '회사는 업무 성과가 뛰어나거나 회사 발전에 공헌한 근로자를 표창할 수 있다.'),
      ...art('cause', '징계 사유', [
        '회사는 근로자가 다음 각 호의 어느 하나에 해당하는 경우 징계할 수 있다.',
        [
          '정당한 이유 없이 무단결근을 연속 3일 이상 또는 월 5일 이상 한 경우',
          '업무상 비밀을 누설하여 회사에 손해를 끼친 경우',
          '직장 내 괴롭힘이나 성희롱 행위가 확인된 경우',
          '회사의 자산을 횡령하거나 고의로 손괴한 경우',
          '그 밖에 이 규칙이나 관계 법령을 위반한 경우',
        ],
      ]),
      ...art('kind', '징계의 종류', ['징계의 종류와 내용은 다음과 같다.']),
      table('discipline-table', ['종류', '내용'], DISCIPLINE.map((r) => [...r]), { widths: [16, 84], align: ['center', 'left'] }),
      ...art('procedure', '징계 절차', [
        '징계는 징계위원회의 의결을 거쳐 결정하며, 징계위원회는 대표자를 포함한 3명 이상 5명 이하의 위원으로 구성한다.',
        '징계위원회는 징계 대상자에게 회의 7일 전까지 출석을 통보하고 충분한 소명 기회를 준다.',
        '징계 결과는 사유를 적은 서면으로 당사자에게 통보하며, 당사자는 통보받은 날부터 7일 이내에 재심을 청구할 수 있다.',
      ]),

      chapter('ch10', '제10장 직장 내 괴롭힘 및 성희롱 예방'),
      ...art('bullying', '직장 내 괴롭힘의 금지', '누구든지 직장에서의 지위나 관계 등의 우위를 이용하여 업무상 적정 범위를 넘어 다른 근로자에게 신체적, 정신적 고통을 주거나 근무 환경을 악화시키는 행위를 하여서는 아니 된다.'),
      ...art('harass', '직장 내 성희롱의 금지 및 예방 교육', [
        '누구든지 직장 내 성희롱을 하여서는 아니 된다.',
        '회사는 직장 내 성희롱 예방 교육을 연 1회 이상 실시하고, 교육 내용을 근로자가 자유롭게 열람할 수 있는 장소에 게시한다.',
      ]),
      ...art('report', '신고 및 조치', [
        '직장 내 괴롭힘이나 성희롱 발생 사실을 알게 된 사람은 누구든지 {{hrDept}}에 신고할 수 있다.',
        '회사는 신고를 받거나 발생 사실을 인지한 경우 지체 없이 객관적으로 조사하고, 조사 기간 동안 피해 근로자의 의견을 들어 근무 장소 변경, 유급휴가 등 적절한 보호 조치를 한다.',
        '괴롭힘이나 성희롱이 확인되면 행위자에 대하여 징계 등 필요한 조치를 하며, 신고자와 피해 근로자에게 불리한 처우를 하지 않는다.',
        '조사 과정에 참여한 사람은 알게 된 비밀을 피해 근로자의 의사에 반하여 다른 사람에게 누설하지 않는다.',
      ]),

      chapter('ch11', '제11장 안전보건 및 재해보상'),
      ...art('safety', '안전보건', [
        '회사는 산업안전보건법에 따라 근로자의 안전과 건강을 위하여 필요한 조치를 하고, 근로자는 이에 협조한다.',
        '회사는 근로자에게 법령에서 정한 바에 따라 정기적으로 건강진단을 받게 한다.',
      ]),
      ...art('accident', '재해보상', '근로자가 업무상 부상하거나 질병에 걸린 경우 산업재해보상보험법에 따라 보상하며, 회사는 근로자의 요양에 필요한 조치를 지원한다.'),

      chapter('ch12', '제12장 교육 및 고충처리'),
      ...art('training', '교육', '회사는 근로자의 직무 능력 향상을 위하여 필요한 교육을 실시하며, 근로자는 정당한 사유가 없으면 교육에 참여한다.'),
      ...art('grievance', '고충처리', `근로자는 근로조건이나 직장 생활과 관련한 고충을 {{hrDept}}에 신청할 수 있으며, 회사는 신청을 받은 날부터 10일 이내에 처리 결과를 알린다.`),

      chapter('ch13', '부칙'),
      ...art('effective', '시행일', '이 규칙은 {{effectiveDate}}부터 시행한다.'),
      ...art('other', '규칙 외의 사항', '이 규칙에 정하지 않은 사항은 근로기준법 등 관계 법령에서 정하는 바에 따른다.'),
      note(ctx, 'notice', '※ 상시 근로자 10명 이상 사업장은 취업규칙을 작성하여 고용노동부에 신고하여야 하며(근로기준법 제93조), 근로자가 자유롭게 열람할 수 있는 장소에 게시하여야 한다.'),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    const age = num(v, 'retireAge');
    if (age > 0 && age < 60) out.push({ level: 'error', field: 'retireAge', message: '정년은 60세 이상으로 정해야 합니다(고령자고용법)' });
    const n = num(v, 'employees');
    if (n >= 10) out.push({ level: 'info', field: 'employees', message: '상시 10명 이상이라 작성 후 고용노동부 신고가 필요합니다' });
    else if (n > 0 && n < 5) out.push({ level: 'info', field: 'employees', message: '5명 미만 사업장은 연장근로 가산, 연차 등 일부 조항이 법상 의무는 아닙니다' });
    return out;
  },
};

/* ══════════════════════════════════════════════
 * 5. 직원 핸드북
 * ══════════════════════════════════════════════ */

const LEAVE_GUIDE: Array<[string, string, string]> = [
  ['연차휴가', '입사 1년 미만은 매달 1일, 1년 이상은 15일부터 근속에 따라 늘어남', '사용 3일 전까지 신청'],
  ['반차, 반반차', '연차 0.5일, 0.25일 단위로 사용', '전날까지 팀에 공유'],
  ['경조휴가', '본인 결혼 5일, 부모와 배우자 상 5일 등', '증빙 제출'],
  ['배우자 출산휴가', '유급 20일, 출산일부터 120일 안에 3회까지 나눠 사용', '사용 전 신청'],
  ['병가', '연 최대 30일(무급), 3일 이상이면 진단서', '당일 아침 공유'],
];

const FIRST_WEEK: Array<[string, string, string]> = [
  ['첫날', '계정과 장비 받기, 핸드북 읽기, 팀 인사', '경영지원팀'],
  ['2일 차', '담당 업무와 첫 달 목표 공유', '팀 리더'],
  ['3~4일 차', '주요 문서와 업무 도구 익히기, 첫 과제 시작', '온보딩 버디'],
  ['5일 차', '첫 주 돌아보기, 궁금한 점 정리', '팀 리더'],
];

export const handbook: TemplateDef = {
  id: 'employee-handbook',
  retired: true,
  name: '직원 핸드북',
  category: 'hr',
  summary: '환영 인사, 회사와 핵심가치, 일하는 방식, 휴가와 복리후생, 보안, 행동 기준, 첫 주 일정까지 담은 온보딩 안내서',
  about: [
    '목차가 있는 9개 장 구성, 신규 입사자에게 바로 건넬 수 있는 분량',
    '핵심가치, 복리후생, 담당자 연락처만 채우면 완성',
    '첫 주 일정과 일하는 방식, 보안 수칙은 기본 문안이 들어 있어요',
    '휴가 안내는 2026년 법정 기준으로 미리 채워 둡니다',
    '마지막 장에 수령 확인서 포함',
  ],
  risk: 'low',
  fields: [
    F.text('company', '회사명', { required: true, group: '회사' }),
    F.text('ceo', '대표자', { group: '회사' }),
    F.text('version', '판', { group: '회사', default: '2027년 1월판' }),
    F.area('intro', '회사 소개', { group: '회사', hint: '무엇을 하는 회사인지 2~3문장' }),
    F.text('mission', '미션', { group: '방향', placeholder: '누구나 5분 안에 제대로 된 문서를 만든다' }),
    F.items(
      'values',
      '핵심가치',
      [col('name', '핵심가치', 'text', { width: 18, required: true }), col('desc', '의미', 'text', { width: 38 }), col('behavior', '이렇게 일합니다', 'text', { width: 44 })],
      { group: '방향', emptyRows: 2 }
    ),
    F.text('coreHours', '근무 시간', { group: '근무', default: '09:00 ~ 18:00, 코어타임 10:00 ~ 16:00' }),
    F.text('remote', '원격근무', { group: '근무', default: '주 2회까지 재택 가능, 전날까지 팀에 공유' }),
    F.text('payday', '급여일', { group: '근무', default: '매월 25일' }),
    F.items(
      'benefits',
      '복리후생',
      [col('cat', '구분', 'text', { width: 16 }), col('item', '제도', 'text', { width: 26, required: true }), col('detail', '내용', 'text', { width: 58 })],
      { group: '복리후생', emptyRows: 3 }
    ),
    F.text('tools', '업무 도구', { group: '업무 도구', default: '메신저 Slack, 문서 Notion, 일정 Google Calendar' }),
    F.items(
      'contacts',
      '문의처',
      [col('area', '문의 분야', 'text', { width: 30, required: true }), col('person', '담당', 'text', { width: 30 }), col('contact', '연락처', 'text', { width: 40 })],
      { group: '문의처', emptyRows: 3 }
    ),
    F.text('reportChannel', '신고 채널', { group: '문의처', default: '경영지원팀 또는 익명 신고함' }),
    F.date('issueDate', '발행일', { required: true, group: '발행' }),
  ],
  build(ctx) {
    const chapters = ['환영합니다', '회사 소개', '우리가 일하는 방식', '근무와 휴가', '급여와 복리후생', '업무 도구와 정보 보안', '행동 기준', '첫 주 일정', '도움이 필요할 때'];
    const h = (i: number) => heading(`ch-${i + 1}`, `${i + 1}. ${chapters[i]}`);
    return [
      title('직원 핸드북'),
      para(ctx, 'cover', '{{company|회사}} 구성원을 위한 안내서, {{version}}', 'center'),
      heading('toc-h', '목차'),
      numbered(ctx, 'toc', chapters),

      h(0),
 para(ctx, 'welcome-b', '{{company|회사}}에 오신 것을 환영합니다. 이 핸드북은 처음 몇 주 동안 가장 자주 찾게 될 내용을 모은 안내서입니다. 회사가 어떤 방향으로 가는지, 우리가 어떻게 일하는지, 궁금할 때 누구를 찾으면 되는지 담았습니다. 읽다가 모르는 점이 있으면 언제든 물어봐 주세요.'),
      para(ctx, 'welcome-sign', '대표 {{ceo|대표자}}', 'right'),

      h(1),
      textOf(ctx, 'intro-b', 'intro'),
      kv(ctx, 'direction', [['미션', 'mission']], 1),
      section('values-h', '핵심가치'),
      itemsTable(ctx, 'values-table', 'values'),

      h(2),
      numbered(ctx, 'ways', [
        '기록이 남는 곳에서 이야기합니다. 결정과 근거는 문서나 공용 채널에 남겨 누구나 찾아볼 수 있게 합니다.',
        '회의는 안건을 먼저 공유하고 30분 안에 끝내는 것을 기본으로 합니다. 회의가 끝나면 결정 사항과 담당자를 정리합니다.',
        '막히면 30분 안에 도움을 요청합니다. 혼자 오래 붙잡고 있는 것보다 빨리 묻는 쪽을 더 높이 평가합니다.',
        '피드백은 사람이 아니라 일에 대해, 구체적인 사례와 함께 전합니다.',
        '약속한 일정이 어려워지면 마감 전에 미리 알립니다.',
      ]),

      h(3),
      kv(
        ctx,
        'work',
        [
          ['근무 시간', 'coreHours'],
          ['원격근무', 'remote'],
        ],
        1
      ),
      section('leave-h', '휴가 안내'),
      table('leave-table', ['휴가', '기준', '신청'], LEAVE_GUIDE.map((r) => [...r]), { widths: [18, 56, 26], align: ['center', 'left', 'left'] }),
      note(ctx, 'leave-note', '※ 휴가와 근무에 관한 자세한 기준은 취업규칙을 따르며, 이 핸드북과 취업규칙이 다르면 취업규칙이 우선합니다.'),

      h(4),
      para(ctx, 'pay', '급여는 {{payday}}에 본인 명의 계좌로 지급하며, 지급일에 임금명세서를 함께 보내 드립니다. 지급일이 휴일이면 그 전날 지급합니다.'),
      section('benefit-h', '복리후생'),
      itemsTable(ctx, 'benefit-table', 'benefits'),

      h(5),
      para(ctx, 'tools', '주로 쓰는 업무 도구: {{tools}}'),
      numbered(ctx, 'security', [
        '모든 업무 계정에 2단계 인증을 켜고, 비밀번호는 다른 서비스와 겹치지 않게 만듭니다.',
        '고객 정보와 내부 자료는 회사가 허용한 저장소에만 두고, 개인 메일이나 개인 저장소로 옮기지 않습니다.',
        '노트북이나 휴대전화를 잃어버리면 바로 담당 부서에 알립니다.',
        '자리를 비울 때는 화면을 잠급니다.',
        '퇴사할 때는 회사 장비와 자료를 반납하고 업무 계정 권한을 정리합니다.',
      ]),

      h(6),
      numbered(ctx, 'conduct', [
        '서로를 존중합니다. 직장 내 괴롭힘과 성희롱은 어떤 경우에도 허용하지 않습니다.',
        '직무와 관련된 선물이나 접대는 받지 않는 것을 원칙으로 하고, 받았다면 바로 알립니다.',
        '개인의 이해관계가 업무 판단에 영향을 줄 수 있으면 미리 공유합니다.',
        '회사 자산과 비용은 업무 목적에만 씁니다.',
      ]),
      para(ctx, 'report', '문제가 생기거나 목격했다면 {{reportChannel}}로 알려 주세요. 신고한 사람이 불이익을 받지 않도록 보호합니다.'),

      h(7),
      table('onboarding-table', ['일정', '할 일', '함께하는 사람'], FIRST_WEEK.map((r) => [...r]), { widths: [16, 56, 28], align: ['center', 'left', 'left'] }),

      h(8),
      itemsTable(ctx, 'contacts-table', 'contacts'),

      heading('receipt-h', '핸드북 수령 확인'),
      para(ctx, 'receipt', '본인은 {{company|회사}} 직원 핸드북을 받아 내용을 확인하였으며, 회사의 규정과 정책을 지키겠습니다.'),
      signature(ctx, 'issueDate', [{ title: '확인자', lines: [['소속', '_dept'], ['성명', '_name']] }]),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    if (!(Array.isArray(v.values) && v.values.some((r) => String(r.name ?? '').trim()))) {
      out.push({ level: 'info', field: 'values', message: '핵심가치를 2~3개 적으면 핸드북이 훨씬 살아나요' });
    }
    return out;
  },
};

export const HR = [employmentContract, nda, jobDescription, workRules, handbook];
