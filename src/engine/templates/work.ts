import type { Inline, Issue, ItemRow, TemplateDef, Values } from '../types';
import { barText } from '../diagram';
import { daysBetween, formatDateKo, formatNumber, formatWon, parseNumber } from '../format';
import {
  F,
  approval,
  bodyCell,
  col,
  form,
  formGroup,
  itemsTable,
  kvRows,
  note,
  numOf,
  para,
  section,
  signature,
  splitLines,
  sumCol,
  textOf,
  title,
} from './kit';

const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => String(x ?? '').trim()));
const trim = (s: unknown) => String(s ?? '').trim();
type Ctx = Parameters<TemplateDef['build']>[0];
const label = (ctx: Ctx, id: string): Inline[] => [ctx.v(id)];

/* ══════════════════════════════════════════════
 * 1. 외근 보고서
 * ══════════════════════════════════════════════ */

export const fieldWork: TemplateDef = {
  id: 'field-work',
  retired: true,
  name: '외근 보고서',
  category: 'work',
  summary: '외근 시간, 방문처별 만난 사람과 목적, 결과, 후속 조치, 교통비까지 한 장에 정리하는 보고서',
  about: [
    '방문처마다 시각, 만난 사람, 목적, 결과를 표로',
    '후속 조치에 담당과 기한을 붙여 놓치지 않게',
    '교통 수단과 경비를 함께 적어 정산까지 한 번에',
    '외근 시간이 거꾸로 들어가면 알려 줘요',
  ],
  risk: 'low',
  fields: [
    F.text('name', '성명', { required: true, group: '기본 정보' }),
    F.text('dept', '소속', { group: '기본 정보' }),
    F.date('date', '외근일', { required: true, group: '기본 정보' }),
    F.text('timeFrom', '출발 시각', { group: '기본 정보', placeholder: '10:00' }),
    F.text('timeTo', '복귀 시각', { group: '기본 정보', placeholder: '16:30' }),
    F.items(
      'visits',
      '방문 내역',
      [
        col('time', '시각', 'text', { width: 11, align: 'center' }),
        col('place', '방문처', 'text', { width: 20, required: true }),
        col('person', '만난 사람', 'text', { width: 16 }),
        col('purpose', '목적', 'text', { width: 22 }),
        col('result', '결과', 'text', { width: 31 }),
      ],
      { required: true, group: '방문', emptyRows: 3 }
    ),
    F.area('summary', '종합 의견', { group: '결과', placeholder: '신규 계약 가능성 높음, 다음 주 견적 제출' }),
    F.items('followUps', '후속 조치', [col('task', '할 일', 'text', { width: 56, required: true }), col('owner', '담당', 'text', { width: 18, align: 'center' }), col('due', '기한', 'date', { width: 26 })], { group: '결과', emptyRows: 2 }),
    F.text('transport', '교통 수단', { group: '경비', placeholder: '대중교통' }),
    F.money('expense', '교통비, 경비', { group: '경비' }),
  ],
  build(ctx) {
    return [
      approval(['보고자', '팀장']),
      title('외 근 보 고 서'),
      kvRows('meta', [
        ['성명', label(ctx, 'name')],
        ['소속', label(ctx, 'dept')],
        ['외근일', label(ctx, 'date')],
        ['외근 시간', ctx.t('{{timeFrom|출발}} ~ {{timeTo|복귀}}')],
      ]),
      section('h-1', '1. 방문 내역'),
      itemsTable(ctx, 'visits', 'visits', { numbered: true }),
      section('h-2', '2. 종합 의견'),
      textOf(ctx, 'summary', 'summary'),
      section('h-3', '3. 후속 조치'),
      itemsTable(ctx, 'followUps', 'followUps', { numbered: true }),
      section('h-4', '4. 경비'),
      kvRows('cost', [
        ['교통 수단', label(ctx, 'transport')],
        ['금액', label(ctx, 'expense')],
      ]),
      note(ctx, 'cost-note', '※ 경비는 영수증을 첨부하여 경비 지출 규정에 따라 정산합니다.'),
    ];
  },
  validate(v) {
    const a = trim(v.timeFrom);
    const b = trim(v.timeTo);
    return /^\d{1,2}:\d{2}$/.test(a) && /^\d{1,2}:\d{2}$/.test(b) && a.padStart(5, '0') > b.padStart(5, '0')
      ? [{ level: 'warning', field: 'timeTo', message: '복귀 시각이 출발 시각보다 빠릅니다' }]
      : [];
  },
};

/* ══════════════════════════════════════════════
 * 2. 출장 보고서
 * ══════════════════════════════════════════════ */

export const businessTrip: TemplateDef = {
  id: 'business-trip',
  name: '출장 보고서',
  category: 'work',
  summary: '출장 목적, 날짜별 일정, 성과, 특이사항과 건의, 항목별 경비 정산과 가지급금 차액까지 담은 보고서',
  about: [
    '출장 기간을 넣으면 "2박 3일"처럼 자동 표기',
    '경비 항목을 넣으면 합계와 가지급금 대비 추가 지급, 반납액 계산',
    '날짜별 일정표와 성과, 건의 사항을 나눠 정리',
    '종료일이 시작일보다 빠르면 알려 줘요',
  ],
  risk: 'low',
  fields: [
    F.text('name', '출장자', { required: true, group: '기본 정보' }),
    F.text('dept', '소속', { group: '기본 정보' }),
    F.text('companions', '동행자', { group: '기본 정보', placeholder: '없음' }),
    F.text('dest', '출장지', { required: true, group: '기본 정보' }),
    F.date('start', '출발일', { required: true, group: '기본 정보' }),
    F.date('end', '복귀일', { required: true, group: '기본 정보' }),
    F.area('purpose', '출장 목적', { required: true, group: '내용' }),
    F.items('schedule', '일정', [col('date', '날짜', 'date', { width: 22, required: true }), col('place', '장소', 'text', { width: 24 }), col('content', '내용', 'text', { width: 54 })], { group: '내용', emptyRows: 3 }),
    F.area('results', '출장 성과', { required: true, group: '내용' }),
    F.area('remarks', '특이사항, 건의', { group: '내용' }),
    F.items('costs', '경비', [col('item', '항목', 'text', { width: 30, required: true }), col('detail', '내역', 'text', { width: 42 }), col('amount', '금액', 'money', { width: 28 })], { group: '경비', emptyRows: 4 }),
    F.date('reportDate', '보고일', { group: '기본 정보' }),
    F.money('advance', '가지급금', { group: '경비', hint: '받지 않았으면 비워 두세요' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const d = daysBetween(String(v.start ?? ''), String(v.end ?? ''));
    const total = sumCol(ctx.items('costs'), 'amount');
    const advance = numOf(v, 'advance');
    const period: Inline[] =
      Number.isFinite(d) && d >= 0
        ? [{ text: `${formatDateKo(String(v.start))} ~ ${formatDateKo(String(v.end))} (${d === 0 ? '당일' : `${d}박 ${d + 1}일`})`, field: 'start' }]
        : ctx.t('{{start|출발일}} ~ {{end|복귀일}}');
    const foot = [{ label: '합계', value: [{ text: formatWon(total), bold: true }] as Inline[] }];
    if (advance > 0) {
      foot.push({ label: '가지급금', value: [{ text: formatWon(advance) }] });
      foot.push({ label: total >= advance ? '추가 지급액' : '반납액', value: [{ text: formatWon(Math.abs(total - advance)), bold: true }] });
    }
    return [
      approval(['출장자', '팀장', '대표']),
      title('출 장 보 고 서'),
      form('meta', [
        formGroup('', [
          [['출장자', label(ctx, 'name')], ['소속', label(ctx, 'dept')]],
          [['출장지', label(ctx, 'dest')], ['동행자', label(ctx, 'companions')]],
          [['출장 기간', period]],
          [bodyCell(ctx, '출장 목적', 'purpose', 16)],
        ]),
      ]),
      section('h-2', '1. 일정'),
      itemsTable(ctx, 'schedule', 'schedule'),
      section('h-3', '2. 출장 결과'),
      form('result', [formGroup('', [[bodyCell(ctx, '성과', 'results', 30, '1.')], ...(ctx.has('remarks') ? [[bodyCell(ctx, '특이사항\n건의', 'remarks', 20)]] : [])])]),
      section('h-5', '3. 경비 정산'),
      itemsTable(ctx, 'costs', 'costs', { numbered: true, foot }),
      note(ctx, 'cost-note', '※ 영수증, 탑승권 등 증빙을 첨부하며, 여비는 출장 및 여비 규정의 기준에 따라 정산합니다.'),
      para(ctx, 'close', '위와 같이 출장 결과를 보고합니다.', 'center'),
      signature(ctx, ctx.has('reportDate') ? 'reportDate' : null, [{ title: '출장자', lines: [['소속', 'dept'], ['성명', 'name']] }]),
    ];
  },
  validate(v) {
    const d = daysBetween(String(v.start ?? ''), String(v.end ?? ''));
    return Number.isFinite(d) && d < 0 ? [{ level: 'error', field: 'end', message: '복귀일이 출발일보다 빠릅니다' }] : [];
  },
};

/* ══════════════════════════════════════════════
 * 3. 회의록
 * ══════════════════════════════════════════════ */

const countPeople = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).length;

export const meetingMinutes: TemplateDef = {
  id: 'meeting-minutes',
  name: '회의록',
  category: 'work',
  summary: '회의 정보와 참석자 수, 안건, 논의 내용, 결정 사항, 담당과 기한이 있는 실행 항목, 다음 회의까지 기록',
  about: [
    '참석자를 쉼표로 적으면 인원을 자동으로 세요',
    '논의와 결정을 나눠 적어 나중에 결정만 빠르게 찾습니다',
    '실행 항목마다 담당과 기한을 표로 정리',
    '담당이 빠진 실행 항목을 알려 줘요',
  ],
  risk: 'low',
  layout: 'form',
  fields: [
    F.text('titleText', '회의명', { required: true, group: '회의 정보' }),
    F.text('when', '일시', { required: true, group: '회의 정보', placeholder: '2026-12-22 10:00 ~ 11:00' }),
    F.text('where', '장소', { group: '회의 정보', placeholder: '3층 회의실, 화상' }),
    F.text('host', '주관', { group: '회의 정보' }),
    F.text('attendees', '참석자', { required: true, group: '회의 정보', placeholder: '박서준, 이도윤, 김하늘' }),
    F.text('absent', '불참자', { group: '회의 정보' }),
    F.text('writer', '작성자', { group: '회의 정보' }),
    F.select('approvalBox', '결재란', [['yes', '넣기'], ['no', '빼기']], { group: '회의 정보' }),
    F.area('agenda', '안건', { required: true, group: '내용' }),
    F.area('discussion', '논의 내용', { group: '내용' }),
    F.area('decisions', '결정 사항', { group: '내용' }),
    F.items('actions', '실행 항목', [col('task', '실행 항목', 'text', { width: 56, required: true }), col('owner', '담당', 'text', { width: 18, align: 'center' }), col('due', '기한', 'date', { width: 26 })], { group: '실행', emptyRows: 3 }),
    F.text('nextMeeting', '다음 회의', { group: '실행', placeholder: '2027-01-05 10:00, 같은 장소' }),
  ],
  build(ctx) {
    const n = countPeople(ctx.s('attendees'));
    return [
      ...(ctx.values.approvalBox === 'no' ? [] : [approval(['작성', '검토', '승인'])]),
      title('회 의 록'),
      form('meta', [
        formGroup('', [
          [['회의명', label(ctx, 'titleText')]],
          [['일시', label(ctx, 'when')]],
          [['장소', label(ctx, 'where')], ['주관', label(ctx, 'host')]],
          [['참석자', n ? [{ text: `${ctx.s('attendees')} (${n}명)`, field: 'attendees' }] : label(ctx, 'attendees')]],
          [['작성자', label(ctx, 'writer')], ['불참자', ctx.has('absent') ? label(ctx, 'absent') : [{ text: '없음' }]]],
          [bodyCell(ctx, '안건', 'agenda', 20, '1.')],
          [bodyCell(ctx, '논의 내용', 'discussion', 38)],
          [bodyCell(ctx, '결정 사항', 'decisions', 26, '1.')],
        ]),
      ]),
      itemsTable(ctx, 'actions', 'actions', { numbered: true }),
      form('next', [formGroup('', [[['다음 회의', label(ctx, 'nextMeeting')]]])]),
      note(ctx, 'confirm', '※ 회의록 내용에 이견이 있으면 배포 후 2영업일 안에 작성자에게 알려 주세요.'),
    ];
  },
  validate(v) {
    return rowsOf(v, 'actions').flatMap((r, i): Issue[] => (trim(r.task) && !trim(r.owner) ? [{ level: 'warning', field: 'actions', message: `실행 항목 ${i + 1}: 담당이 비어 있어요` }] : []));
  },
};

/* ══════════════════════════════════════════════
 * 4. 주간/월간 업무보고서
 * ══════════════════════════════════════════════ */

export const weeklyReport: TemplateDef = {
  id: 'weekly-monthly',
  name: '업무보고서(주간, 월간)',
  category: 'work',
  summary: '핵심 요약, 진척 현황, 업무별 실적과 다음 계획, 이슈 대응까지 정리하는 정기 보고서',
  about: [
    '맨 위 표에 핵심 요약과 진척 현황(완료 건수, 평균 진척, 지연 위험)을 모아 보여 줘요',
    '업무마다 진척률을 막대로 그려 한눈에 비교할 수 있어요',
    '요약을 비워 두면 실적에서 자동으로 만들어요',
    '이슈는 영향, 대응, 상태로 나눠 표로 정리',
    '주간, 월간을 고르면 제목과 항목 이름이 맞춰 바뀌어요',
    '진척률이 0~100을 벗어나거나 계획 기한이 지났으면 알려 줍니다',
  ],
  risk: 'low',
  fields: [
    F.select('kind', '보고 주기', [['weekly', '주간'], ['monthly', '월간']], { group: '기본 정보' }),
    F.text('name', '작성자', { required: true, group: '기본 정보' }),
    F.text('dept', '소속', { group: '기본 정보' }),
    F.text('period', '보고 기간', { required: true, group: '기본 정보', placeholder: '2026년 12월 3주차' }),
    F.date('reportDate', '작성일', { group: '기본 정보' }),
    F.area('summary', '핵심 요약', { group: '요약', placeholder: '결제 연동 완료, 다음 주 출시 준비\n양식 개선 60% 진행', hint: '줄마다 하나씩, 3줄 이내 권장. 비우면 실적에서 자동으로 만들어요' }),
    F.items('done', '실적', [col('task', '업무', 'text', { width: 28, required: true }), col('result', '결과', 'text', { width: 52 }), col('progress', '진척(%)', 'number', { width: 12, align: 'center' })], { required: true, group: '실적', emptyRows: 4 }),
    F.items('plan', '다음 계획', [col('task', '업무', 'text', { width: 40, required: true }), col('due', '기한', 'date', { width: 24 }), col('note', '비고', 'text', { width: 36 })], { group: '계획', emptyRows: 3 }),
    F.items(
      'risks',
      '이슈와 대응',
      [
        col('issue', '이슈', 'text', { width: 30, required: true }),
        col('impact', '영향', 'text', { width: 24 }),
        col('action', '대응', 'text', { width: 32 }),
        col('status', '상태', 'text', { width: 14, align: 'center' }),
      ],
      { group: '이슈', emptyRows: 2, hint: '상태는 진행, 해결, 보류처럼 짧게' }
    ),
    F.area('issues', '기타 이슈', { group: '이슈' }),
    F.area('request', '요청, 건의', { group: '기타' }),
  ],
  build(ctx) {
    const monthly = ctx.values.kind === 'monthly';
    const unit = monthly ? '월' : '주';
    const done = ctx.items('done');
    const plan = ctx.items('plan');
    const risks = ctx.items('risks');
    const ps = done.map((r) => parseNumber(r.progress)).filter((n) => Number.isFinite(n));
    const avg = ps.length ? Math.round(ps.reduce((a, b) => a + b, 0) / ps.length) : NaN;
    const finished = ps.filter((n) => n >= 100).length;
    const lagging = done.filter((r) => {
      const n = parseNumber(r.progress);
      return Number.isFinite(n) && n < 50;
    });
    const open = risks.filter((r) => !/해결|완료|종료/.test(r.status ?? '')).length;

    // 요약을 안 적었으면 실적에서 만든다
    const written = splitLines(ctx.s('summary')).slice(0, 5);
    const auto: Inline[][] = [];
    if (done.length) auto.push([{ text: `${done.length}건 중 ${finished}건 완료${Number.isFinite(avg) ? `, 평균 진척 ${avg}%` : ''}` }]);
    const top = done.find((r) => parseNumber(r.progress) >= 100);
    if (top) auto.push([{ text: `완료: ${top.task}${top.result ? ` (${top.result})` : ''}` }]);
    if (lagging.length) auto.push([{ text: `지연 주의: ${lagging.map((r) => r.task).join(', ')}` }]);
    if (plan[0]) auto.push([{ text: `다음 ${unit} 중점: ${plan[0].task}${plan[0].due ? ` (${plan[0].due}까지)` : ''}` }]);
    const summaryItems = written.length ? written.map((t) => [{ text: t, field: 'summary' }]) : auto.length ? auto : [[ctx.v('summary', '핵심 요약')]];

    return [
      approval(['작성', '팀장']),
      title(monthly ? '월간 업무보고서' : '주간 업무보고서'),
      form('summary', [
        formGroup('', [
          [['작성자', label(ctx, 'name')], ['소속', label(ctx, 'dept')]],
          [['보고 기간', label(ctx, 'period')], ['작성일', label(ctx, 'reportDate')]],
          [{ label: '핵심 요약', value: [], paras: summaryItems.map((runs) => ({ runs, mark: '-' })), tall: 20 }],
          [['업무 현황', [{ text: `${done.length}건 중 ${finished}건 완료` }]], ['평균 진척', [{ text: Number.isFinite(avg) ? `${avg}%` : '-', bold: true }]]],
          [['지연 주의', [{ text: `${lagging.length}건 (진척 50% 미만)` }]], ['미해결 이슈', [{ text: `${open}건` }]]],
        ]),
      ]),
      section('h-1', `1. 이번 ${unit} 실적`),
      itemsTable(ctx, 'done', 'done', {
        numbered: true,
        extra: [{ label: '진행 상태', width: 22, align: 'center', value: (r) => (Number.isFinite(parseNumber(r.progress)) ? barText(parseNumber(r.progress), 5) : '') }],
      }),
      section('h-2', `2. 다음 ${unit} 계획`),
      itemsTable(ctx, 'plan', 'plan', { numbered: true }),
      section('h-3', '3. 이슈와 대응'),
      ...(risks.length || !ctx.has('issues') ? [itemsTable(ctx, 'risks', 'risks', { numbered: true })] : []),
      ...(ctx.has('issues') || ctx.has('request')
        ? [form('etc', [formGroup('', [...(ctx.has('issues') ? [[bodyCell(ctx, '기타 이슈', 'issues')]] : []), ...(ctx.has('request') ? [[bodyCell(ctx, '요청, 건의', 'request')]] : [])])])]
        : []),
    ];
  },
  validate(v) {
    const out = rowsOf(v, 'done').flatMap((r, i): Issue[] => {
      const n = parseNumber(r.progress);
      return Number.isFinite(n) && (n < 0 || n > 100) ? [{ level: 'warning', field: 'done', message: `${i + 1}행: 진척률은 0~100으로 적어 주세요` }] : [];
    });
    const ref = trim(v.reportDate);
    if (ref) {
      rowsOf(v, 'plan').forEach((r, i) => {
        const d = daysBetween(ref, trim(r.due));
        if (Number.isFinite(d) && d < 0) out.push({ level: 'warning', field: 'plan', message: `${i + 1}행: 계획 기한이 작성일보다 앞서요` });
      });
    }
    return out;
  },
};

/* ══════════════════════════════════════════════
 * 5. 실적 보고서
 * ══════════════════════════════════════════════ */

/** 낮을수록 좋은 지표인지(비용, 불량률 등) */
const lowerBetter = (r: ItemRow) => /낮|감소|lower/i.test(trim(r.better));
const achieve = (r: ItemRow): number => {
  const t = parseNumber(r.target);
  const a = parseNumber(r.actual);
  if (!Number.isFinite(t) || !Number.isFinite(a) || t <= 0 || a < 0) return NaN;
  if (lowerBetter(r)) return a === 0 ? 200 : (t / a) * 100;
  return (a / t) * 100;
};

export const performanceReport: TemplateDef = {
  id: 'performance',
  name: '실적 보고서',
  category: 'work',
  summary: '지표별 목표와 실적을 넣으면 달성률과 달성 여부, 종합 달성률을 계산하고 성과, 미달 원인, 다음 계획을 정리',
  about: [
    '지표마다 달성률(%)과 달성, 미달 판정을 자동으로',
    '비용, 불량률처럼 낮을수록 좋은 지표도 바르게 계산',
    '종합 달성률과 달성, 미달 지표 수를 맨 위 표에 정리',
    '지표별 달성률을 막대로 함께 보여 줘요',
    '목표가 0이거나 비어 있으면 알려 줘요',
  ],
  risk: 'low',
  fields: [
    F.text('name', '작성자', { required: true, group: '기본 정보' }),
    F.text('dept', '소속', { group: '기본 정보' }),
    F.text('period', '기간', { required: true, group: '기본 정보', placeholder: '2026년 4분기' }),
    F.items(
      'kpis',
      '지표',
      [
        col('kpi', '지표', 'text', { width: 28, required: true }),
        col('unit', '단위', 'text', { width: 10, align: 'center' }),
        col('target', '목표', 'number', { width: 15 }),
        col('actual', '실적', 'number', { width: 15 }),
        col('better', '방향', 'text', { width: 12, align: 'center' }),
      ],
      { required: true, group: '지표', emptyRows: 4, hint: '비용처럼 낮을수록 좋은 지표는 방향에 "낮음"' }
    ),
    F.area('highlights', '주요 성과', { group: '분석' }),
    F.area('gaps', '미달 원인과 대책', { group: '분석' }),
    F.area('next', '다음 기간 계획', { group: '분석' }),
  ],
  build(ctx) {
    const rows = ctx.items('kpis');
    const rates = rows.map(achieve);
    const valid = rates.filter((n) => Number.isFinite(n));
    const avg = valid.length ? Math.round((valid.reduce((a, b) => a + Math.min(b, 200), 0) / valid.length) * 10) / 10 : NaN;
    const hit = valid.filter((n) => n >= 100).length;
    const body: Inline[][][] = rows.map((r, i) => {
      const rate = rates[i];
      return [
        [{ text: String(i + 1) }],
        [{ text: trim(r.kpi), field: 'kpis' }],
        [{ text: trim(r.unit), field: 'kpis' }],
        [{ text: Number.isFinite(parseNumber(r.target)) ? formatNumber(parseNumber(r.target)) : '', field: 'kpis' }],
        [{ text: Number.isFinite(parseNumber(r.actual)) ? formatNumber(parseNumber(r.actual)) : '', field: 'kpis' }],
        [{ text: Number.isFinite(rate) ? `${Math.round(rate * 10) / 10}%` : '' }],
        [{ text: Number.isFinite(rate) ? barText(Math.min(rate, 100), 5) : '' }],
        [{ text: Number.isFinite(rate) ? (rate >= 100 ? '달성' : '미달') : '', bold: (Number.isFinite(rate) && rate < 100) || undefined }],
      ];
    });
    for (let i = body.length; i < 4; i++) body.push(Array.from({ length: 8 }, () => [{ text: '' }]));
    return [
      approval(['작성', '팀장', '본부장']),
      title('실 적 보 고 서'),
      form('meta', [
        formGroup('', [
          [['작성자', label(ctx, 'name')], ['소속', label(ctx, 'dept')]],
          [['기간', label(ctx, 'period')], ['종합 달성률', Number.isFinite(avg) ? [{ text: `${avg}%`, bold: true }] : [{ text: '[자동 계산]', placeholder: true }]]],
          [['지표 수', [{ text: `${valid.length}개` }]], ['판정', [{ text: `달성 ${hit}개, 미달 ${valid.length - hit}개` }]]],
        ]),
      ]),
      section('h-1', '1. 지표별 실적'),
      { id: 'kpis', type: 'table', head: ['No', '지표', '단위', '목표', '실적', '달성률', '달성 정도', '판정'], widths: [6, 21, 9, 12, 12, 11, 18, 11], align: ['center', 'left', 'center', 'right', 'right', 'right', 'center', 'center'], rows: body },
      note(ctx, 'kpi-note', '※ 달성률 = 실적 ÷ 목표. 낮을수록 좋은 지표는 목표 ÷ 실적으로 계산하며, 종합 달성률은 지표별 달성률의 평균(지표당 200% 상한)입니다.'),
      section('h-3', '2. 분석과 계획'),
      form('analysis', [
        formGroup('', [
          [bodyCell(ctx, '주요 성과', 'highlights', 26)],
          [bodyCell(ctx, '미달 원인과\n대책', 'gaps', 26)],
          [bodyCell(ctx, '다음 기간\n계획', 'next', 24, '1.')],
        ]),
      ]),
    ];
  },
  validate(v) {
    return rowsOf(v, 'kpis').flatMap((r, i): Issue[] => {
      const t = parseNumber(r.target);
      return trim(r.kpi) && (!Number.isFinite(t) || t <= 0) ? [{ level: 'warning', field: 'kpis', message: `${i + 1}행: 목표 값이 있어야 달성률을 계산해요` }] : [];
    });
  },
};

export const WORK = [fieldWork, businessTrip, meetingMinutes, weeklyReport, performanceReport];

/* ── 예시 값 ──────────────────────────────────── */

export const WORK_SAMPLES: Record<string, Values> = {
  'field-work': {
    name: '김하늘', dept: '영업팀', date: '2026-12-22', timeFrom: '10:00', timeTo: '16:30',
    visits: [
      { time: '10:30', place: '한빛디자인', person: '김민지 실장', purpose: '홈페이지 개편 요구사항 청취', result: '3월 오픈 희망, 예산 3천만원 내외' },
      { time: '14:00', place: '동방사무기기', person: '오세훈 과장', purpose: '납품 일정 협의', result: '1월 5일 납품 확정' },
    ],
    summary: '한빛디자인은 계약 가능성이 높아 다음 주 화요일까지 제안서를 보내기로 함.',
    followUps: [{ task: '한빛디자인 제안서 작성, 발송', owner: '김하늘', due: '2026-12-29' }],
    transport: '대중교통', expense: '12800',
  },
  'business-trip': {
    name: '이도윤', dept: '개발팀', companions: '한지후', dest: '부산', start: '2026-12-15', end: '2026-12-16',
    purpose: '고객사 문서 관리 시스템 설치와 사용자 교육',
    schedule: [
      { date: '2026-12-15', place: '고객사 본사', content: '서버 설치, 데이터 이전' },
      { date: '2026-12-16', place: '고객사 교육장', content: '관리자, 사용자 교육 2회' },
    ],
    results: '시스템 설치와 데이터 이전 완료\n사용자 28명 교육, 만족도 4.6점\n추가 모듈 도입 문의 접수',
    remarks: '고객사 서버실 출입 절차가 까다로워 다음 출장 때 사전 등록 필요',
    costs: [
      { item: '교통비', detail: 'KTX 서울-부산 왕복 2인', amount: '239200' },
      { item: '숙박비', detail: '1박 2실', amount: '180000' },
      { item: '식비', detail: '2일 2인', amount: '96000' },
    ],
    advance: '500000', reportDate: '2026-12-17',
  },
  'meeting-minutes': {
    titleText: '1분기 출시 준비 회의', when: '2026-12-22 10:00 ~ 11:00', where: '3층 회의실', host: '박서준', attendees: '박서준, 이도윤, 김하늘, 최유나', writer: '이도윤',
    agenda: '출시 일정 확정\n가격 정책\n출시 홍보 계획',
    discussion: '결제 테스트가 1월 둘째 주에 끝나므로 1월 20일 출시가 가능하다는 의견\n이용권은 1장, 5장, 20장 세 가지로 시작하고 반응을 보고 구독을 검토\n출시 주간에 기존 문의 고객 대상 할인 쿠폰 발송 제안',
    decisions: '정식 출시일은 2027년 1월 20일\n이용권 3종(1장, 5장, 20장)으로 시작\n출시 주간 20% 할인 쿠폰 발송',
    actions: [
      { task: '출시 공지와 쿠폰 안내문 초안', owner: '김하늘', due: '2027-01-05' },
      { task: '결제 테스트 완료 보고', owner: '이도윤', due: '2027-01-09' },
      { task: '출시 배너 디자인', owner: '최유나', due: '2027-01-12' },
    ],
    nextMeeting: '2027-01-05 10:00, 3층 회의실',
  },
  'weekly-monthly': {
    kind: 'weekly', name: '이도윤', dept: '개발팀', period: '2026년 12월 3주차',
    done: [
      { task: '결제 연동', result: '샌드박스 결제와 웹훅 처리 완료', progress: '100' },
      { task: '문서 미리보기 개선', result: '페이지 나눔 표시 적용', progress: '80' },
      { task: '양식 품질 개선', result: '인사, 노무 5종 재작성', progress: '60' },
    ],
    plan: [
      { task: '양식 나머지 30종 재작성', due: '2026-12-31' },
      { task: '결제 후 자동 다운로드 점검', due: '2026-12-26', note: '테스트 카드로 확인' },
    ],
    reportDate: '2026-12-19',
    summary: '결제 연동을 마쳐 1월 출시 일정에 맞출 수 있음\n양식 품질 개선은 60%, 나머지 30종은 이달 안에 마무리\n테스트 전용 계정이 있어야 결제 점검을 안전하게 진행 가능',
    risks: [
      { issue: '테스트 결제가 실서비스 DB에 남음', impact: '매출 통계 오염', action: '테스트 전용 계정 분리 요청', status: '진행' },
      { issue: '미리보기 쪽 나눔 깨짐(긴 표)', impact: '인쇄물 품질', action: '표 행 단위 분할 적용', status: '해결' },
    ],
  },
  performance: {
    name: '김하늘', dept: '마케팅팀', period: '2026년 4분기',
    kpis: [
      { kpi: '신규 가입', unit: '명', target: '3000', actual: '3420' },
      { kpi: '유료 전환', unit: '명', target: '300', actual: '276' },
      { kpi: '광고비', unit: '만원', target: '1200', actual: '1080', better: '낮음' },
      { kpi: '고객 획득 비용', unit: '원', target: '4000', actual: '3160', better: '낮음' },
    ],
    highlights: '검색 광고 키워드 재편으로 가입 목표 114% 달성\n광고비를 10% 줄이면서 획득 비용 21% 절감',
    gaps: '유료 전환이 목표의 92%에 그침. 첫 결제 화면의 이탈이 커서 1월에 결제 과정 개선 예정',
    next: '유료 전환 350명\n추천 가입 프로그램 시작',
  },
};
