import type { Inline, Issue, ItemRow, TemplateDef, Values } from '../types';
import { amountInWords, daysBetween, formatDateKo, formatNumber, formatWon, parseNumber } from '../format';
import { barText, ganttGrid } from '../diagram';
import {
  F,
  VAT_OPTIONS,
  amountCallout,
  approval,
  bodyCell,
  circled,
  col,
  form,
  formGroup,
  itemsTable,
  kv,
  kvRows,
  lines,
  note,
  numOf,
  para,
  section,
  signature,
  splitLines,
  sumCol,
  table,
  textOf,
  title,
  totals,
  totalsFoot,
} from './kit';

const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => String(x ?? '').trim()));
const trim = (s: unknown) => String(s ?? '').trim();
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '');
/** 막대와 비율을 함께 */
const share = (a: number, b: number) => (b > 0 ? `${barText((a / b) * 100)} ${pct(a, b)}` : '');
/** 입력이 있으면 목록, 없으면 자리 표시 문단 */
const listOr = (ctx: Parameters<TemplateDef['build']>[0], id: string, field: string, ordered = false) => (ctx.has(field) ? lines(ctx, id, field, ordered) : textOf(ctx, id, field));

/* ══════════════════════════════════════════════
 * 1. 사업계획서
 * ══════════════════════════════════════════════ */

export const businessPlan: TemplateDef = {
  id: 'business-plan',
  name: '사업계획서',
  category: 'biz',
  summary: '사업 개요, 문제와 해결, 목표 시장 규모, 수익 모델, 실행 일정, 자금 계획, 팀 구성을 7개 장으로 담은 기본형',
  about: [
    '투자 검토, 지원사업 신청에 공통으로 묻는 7개 항목 구성',
    'TAM, SAM, SOM을 넣으면 시장 비율을 자동 계산',
    '자금 용도별 금액과 구성비, 합계를 표로 정리',
    '시장 규모가 거꾸로 들어가면 알려 줘요',
  ],
  risk: 'low',
  fields: [
    F.text('company', '회사명', { required: true, group: '회사' }),
    F.text('ceo', '대표자', { group: '회사' }),
    F.text('item', '사업 아이템(한 줄)', { required: true, group: '회사', placeholder: '소상공인을 위한 문서 자동 작성 서비스' }),
    F.date('date', '작성일', { group: '회사' }),
    F.area('summary', '사업 개요', { required: true, group: '개요', hint: '무엇을, 누구에게, 어떻게 파는지 3~4문장' }),
    F.area('problem', '고객의 문제', { group: '문제와 해결', placeholder: '계약서, 견적서를 매번 처음부터 만든다\n법적 요건을 몰라 분쟁이 생긴다' }),
    F.area('solution', '해결 방법', { group: '문제와 해결', placeholder: '항목만 채우면 법정 서식이 완성된다\n최저임금, 부가세를 자동으로 검사한다' }),
    F.text('target', '목표 고객', { group: '시장', placeholder: '직원 5~50명 규모 국내 사업자' }),
    F.money('tam', '전체 시장(TAM)', { group: '시장' }),
    F.money('sam', '유효 시장(SAM)', { group: '시장' }),
    F.money('som', '목표 시장(SOM)', { group: '시장' }),
    F.area('revenue', '수익 모델', { group: '수익', placeholder: '문서 1건 2,500원 이용권 판매\n기업용 월 구독' }),
    F.items('milestones', '실행 일정', [col('when', '시기', 'text', { width: 18, align: 'center', required: true }), col('goal', '목표', 'text', { width: 52 }), col('kpi', '지표', 'text', { width: 30 })], { group: '실행', emptyRows: 4 }),
    F.items('funds', '자금 계획', [col('use', '용도', 'text', { width: 40, required: true }), col('amount', '금액', 'money', { width: 24 })], { group: '자금', emptyRows: 4 }),
    F.items('team', '팀 구성', [col('name', '이름', 'text', { width: 16, required: true }), col('role', '역할', 'text', { width: 20 }), col('career', '주요 경력', 'text', { width: 64 })], { group: '팀', emptyRows: 3 }),
  ],
  build(ctx) {
    const v = ctx.values;
    const tam = numOf(v, 'tam');
    const sam = numOf(v, 'sam');
    const som = numOf(v, 'som');
    const funds = ctx.items('funds');
    const fundTotal = sumCol(funds, 'amount');
    const mk = (n: number, field: string): Inline[] => (n > 0 ? [{ text: formatWon(n), field }] : [ctx.v(field)]);
    return [
      {
        id: 'cover',
        type: 'cover',
        title: '사 업 계 획 서',
        sub: [ctx.v('item', '사업 아이템')],
        lines: [
          { label: '작성일', value: [ctx.v('date')] },
          { label: '대표자', value: [ctx.v('ceo')] },
        ],
        org: [ctx.v('company', '회사명')],
      },
      section('h-1', '1. 사업 개요'),
      form('overview', [
        formGroup('', [
          [['회사명', [ctx.v('company')]], ['대표자', [ctx.v('ceo')]]],
          [['사업 아이템', [ctx.v('item')]]],
          [['목표 고객', [ctx.v('target')]]],
          [bodyCell(ctx, '사업 개요', 'summary', 34, '')],
        ]),
      ]),
      section('h-2', '2. 문제와 해결'),
      form('ps', [formGroup('', [[bodyCell(ctx, '고객의 문제', 'problem', 24)], [bodyCell(ctx, '해결 방법', 'solution', 24)]])]),
      section('h-3', '3. 목표 시장'),
      table(
        'market',
        ['구분', '정의', '규모', '전체 시장 대비'],
        [
          ['TAM', '전체 시장', mk(tam, 'tam'), tam > 0 ? `${barText(100)} 100%` : ''],
          ['SAM', '우리가 닿을 수 있는 시장', mk(sam, 'sam'), share(sam, tam)],
          ['SOM', '3년 안에 확보할 목표 시장', mk(som, 'som'), share(som, tam)],
        ],
        { widths: [10, 31, 27, 32], align: ['center', 'left', 'right', 'left'] }
      ),
      section('h-4', '4. 수익 모델'),
      form('revenue', [formGroup('', [[bodyCell(ctx, '', 'revenue', 20)]])]),
      section('h-5', '5. 실행 일정'),
      itemsTable(ctx, 'milestones', 'milestones'),
      section('h-6', '6. 자금 계획'),
      itemsTable(ctx, 'funds', 'funds', {
        extra: [{ label: '구성비', width: 30, align: 'left', value: (r) => share(parseNumber(r.amount) || 0, fundTotal) }],
        foot: [{ label: '합계', at: 1, value: [{ text: formatWon(fundTotal), bold: true }] }],
      }),
      section('h-7', '7. 팀 구성'),
      itemsTable(ctx, 'team', 'team'),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    const tam = numOf(v, 'tam');
    const sam = numOf(v, 'sam');
    const som = numOf(v, 'som');
    if (tam && sam && sam > tam) out.push({ level: 'warning', field: 'sam', message: '유효 시장(SAM)이 전체 시장(TAM)보다 큽니다' });
    if (sam && som && som > sam) out.push({ level: 'warning', field: 'som', message: '목표 시장(SOM)이 유효 시장(SAM)보다 큽니다' });
    return out;
  },
};

/* ══════════════════════════════════════════════
 * 2. 사업제안서
 * ══════════════════════════════════════════════ */

export const proposal: TemplateDef = {
  id: 'proposal',
  name: '사업제안서',
  category: 'biz',
  summary: '제안 배경과 목표, 범위, 추진 일정, 견적, 기대 효과, 제안사 강점, 제안 조건까지 갖춘 고객사 제출용 제안서',
  about: [
    '고객사가 검토 순서대로 읽기 좋은 8개 항목 구성',
    '견적 항목을 넣으면 공급가액, 부가세, 한글 합계 금액을 자동 계산',
    '단계별 추진 일정을 표로 정리',
    '유효기간, 범위 외 작업 같은 제안 조건을 기본 문안으로',
  ],
  risk: 'low',
  fields: [
    F.text('projectName', '제안명', { required: true, group: '제안', placeholder: '고객센터 상담 자동화 구축' }),
    F.text('client', '제안 대상(고객사)', { required: true, group: '제안' }),
    F.date('date', '제출일', { required: true, group: '제안' }),
    F.text('proposer', '제안사', { required: true, group: '제안사' }),
    F.text('proposerCeo', '대표자', { group: '제안사' }),
    F.text('contact', '담당자, 연락처', { group: '제안사', placeholder: '김하늘 팀장, 010-0000-0000' }),
    F.area('background', '제안 배경', { group: '내용', hint: '고객사가 지금 겪는 상황과 과제' }),
    F.area('goals', '제안 목표', { group: '내용', placeholder: '상담 대기 시간 50% 단축\n반복 문의 70% 자동 응답' }),
    F.area('scope', '제안 범위', { required: true, group: '내용', placeholder: '현황 분석과 시나리오 설계\n챗봇 구축과 상담 시스템 연동\n운영 교육' }),
    F.items('schedule', '추진 일정', [col('phase', '단계', 'text', { width: 20, required: true }), col('period', '기간', 'text', { width: 22, align: 'center' }), col('content', '주요 내용', 'text', { width: 58 })], { group: '일정', emptyRows: 4 }),
    F.select('vat', '부가세', VAT_OPTIONS, { group: '견적' }),
    F.items('price', '견적', [col('name', '항목', 'text', { width: 40, required: true }), col('qty', '수량', 'number', { width: 10 }), col('price', '단가', 'money', { width: 20 })], { group: '견적', emptyRows: 4 }),
    F.area('effects', '기대 효과', { group: '효과와 강점' }),
    F.area('strengths', '제안사 강점', { group: '효과와 강점', placeholder: '같은 업종 구축 사례 12건\n전담 PM 배정, 2주 단위 결과 공유' }),
  ],
  build(ctx) {
    const mode = String(ctx.values.vat ?? 'separate');
    const t = totals(ctx.items('price'), 'qty', 'price', mode);
    return [
      {
        id: 'cover',
        type: 'cover',
        title: '사 업 제 안 서',
        sub: [ctx.v('projectName')],
        lines: [
          { label: '제안 대상', value: [ctx.v('client', '고객사'), ...(ctx.has('client') ? [{ text: ' 귀중' }] : [])] },
          { label: '제출일', value: [ctx.v('date')] },
        ],
        org: [ctx.v('proposer', '제안사')],
      },
      section('h-1', '1. 제안 개요'),
      form('meta', [
        formGroup('제안\n정보', [
          [['제안명', [ctx.v('projectName')]]],
          [['제안 대상', [ctx.v('client')]], ['유효기간', [{ text: '제출일로부터 30일' }]]],
        ]),
        formGroup('제안사', [
          [['상호', [ctx.v('proposer')]], ['대표자', [ctx.v('proposerCeo')]]],
          [['담당자', [ctx.v('contact')]]],
        ]),
        formGroup('제안\n내용', [[bodyCell(ctx, '배경', 'background', 30, '')], [bodyCell(ctx, '목표', 'goals', 22)]]),
      ]),
      section('h-3', '2. 제안 범위'),
      listOr(ctx, 'scope', 'scope', true),
      section('h-4', '3. 추진 일정'),
      itemsTable(ctx, 'schedule', 'schedule', { numbered: true }),
      section('h-5', '4. 견적'),
      amountCallout('amount', `제안 금액${mode === 'none' ? '(면세)' : '(부가세 포함)'}`, t.total),
      itemsTable(ctx, 'price', 'price', {
        numbered: true,
        extra: [{ label: '금액', width: 20, value: (r) => { const q = parseNumber(r.qty); const p = parseNumber(r.price); return Number.isFinite(p) ? formatNumber((Number.isFinite(q) ? q : 1) * p) : ''; } }],
        foot: totalsFoot(t, mode),
      }),
      section('h-6', '5. 기대 효과와 제안사 강점'),
      form('effects', [formGroup('', [[bodyCell(ctx, '기대 효과', 'effects', 24)], [bodyCell(ctx, '제안사 강점', 'strengths', 24)]])]),
      section('h-8', '6. 제안 조건'),
      circled(ctx, 'terms', [
        '이 제안의 유효기간은 제출일로부터 30일로 한다.',
        '제안 범위에 없는 작업이나 요구사항 변경은 별도로 협의하여 정한다.',
        '추진 일정은 착수일과 고객사 자료 제공 시점에 따라 조정될 수 있다.',
        '세부 조건은 계약 체결 시 계약서로 확정한다.',
      ]),
      signature(ctx, 'date', [{ title: '제안사', self: true, lines: [['상호', 'proposer'], ['대표자', 'proposerCeo']] }]),
    ];
  },
};

/* ══════════════════════════════════════════════
 * 3. 프로젝트 헌장
 * ══════════════════════════════════════════════ */

export const projectCharter: TemplateDef = {
  id: 'project-charter',
  retired: true,
  name: '프로젝트 헌장',
  category: 'biz',
  summary: '배경, 목표, 포함과 제외 범위, 성공 기준, 예산, 마일스톤, 이해관계자, PM 권한을 승인받는 착수 문서',
  about: [
    '기간을 넣으면 총 일수, 예산을 넣으면 한글 금액까지 표기',
    '포함 범위와 제외 범위를 나란히 적어 범위 분쟁을 막아요',
    'PM 권한과 변경 보고 기준을 기본 문안으로 포함',
    '스폰서 서명란과 결재란이 있어 착수 승인에 바로 씁니다',
  ],
  risk: 'low',
  fields: [
    F.text('name', '프로젝트명', { required: true, group: '개요' }),
    F.text('sponsor', '스폰서', { group: '개요', placeholder: '대표이사' }),
    F.text('pm', 'PM', { required: true, group: '개요' }),
    F.date('start', '시작일', { group: '개요' }),
    F.date('end', '종료일', { group: '개요' }),
    F.money('budget', '예산', { group: '개요' }),
    F.area('background', '배경', { group: '목표', hint: '왜 지금 이 프로젝트를 하는지' }),
    F.area('objectives', '목표', { required: true, group: '목표', placeholder: '3월 말까지 신규 홈페이지 오픈\n문의 전환율 2%에서 4%로' }),
    F.area('inScope', '포함 범위', { group: '범위' }),
    F.area('outScope', '제외 범위', { group: '범위' }),
    F.area('criteria', '성공 기준', { group: '범위', placeholder: '기한 내 오픈\n예산 10% 이내 집행\n주요 페이지 로딩 2초 이내' }),
    F.items('milestones', '마일스톤', [col('milestone', '마일스톤', 'text', { width: 50, required: true }), col('date', '목표일', 'date', { width: 25 }), col('owner', '책임', 'text', { width: 25, align: 'center' })], { group: '일정', emptyRows: 4 }),
    F.items('stakeholders', '이해관계자', [col('name', '이름, 부서', 'text', { width: 26, required: true }), col('role', '역할', 'text', { width: 24 }), col('interest', '관심사와 소통 방법', 'text', { width: 50 })], { group: '이해관계자', emptyRows: 3 }),
    F.date('approveDate', '승인일', { group: '승인' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const days = daysBetween(String(v.start ?? ''), String(v.end ?? ''));
    const budget = numOf(v, 'budget');
    const bullet = (field: string, ph: string): Inline[] =>
      ctx.has(field) ? splitLines(ctx.s(field)).map((t, i) => ({ text: `${i ? '\n' : ''}• ${t}`, field })) : [ctx.v(field, ph)];
    return [
      approval(['PM', '스폰서', '대표']),
      title('프로젝트 헌장'),
      kvRows('overview', [
        ['프로젝트명', [ctx.v('name')]],
        ['스폰서', [ctx.v('sponsor')]],
        ['PM', [ctx.v('pm')]],
        ['기간', Number.isFinite(days) && days >= 0 ? [{ text: `${formatDateKo(String(v.start))} ~ ${formatDateKo(String(v.end))} (${days + 1}일)`, field: 'start' }] : ctx.t('{{start|시작일}} ~ {{end|종료일}}')],
        ['예산', budget > 0 ? [{ text: amountInWords(budget), field: 'budget' }] : [ctx.v('budget')]],
      ], 1),
      section('h-1', '1. 배경'),
      textOf(ctx, 'background', 'background'),
      section('h-2', '2. 목표'),
      listOr(ctx, 'objectives', 'objectives', true),
      section('h-3', '3. 범위'),
      table('scope', ['포함 범위', '제외 범위'], [[bullet('inScope', '포함 범위'), bullet('outScope', '제외 범위')]], { widths: [50, 50] }),
      section('h-4', '4. 성공 기준'),
      listOr(ctx, 'criteria', 'criteria'),
      section('h-5', '5. 주요 마일스톤'),
      itemsTable(ctx, 'milestones', 'milestones', { numbered: true }),
      section('h-6', '6. 이해관계자'),
      itemsTable(ctx, 'stakeholders', 'stakeholders'),
      section('h-7', '7. PM의 권한'),
      circled(ctx, 'authority', [
        'PM은 승인된 범위, 일정, 예산 안에서 프로젝트를 운영하고 작업을 배정한다.',
        '예산의 10% 이내 항목 조정은 PM이 결정하고 스폰서에게 보고한다.',
        '범위, 종료일, 예산 총액을 바꾸려면 변경 요청서를 작성하여 스폰서의 승인을 받는다.',
        'PM은 격주로 진행 상황과 주요 위험을 스폰서에게 보고한다.',
      ]),
      section('h-8', '8. 승인'),
      para(ctx, 'approve', '위 내용으로 프로젝트 착수를 승인한다.'),
      signature(ctx, 'approveDate', [
        { title: '스폰서', lines: [['성명', 'sponsor']] },
        { title: 'PM', lines: [['성명', 'pm']] },
      ]),
    ];
  },
  validate(v) {
    const d = daysBetween(String(v.start ?? ''), String(v.end ?? ''));
    return Number.isFinite(d) && d < 0 ? [{ level: 'error', field: 'end', message: '종료일이 시작일보다 앞섭니다' }] : [];
  },
};

/* ══════════════════════════════════════════════
 * 4. 프로젝트 실행계획서
 * ══════════════════════════════════════════════ */

const spanDays = (r: ItemRow) => {
  const d = daysBetween(String(r.start ?? ''), String(r.end ?? ''));
  return Number.isFinite(d) && d >= 0 ? d + 1 : NaN;
};

export const projectPlan: TemplateDef = {
  id: 'project-plan',
  name: '프로젝트 실행계획서',
  category: 'biz',
  summary: '단계와 작업, 담당, 시작일, 종료일로 WBS를 짜면 작업 기간, 단계별 일정, 담당자별 업무량을 자동으로 정리',
  about: [
    '작업마다 기간(일)을 계산하고 전체 기간을 자동으로 잡아요',
    '단계별 시작, 종료일과 작업 수를 따로 요약',
    '담당자별 작업 수와 총 작업일을 보여 줘 쏠림을 확인',
    '종료일이 시작일보다 빠른 작업을 알려 줍니다',
  ],
  risk: 'low',
  fields: [
    F.text('name', '프로젝트명', { required: true, group: '개요' }),
    F.text('pm', 'PM', { group: '개요' }),
    F.date('date', '작성일', { group: '개요' }),
    F.area('goal', '프로젝트 목표', { group: '개요' }),
    F.items(
      'tasks',
      'WBS',
      [
        col('phase', '단계', 'text', { width: 14, align: 'center' }),
        col('task', '작업', 'text', { width: 28, required: true }),
        col('owner', '담당', 'text', { width: 12, align: 'center' }),
        col('start', '시작일', 'date', { width: 17 }),
        col('end', '종료일', 'date', { width: 17 }),
        col('output', '산출물', 'text', { width: 16 }),
      ],
      { required: true, group: '작업', emptyRows: 6 }
    ),
  ],
  build(ctx) {
    const rows = ctx.items('tasks');
    const iso = (s: string) => trim(s);
    const starts = rows.map((r) => iso(r.start)).filter(Boolean).sort();
    const ends = rows.map((r) => iso(r.end)).filter(Boolean).sort();
    const first = starts[0];
    const last = ends.at(-1);
    const whole = first && last ? daysBetween(first, last) + 1 : NaN;

    const owners = new Map<string, { n: number; d: number; t: string[] }>();
    for (const r of rows) {
      const k = trim(r.owner) || '미지정';
      const cur = owners.get(k) ?? { n: 0, d: 0, t: [] };
      cur.n += 1;
      cur.t.push(trim(r.task));
      const d = spanDays(r);
      if (Number.isFinite(d)) cur.d += d;
      owners.set(k, cur);
    }
    return [
      title('프로젝트 실행계획서'),
      form('meta', [
        formGroup('', [
          [['프로젝트명', [ctx.v('name')]]],
          [['PM', [ctx.v('pm')]], ['작성일', [ctx.v('date')]]],
          [['전체 기간', Number.isFinite(whole) ? [{ text: `${formatDateKo(first)} ~ ${formatDateKo(last)} (${whole}일)`, bold: true }] : [{ text: '[자동 계산]', placeholder: true }]]],
          [bodyCell(ctx, '목표', 'goal', 20, '')],
        ]),
      ]),
      section('h-2', '1. 작업 분류(WBS)'),
      itemsTable(ctx, 'tasks', 'tasks', { merge: 1, extra: [{ label: '기간', width: 10, align: 'center', value: (r) => { const d = spanDays(r as ItemRow); return Number.isFinite(d) ? `${d}일` : ''; } }] }),
      section('h-3', '2. 추진 일정'),
      ganttGrid('gantt', rows.map((r) => ({ group: trim(r.phase) || '기타', name: trim(r.task), start: trim(r.start), end: trim(r.end) })), 'tasks'),
      section('h-4', '3. 담당자별 업무량'),
      table(
        'owners',
        ['담당', '맡은 작업', '작업 수', '총 작업일'],
        owners.size ? [...owners.entries()].sort((a, b) => b[1].d - a[1].d).map(([k, o]) => [k, o.t.join('\n'), `${o.n}개`, `${o.d}일`]) : Array.from({ length: 3 }, () => ['', '', '', '']),
        { widths: [18, 46, 18, 18], align: ['center', 'left', 'center', 'center'] }
      ),
      note(ctx, 'owners-note', '※ 총 작업일은 작업 기간을 더한 값으로, 작업이 겹치면 실제 투입일보다 클 수 있다.'),
      section('h-5', '4. 운영 방식'),
      circled(ctx, 'ops', [
        '매주 정해진 요일에 진행 회의를 열어 지난주 실적, 이번 주 계획, 이슈를 공유한다.',
        '일정이 3일 이상 늦어질 것으로 보이면 담당자는 즉시 PM에게 알리고 만회 계획을 낸다.',
        '범위나 일정을 바꾸는 요청은 변경 요청서로 받아 PM이 영향을 검토한 뒤 승인한다.',
      ]),
    ];
  },
  validate(v) {
    return rowsOf(v, 'tasks').flatMap((r, i): Issue[] => {
      const d = daysBetween(String(r.start ?? ''), String(r.end ?? ''));
      return Number.isFinite(d) && d < 0 ? [{ level: 'error', field: 'tasks', message: `${i + 1}행: 종료일이 시작일보다 빠릅니다` }] : [];
    });
  },
};

/* ══════════════════════════════════════════════
 * 5. 위험관리대장
 * ══════════════════════════════════════════════ */

const grade = (score: number) => (score >= 15 ? '높음' : score >= 8 ? '중간' : score > 0 ? '낮음' : '');
const scoreOf = (r: ItemRow) => {
  const p = parseNumber(r.p);
  const i = parseNumber(r.i);
  return Number.isFinite(p) && Number.isFinite(i) ? p * i : 0;
};

export const riskRegister: TemplateDef = {
  id: 'risk-register',
  retired: true,
  name: '위험관리대장',
  category: 'biz',
  summary: '발생 가능성과 영향도(1~5)를 곱해 위험 점수와 등급을 매기고, 평가 기준표와 등급별 현황, 대응 원칙까지 갖춘 대장',
  about: [
    '가능성 × 영향도로 점수(1~25)와 높음, 중간, 낮음 등급을 자동 산정',
    '평가 기준표를 함께 실어 누가 평가해도 같은 잣대를 써요',
    '등급별 건수를 모아 한눈에 보여 줍니다',
    '점수가 1~5 범위를 벗어나면 알려 줘요',
  ],
  risk: 'low',
  fields: [
    F.text('project', '프로젝트, 업무명', { required: true, group: '개요' }),
    F.text('owner', '관리 책임자', { group: '개요' }),
    F.date('date', '작성일', { group: '개요' }),
    F.items(
      'risks',
      '위험',
      [
        col('risk', '위험 내용', 'text', { width: 28, required: true }),
        col('p', '가능성', 'number', { width: 8, align: 'center' }),
        col('i', '영향도', 'number', { width: 8, align: 'center' }),
        col('action', '대응 방안', 'text', { width: 28 }),
        col('owner', '담당', 'text', { width: 10, align: 'center' }),
      ],
      { required: true, group: '위험', emptyRows: 5, hint: '가능성과 영향도는 1~5' }
    ),
  ],
  build(ctx) {
    const rows = ctx.items('risks');
    const counts = { 높음: 0, 중간: 0, 낮음: 0 } as Record<string, number>;
    rows.forEach((r) => {
      const g = grade(scoreOf(r));
      if (g) counts[g] += 1;
    });
    return [
      title('위험관리대장'),
      kv(ctx, 'meta', [
        ['프로젝트', 'project'],
        ['관리 책임자', 'owner'],
        ['작성일', 'date'],
      ]),
      section('h-1', '1. 평가 기준'),
      table(
        'scale',
        ['점수', '발생 가능성', '영향도'],
        [
          ['5', '거의 확실(90% 이상)', '목표 달성 불가, 큰 재무 손실'],
          ['4', '높음(60~90%)', '주요 일정, 예산에 큰 차질'],
          ['3', '보통(30~60%)', '일정, 예산에 일부 차질'],
          ['2', '낮음(10~30%)', '작은 차질, 내부에서 흡수 가능'],
          ['1', '희박(10% 미만)', '영향 거의 없음'],
        ],
        { widths: [12, 40, 48], align: ['center', 'left', 'left'] }
      ),
      note(ctx, 'scale-note', '※ 위험 점수 = 가능성 × 영향도. 15점 이상 높음, 8~14점 중간, 7점 이하 낮음.'),
      section('h-2', '2. 위험 목록'),
      itemsTable(ctx, 'risks', 'risks', {
        numbered: true,
        extra: [
          { label: '점수', width: 7, align: 'center', value: (r) => { const s = scoreOf(r as ItemRow); return s ? String(s) : ''; } },
          { label: '등급', width: 8, align: 'center', value: (r) => grade(scoreOf(r as ItemRow)) },
        ],
      }),
      section('h-3', '3. 등급별 현황'),
      table('summary', ['등급', '건수', '대응 원칙'], [
        ['높음', `${counts['높음']}건`, '즉시 대응 계획을 세우고 매주 점검한다'],
        ['중간', `${counts['중간']}건`, '대응 방안과 담당자를 정하고 매월 점검한다'],
        ['낮음', `${counts['낮음']}건`, '목록에 두고 변화가 있는지 지켜본다'],
      ], { widths: [14, 14, 72], align: ['center', 'center', 'left'] }),
      section('h-4', '4. 관리 원칙'),
      circled(ctx, 'rules', [
        '위험 담당자는 대응 방안의 진행 상황을 정기 회의에서 보고한다.',
        '새로운 위험이 생기거나 점수가 바뀌면 이 대장을 즉시 고친다.',
        '위험이 실제로 발생하면 이슈로 전환하여 따로 관리한다.',
      ]),
    ];
  },
  validate(v) {
    return rowsOf(v, 'risks').flatMap((r, i): Issue[] => {
      const bad = ['p', 'i'].some((k) => {
        const n = parseNumber(r[k]);
        return Number.isFinite(n) && (n < 1 || n > 5);
      });
      return bad ? [{ level: 'error', field: 'risks', message: `${i + 1}행: 가능성과 영향도는 1~5로 적어 주세요` }] : [];
    });
  },
};

export const BIZ = [businessPlan, proposal, projectCharter, projectPlan, riskRegister];

/* ── 예시 값 ──────────────────────────────────── */

export const BIZ_SAMPLES: Record<string, Values> = {
  'business-plan': {
    company: '새벽솔루션', ceo: '박서준', item: '소상공인을 위한 문서 자동 작성 서비스', date: '2026-12-22',
    summary: '직원 5~50명 규모 사업자가 계약서, 견적서, 규정을 몇 분 만에 만들 수 있는 웹 서비스입니다. 항목을 채우면 법정 서식에 맞는 문서가 완성되고, 최저임금이나 부가세 같은 기준을 자동으로 검사합니다. 문서 1건 단위 이용권으로 판매합니다.',
    problem: '문서를 매번 처음부터 만들거나 인터넷 서식을 고쳐 쓴다\n법적 요건을 몰라 분쟁과 과태료가 생긴다',
    solution: '항목만 채우면 법정 서식에 맞는 문서가 완성된다\n최저임금, 부가세, 기간 같은 오류를 자동으로 잡는다',
    target: '직원 5~50명 규모 국내 사업자', tam: '420000000000', sam: '96000000000', som: '4800000000',
    revenue: '문서 1건 2,500원 이용권\n5건, 20건 묶음 할인\n기업용 월 구독(2027년 하반기)',
    milestones: [
      { when: '2027년 1분기', goal: '정식 출시, 양식 35종', kpi: '가입 3,000명' },
      { when: '2027년 2분기', goal: '세무, 노무 양식 확장', kpi: '유료 전환 8%' },
      { when: '2027년 하반기', goal: '기업용 구독 출시', kpi: '기업 고객 100곳' },
    ],
    funds: [{ use: '개발 인건비', amount: '180000000' }, { use: '마케팅', amount: '60000000' }, { use: '서버, 운영', amount: '24000000' }, { use: '법률 검토', amount: '16000000' }],
    team: [
      { name: '박서준', role: '대표, 사업 총괄', career: 'B2B SaaS 영업 8년' },
      { name: '이도윤', role: 'CTO', career: '문서 처리 엔진 개발 6년' },
      { name: '최유나', role: '디자인 리드', career: '전자계약 서비스 UX 5년' },
    ],
  },
  proposal: {
    projectName: '고객센터 상담 자동화 구축', client: '한빛디자인', date: '2026-12-22',
    proposer: '새벽솔루션', proposerCeo: '박서준', contact: '김하늘 팀장, 010-0000-0000',
    background: '한빛디자인 고객센터는 월 4,000건의 문의 중 60%가 배송, 교환 같은 반복 문의입니다. 상담 인력이 반복 문의에 묶여 복잡한 문의의 대기 시간이 길어지고 있습니다.',
    goals: '반복 문의 70% 자동 응답\n상담 대기 시간 50% 단축\n상담 이력 통합 관리',
    scope: '문의 유형 분석과 응답 시나리오 설계\n챗봇 구축과 기존 상담 시스템 연동\n상담원 교육과 1개월 안정화 지원',
    schedule: [
      { phase: '분석', period: '1~2주', content: '문의 데이터 분석, 자동화 대상 선정' },
      { phase: '설계', period: '3~4주', content: '응답 시나리오와 연동 방식 설계' },
      { phase: '구축', period: '5~9주', content: '챗봇 개발, 상담 시스템 연동, 테스트' },
      { phase: '안정화', period: '10~13주', content: '오픈, 응답 품질 개선, 교육' },
    ],
    price: [{ name: '분석, 설계', qty: '1', price: '6000000' }, { name: '챗봇 구축, 연동', qty: '1', price: '14000000' }, { name: '안정화 지원(월)', qty: '1', price: '2000000' }],
    effects: '상담원 1인당 처리 건수 1.8배\n야간, 주말 문의 즉시 응답',
    strengths: '같은 업종 구축 사례 12건\n전담 PM 배정, 2주 단위 결과 공유',
  },
  'project-charter': {
    name: '브랜드 홈페이지 개편', sponsor: '대표이사 박서준', pm: '김하늘', start: '2027-01-05', end: '2027-03-31', budget: '30000000',
    background: '현재 홈페이지는 2021년에 만들어 모바일 환경과 맞지 않고, 문의 전환율이 업계 평균의 절반 수준입니다.',
    objectives: '3월 말까지 신규 홈페이지 오픈\n문의 전환율 2%에서 4%로 개선\n관리자가 직접 콘텐츠를 고칠 수 있는 구조',
    inScope: '정보 구조와 디자인 개편\n반응형 퍼블리싱\n문의 폼과 CRM 연동',
    outScope: '쇼핑몰 기능\n다국어 페이지\n기존 블로그 글 이전',
    criteria: '3월 31일 이전 오픈\n예산 10% 이내 집행\n모바일 주요 페이지 로딩 2초 이내',
    milestones: [
      { milestone: '요구사항 확정', date: '2027-01-16', owner: '김하늘' },
      { milestone: '디자인 시안 승인', date: '2027-02-06', owner: '최유나' },
      { milestone: '개발 완료, 테스트', date: '2027-03-20', owner: '이도윤' },
      { milestone: '오픈', date: '2027-03-31', owner: '김하늘' },
    ],
    stakeholders: [
      { name: '박서준(대표)', role: '스폰서', interest: '예산과 오픈 일정, 격주 보고' },
      { name: '영업팀', role: '주요 사용자', interest: '문의 전환, 주간 회의 참석' },
      { name: '외주 디자인사', role: '디자인 수행', interest: '시안 일정, 메신저 채널' },
    ],
    approveDate: '2026-12-28',
  },
  'project-plan': {
    name: '브랜드 홈페이지 개편', pm: '김하늘', date: '2026-12-22',
    goal: '3월 말까지 모바일 중심의 새 홈페이지를 오픈하고 문의 전환율을 두 배로 올린다.',
    tasks: [
      { phase: '기획', task: '요구사항 정리', owner: '김하늘', start: '2027-01-05', end: '2027-01-16', output: '요구사항 정의서' },
      { phase: '기획', task: '정보 구조 설계', owner: '김하늘', start: '2027-01-12', end: '2027-01-23', output: '사이트맵' },
      { phase: '디자인', task: 'UI 디자인', owner: '최유나', start: '2027-01-19', end: '2027-02-06', output: '디자인 시안' },
      { phase: '개발', task: '퍼블리싱', owner: '이도윤', start: '2027-02-09', end: '2027-03-06', output: '화면 소스' },
      { phase: '개발', task: '문의 폼, CRM 연동', owner: '한지후', start: '2027-02-23', end: '2027-03-13', output: '연동 모듈' },
      { phase: '오픈', task: '통합 테스트와 오픈', owner: '이도윤', start: '2027-03-16', end: '2027-03-31', output: '테스트 결과서' },
    ],
  },
  'risk-register': {
    project: '브랜드 홈페이지 개편', owner: '김하늘', date: '2026-12-22',
    risks: [
      { risk: '고객 피드백 지연으로 시안 확정 늦어짐', p: '4', i: '3', action: '주 1회 정기 리뷰, 회신 기한 명시', owner: '김하늘' },
      { risk: '핵심 개발자 이탈', p: '2', i: '5', action: '코드 리뷰와 문서화로 대체 인력 확보', owner: '이도윤' },
      { risk: 'CRM 연동 사양 변경', p: '3', i: '4', action: '연동 사양 조기 확정, 변경 요청 절차 운영', owner: '한지후' },
      { risk: '호스팅 장애', p: '1', i: '4', action: '이중화 구성과 장애 알림 설정', owner: '이도윤' },
    ],
  },
};
