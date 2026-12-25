import type { Inline, Issue, ItemRow, TemplateDef, Values } from '../types';
import { barText } from '../diagram';
import { daysBetween, formatNumber, formatWon } from '../format';
import {
  F,
  approval,
  bodyCell,
  circled,
  col,
  form,
  formGroup,
  itemsTable,
  note,
  numOf,
  para,
  section,
  signature,
  table,
  title,
} from './kit';

const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => String(x ?? '').trim()));
const trim = (s: unknown) => String(s ?? '').trim();
type Ctx = Parameters<TemplateDef['build']>[0];
const label = (ctx: Ctx, id: string): Inline[] => [ctx.v(id)];

/* ══════════════════════════════════════════════
 * 1. 사고보고서
 * ══════════════════════════════════════════════ */

const INCIDENT_KINDS: Array<[string, string]> = [
  ['safety', '안전사고'],
  ['system', '시스템 장애'],
  ['security', '보안, 개인정보 사고'],
  ['quality', '품질 사고'],
  ['etc', '기타'],
];

export const incidentReport: TemplateDef = {
  id: 'incident-report',
  name: '사고보고서',
  category: 'report',
  summary: '사고 개요, 시간순 경위, 피해, 원인, 즉시 조치, 재발 방지 대책과 담당, 기한까지 정리하는 보고서',
  about: [
    '안전, 시스템 장애, 보안, 품질 사고를 하나의 양식으로',
    '경위를 시각별 표로 적어 보고 받는 사람이 흐름을 바로 봐요',
    '재발 방지 대책마다 담당과 기한을 지정',
    '중대 안전사고, 개인정보 유출이면 법정 신고 기준을 안내해 줍니다',
  ],
  risk: 'low',
  fields: [
    F.text('incident', '사고명', { required: true, group: '개요', placeholder: '결제 서버 응답 지연' }),
    F.select('kind', '사고 유형', INCIDENT_KINDS, { group: '개요' }),
    F.select('severity', '심각도', [['minor', '경미'], ['moderate', '보통'], ['major', '중대']], { group: '개요' }),
    F.text('occurredAt', '발생 일시', { required: true, group: '개요', placeholder: '2026-12-21 14:20' }),
    F.text('place', '발생 장소, 시스템', { group: '개요' }),
    F.text('reporter', '보고자', { group: '보고' }),
    F.text('dept', '소속', { group: '보고' }),
    F.date('reportDate', '보고일', { required: true, group: '보고' }),
    F.items('timeline', '경위', [col('time', '시각', 'text', { width: 18, align: 'center', required: true }), col('event', '내용', 'text', { width: 82 })], { group: '경위', emptyRows: 4 }),
    F.area('damage', '피해 현황', { group: '내용', placeholder: '결제 실패 312건\n고객 문의 48건' }),
    F.area('cause', '원인', { group: '내용' }),
    F.area('immediate', '즉시 조치', { group: '내용' }),
    F.items('prevention', '재발 방지 대책', [col('action', '대책', 'text', { width: 56, required: true }), col('owner', '담당', 'text', { width: 18, align: 'center' }), col('due', '기한', 'date', { width: 26 })], { group: '대책', emptyRows: 3 }),
  ],
  build(ctx) {
    const v = ctx.values;
    const kind = INCIDENT_KINDS.find(([k]) => k === v.kind)?.[1] ?? '안전사고';
    return [
      approval(['보고자', '팀장', '대표']),
      title('사 고 보 고 서'),
      form('meta', [
        formGroup('', [
          [['사고명', label(ctx, 'incident')]],
          [['발생 일시', label(ctx, 'occurredAt')], ['보고일', label(ctx, 'reportDate')]],
          [['장소, 시스템', label(ctx, 'place')]],
          [['사고 유형', [{ text: kind, field: 'kind' }]], ['심각도', label(ctx, 'severity')]],
          [['보고자', label(ctx, 'reporter')], ['소속', label(ctx, 'dept')]],
        ]),
      ]),
      para(ctx, 'summary', '{{occurredAt}} {{place|발생 장소}}에서 {{incident}} 사고가 발생하여 아래와 같이 보고합니다.'),
      section('h-2', '1. 시간순 경위'),
      itemsTable(ctx, 'timeline', 'timeline'),
      section('h-3', '2. 피해와 원인, 조치'),
      form('analysis', [
        formGroup('', [
          [bodyCell(ctx, '피해 현황', 'damage', 20)],
          [bodyCell(ctx, '원인', 'cause', 20)],
          [bodyCell(ctx, '즉시 조치', 'immediate', 20, '1.')],
        ]),
      ]),
      section('h-6', '3. 재발 방지 대책'),
      itemsTable(ctx, 'prevention', 'prevention', { numbered: true }),
      ...(v.kind === 'safety' && v.severity === 'major'
        ? [note(ctx, 'law', '※ 사망 등 중대재해는 지체 없이 관할 지방고용노동관서에 보고해야 하며(산업안전보건법), 3일 이상 휴업이 필요한 산업재해는 1개월 이내에 산업재해조사표를 제출합니다.')]
        : []),
      ...(v.kind === 'security'
        ? [note(ctx, 'law', '※ 개인정보 유출이 확인되면 72시간 이내에 정보주체에게 알리고, 1천 명 이상이거나 민감정보 등이 유출된 경우 개인정보보호위원회 또는 한국인터넷진흥원에 신고합니다.')]
        : []),
    ];
  },
  validate(v) {
    return rowsOf(v, 'prevention').flatMap((r, i): Issue[] => (trim(r.action) && !trim(r.owner) ? [{ level: 'info', field: 'prevention', message: `대책 ${i + 1}: 담당을 정하면 실행이 빨라져요` }] : []));
  },
};

/* ══════════════════════════════════════════════
 * 2. 내부감사 체크리스트
 * ══════════════════════════════════════════════ */

/** 결과 입력을 적합, 부적합, 해당없음으로 맞춘다 */
function resultOf(raw: unknown): '적합' | '부적합' | '해당없음' | '' {
  const s = trim(raw).toUpperCase().replace(/\s/g, '');
  if (!s) return '';
  if (['부적합', 'X', 'N', 'NO', 'NG', '미흡'].includes(s)) return '부적합';
  if (['해당없음', 'N/A', 'NA', '-', '제외'].includes(s)) return '해당없음';
  if (['적합', 'O', 'Y', 'YES', 'OK', '양호'].includes(s)) return '적합';
  return '';
}

export const auditChecklist: TemplateDef = {
  id: 'audit-checklist',
  name: '내부감사 체크리스트',
  category: 'report',
  summary: '점검 항목별 적합, 부적합, 해당없음을 표시하면 결과 요약과 적합률, 부적합 목록을 자동으로 만드는 감사표',
  about: [
    'O, X, N/A로 적어도 적합, 부적합, 해당없음으로 맞춰 줍니다',
    '해당없음을 뺀 적합률과 영역별 결과를 자동 계산',
    '부적합 항목만 따로 모아 조치 목록으로 보여 줘요',
    '감사 의견과 감사자 서명란 포함',
  ],
  risk: 'low',
  fields: [
    F.text('target', '감사 대상', { required: true, group: '개요', placeholder: '경영지원팀 경비 처리' }),
    F.text('period', '감사 범위 기간', { group: '개요', placeholder: '2026년 하반기' }),
    F.text('auditor', '감사자', { group: '개요' }),
    F.date('date', '감사일', { required: true, group: '개요' }),
    F.items(
      'checks',
      '점검 항목',
      [
        col('area', '영역', 'text', { width: 14, align: 'center' }),
        col('check', '점검 내용', 'text', { width: 44, required: true }),
        col('result', '결과', 'text', { width: 12, align: 'center' }),
        col('evidence', '확인 근거, 비고', 'text', { width: 30 }),
      ],
      { required: true, group: '점검', emptyRows: 8, hint: '결과는 적합, 부적합, 해당없음(또는 O, X, N/A)' }
    ),
    F.area('opinion', '감사 의견', { group: '의견' }),
  ],
  build(ctx) {
    const rows = ctx.items('checks');
    const res = rows.map((r) => resultOf(r.result));
    const ok = res.filter((x) => x === '적합').length;
    const ng = res.filter((x) => x === '부적합').length;
    const na = res.filter((x) => x === '해당없음').length;
    const rate = ok + ng > 0 ? Math.round((ok / (ok + ng)) * 1000) / 10 : NaN;
    const areas = new Map<string, { ok: number; ng: number }>();
    rows.forEach((r, i) => {
      const k = trim(r.area) || '공통';
      const cur = areas.get(k) ?? { ok: 0, ng: 0 };
      if (res[i] === '적합') cur.ok += 1;
      if (res[i] === '부적합') cur.ng += 1;
      areas.set(k, cur);
    });
    const failed = rows.filter((_, i) => res[i] === '부적합');
    const body: Inline[][][] = rows.map((r, i) => [
      [{ text: trim(r.area), field: 'checks' }],
      [{ text: String(i + 1) }],
      [{ text: trim(r.check), field: 'checks' }],
      [{ text: res[i] || trim(r.result), bold: res[i] === '부적합' || undefined, field: 'checks' }],
      [{ text: trim(r.evidence), field: 'checks' }],
    ]);
    for (let i = body.length; i < 8; i++) body.push(Array.from({ length: 5 }, () => [{ text: '' }]));
    return [
      approval(['감사자', '책임자']),
      title('내부감사 체크리스트'),
      form('meta', [
        formGroup('', [
          [['감사 대상', label(ctx, 'target')]],
          [['감사 범위', label(ctx, 'period')], ['감사일', label(ctx, 'date')]],
          [['감사자', label(ctx, 'auditor')], ['적합률', Number.isFinite(rate) ? [{ text: `${rate}%`, bold: true }] : [{ text: '[자동 계산]', placeholder: true }]]],
        ]),
      ]),
      section('h-1', '1. 결과 요약'),
      table(
        'areas',
        ['영역', '점검 항목', '적합', '부적합', '해당없음', '적합률'],
        [
          ...(areas.size > 1
            ? [...areas.entries()].map(([k, a]): Array<string | Inline[]> => [k, `${rows.filter((r) => (trim(r.area) || '공통') === k).length}개`, `${a.ok}개`, `${a.ng}개`, `${rows.filter((r, i) => (trim(r.area) || '공통') === k && res[i] === '해당없음').length}개`, a.ok + a.ng ? `${Math.round((a.ok / (a.ok + a.ng)) * 100)}%` : ''])
            : []),
          [[{ text: '전체', bold: true }], ...(rows.length ? [`${rows.length}개`, `${ok}개`, `${ng}개`, `${na}개`] : ['', '', '', '']), Number.isFinite(rate) ? [{ text: `${rate}%`, bold: true }] : ''],
        ],
        { widths: [20, 16, 16, 16, 16, 16], align: ['center', 'center', 'center', 'center', 'center', 'center'] }
      ),
      note(ctx, 'summary-note', '※ 적합률 = 적합 ÷ (적합 + 부적합). 해당없음은 계산에서 뺍니다.'),
      section('h-2', '2. 점검 결과'),
      { id: 'checks', type: 'table', head: ['영역', 'No', '점검 내용', '결과', '확인 근거, 비고'], widths: [12, 6, 43, 12, 27], align: ['center', 'center', 'left', 'center', 'left'], rows: body, merge: 1 },
      section('h-3', '3. 부적합 사항'),
      failed.length || !(ng === 0 && rows.length)
        ? table('failed', ['No', '점검 내용', '확인 내용', '조치 기한'], failed.length ? failed.map((r) => [String(rows.indexOf(r) + 1), trim(r.check), trim(r.evidence), '']) : [['', '', '', '']], { widths: [8, 42, 34, 16], align: ['center', 'left', 'left', 'center'] })
        : para(ctx, 'failed', '부적합 사항이 없습니다.'),
      form('opinion', [formGroup('', [[bodyCell(ctx, '감사 의견', 'opinion', 24, '')]])]),
      note(ctx, 'follow', '※ 부적합 사항은 해당 부서가 조치 기한까지 시정조치 보고서를 제출하고, 감사자가 효과를 확인합니다.'),
      signature(ctx, 'date', [{ title: '감사자', lines: [['성명', 'auditor']] }]),
    ];
  },
  validate(v) {
    return rowsOf(v, 'checks').flatMap((r, i): Issue[] =>
      trim(r.result) && !resultOf(r.result) ? [{ level: 'warning', field: 'checks', message: `${i + 1}행: 결과는 적합, 부적합, 해당없음 중 하나로 적어 주세요` }] : []
    );
  },
};

/* ══════════════════════════════════════════════
 * 3. 프로젝트 진행보고서
 * ══════════════════════════════════════════════ */

const STATUS: Array<[string, string]> = [
  ['green', '정상'],
  ['yellow', '주의'],
  ['red', '지연'],
];

export const progressReport: TemplateDef = {
  id: 'progress-report',
  name: '프로젝트 진행보고서',
  category: 'report',
  summary: '계획 대비 진척률, 상태, 주요 실적, 마일스톤, 예산 집행률, 이슈와 대응, 다음 계획, 요청 사항을 담은 정기 보고서',
  about: [
    '계획 진척률과 실제 진척률을 넣으면 차이(%p)를 자동 계산',
    '계획과 실제 진척, 예산 집행률을 막대로 나란히 보여 줘요',
    '이슈마다 영향, 대응, 담당을 적어 의사결정을 돕습니다',
    '진척 차이가 큰데 상태가 정상이면 알려 줘요',
  ],
  risk: 'low',
  fields: [
    F.text('project', '프로젝트명', { required: true, group: '개요' }),
    F.text('period', '보고 기간', { required: true, group: '개요', placeholder: '2027년 2월 2주차' }),
    F.text('reporter', '보고자', { group: '개요' }),
    F.date('date', '보고일', { group: '개요' }),
    F.select('status', '전체 상태', STATUS, { group: '진척' }),
    F.num('planPct', '계획 진척률(%)', { group: '진척' }),
    F.num('actualPct', '실제 진척률(%)', { group: '진척' }),
    F.area('done', '이번 기간 실적', { required: true, group: '실적' }),
    F.items('milestones', '마일스톤', [col('name', '마일스톤', 'text', { width: 44, required: true }), col('due', '목표일', 'date', { width: 22 }), col('state', '상태', 'text', { width: 16, align: 'center' }), col('note', '비고', 'text', { width: 18 })], { group: '마일스톤', emptyRows: 3 }),
    F.money('budget', '총 예산', { group: '예산' }),
    F.money('spent', '누적 집행액', { group: '예산' }),
    F.items('issues', '이슈', [col('issue', '이슈', 'text', { width: 30, required: true }), col('impact', '영향', 'text', { width: 22 }), col('action', '대응', 'text', { width: 32 }), col('owner', '담당', 'text', { width: 16, align: 'center' })], { group: '이슈', emptyRows: 2 }),
    F.area('next', '다음 기간 계획', { group: '계획' }),
    F.area('request', '요청 사항', { group: '계획', placeholder: '디자인 시안 승인을 2월 20일까지 부탁드립니다' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const plan = numOf(v, 'planPct');
    const actual = numOf(v, 'actualPct');
    const gap = actual - plan;
    const budget = numOf(v, 'budget');
    const spent = numOf(v, 'spent');
    const statusLabel = STATUS.find(([k]) => k === v.status)?.[1] ?? '정상';
    return [
      approval(['보고자', 'PM', '스폰서']),
      title('프로젝트 진행 보고서'),
      form('meta', [
        formGroup('', [
          [['프로젝트명', label(ctx, 'project')]],
          [['보고 기간', label(ctx, 'period')], ['보고일', label(ctx, 'date')]],
          [['보고자', label(ctx, 'reporter')], ['전체 상태', [{ text: statusLabel, bold: true, field: 'status' }]]],
        ]),
      ]),
      section('h-0', '1. 진척과 예산'),
      table(
        'progress',
        ['구분', '계획', '실적', '차이', '진행 정도'],
        [
          ['진척률', [{ text: plan ? `${formatNumber(plan)}%` : '', field: 'planPct' }], [{ text: actual ? `${formatNumber(actual)}%` : '', field: 'actualPct' }], plan || actual ? [{ text: `${gap >= 0 ? '+' : ''}${formatNumber(gap)}%p`, bold: gap < 0 }] : '', barText(actual)],
          ['예산', budget ? [{ text: formatWon(budget), field: 'budget' }] : [ctx.v('budget')], spent ? [{ text: formatWon(spent), field: 'spent' }] : [ctx.v('spent')], budget ? `잔액 ${formatWon(budget - spent)}` : '', budget ? `${barText((spent / budget) * 100)} ${Math.round((spent / budget) * 100)}%` : barText(0)],
        ],
        { widths: [11, 18, 18, 23, 30], align: ['center', 'right', 'right', 'right', 'left'] }
      ),
      section('h-2', '2. 마일스톤'),
      itemsTable(ctx, 'milestones', 'milestones', { numbered: true }),
      section('h-1', '3. 실적과 계획'),
      form('done', [formGroup('', [[bodyCell(ctx, '이번 기간\n실적', 'done', 24)], [bodyCell(ctx, '다음 기간\n계획', 'next', 22)], ...(ctx.has('request') ? [[bodyCell(ctx, '요청 사항', 'request', 14)]] : [])])]),
      section('h-4', '4. 이슈와 대응'),
      itemsTable(ctx, 'issues', 'issues', { numbered: true }),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    for (const k of ['planPct', 'actualPct']) {
      const n = numOf(v, k);
      if (n < 0 || n > 100) out.push({ level: 'error', field: k, message: '진척률은 0~100 사이로 적어 주세요' });
    }
    const gap = numOf(v, 'actualPct') - numOf(v, 'planPct');
    if ((v.status ?? 'green') === 'green' && gap <= -10) out.push({ level: 'info', field: 'status', message: `계획보다 ${formatNumber(-gap)}%p 늦은데 상태가 정상이에요` });
    if (numOf(v, 'budget') && numOf(v, 'spent') > numOf(v, 'budget')) out.push({ level: 'warning', field: 'spent', message: '집행액이 예산을 넘었습니다' });
    return out;
  },
};

/* ══════════════════════════════════════════════
 * 4. 인수인계서
 * ══════════════════════════════════════════════ */

export const handover: TemplateDef = {
  id: 'handover',
  name: '인수인계서',
  category: 'report',
  summary: '담당 업무, 진행 중인 건과 다음 할 일, 자료 위치, 시스템 권한, 주요 연락처를 넘기고 3자가 확인하는 문서',
  about: [
    '정기 업무와 진행 중인 건을 나눠 빠짐없이 넘겨요',
    '자료 위치, 시스템 권한, 연락처를 각각 표로 정리',
    '인계자, 인수자, 부서장 3자 확인 서명란',
    '계정 칸에 비밀번호를 적으면 경고합니다',
  ],
  risk: 'low',
  fields: [
    F.text('fromName', '인계자', { required: true, group: '인계 정보' }),
    F.text('fromDept', '인계자 소속, 직위', { group: '인계 정보' }),
    F.text('toName', '인수자', { required: true, group: '인계 정보' }),
    F.text('toDept', '인수자 소속, 직위', { group: '인계 정보' }),
    F.text('manager', '확인자(부서장)', { group: '인계 정보' }),
    F.select('reason', '인계 사유', [['퇴사', '퇴사'], ['부서 이동', '부서 이동'], ['휴직', '휴직'], ['업무 조정', '업무 조정']], { group: '인계 정보' }),
    F.date('date', '인계일', { required: true, group: '인계 정보' }),
    F.items('duties', '담당 업무', [col('duty', '업무', 'text', { width: 26, required: true }), col('detail', '내용과 처리 방법', 'text', { width: 56 }), col('cycle', '주기', 'text', { width: 18, align: 'center' })], { group: '업무', emptyRows: 4 }),
    F.items('ongoing', '진행 중인 업무', [col('task', '건명', 'text', { width: 26, required: true }), col('status', '현재 상태', 'text', { width: 30 }), col('next', '다음 할 일', 'text', { width: 28 }), col('due', '기한', 'date', { width: 16 })], { group: '업무', emptyRows: 3 }),
    F.items('files', '자료 위치', [col('name', '자료', 'text', { width: 40, required: true }), col('location', '위치', 'text', { width: 60 })], { group: '자료와 권한', emptyRows: 3 }),
    F.items('accounts', '시스템 권한', [col('system', '시스템', 'text', { width: 30, required: true }), col('account', '계정, 권한', 'text', { width: 34 }), col('note', '처리', 'text', { width: 36 })], { group: '자료와 권한', emptyRows: 3 }),
    F.items('contacts', '주요 연락처', [col('name', '이름', 'text', { width: 20, required: true }), col('org', '소속', 'text', { width: 26 }), col('contact', '연락처', 'text', { width: 26 }), col('note', '관계, 비고', 'text', { width: 28 })], { group: '연락처', emptyRows: 3 }),
    F.area('notes', '기타 유의사항', { group: '연락처' }),
  ],
  build(ctx) {
    return [
      approval(['인계자', '인수자', '부서장']),
      title('업무 인수인계서'),
      form('parties', [
        formGroup('인계자', [[['성명', label(ctx, 'fromName')], ['소속, 직위', label(ctx, 'fromDept')]]]),
        formGroup('인수자', [[['성명', label(ctx, 'toName')], ['소속, 직위', label(ctx, 'toDept')]]]),
        formGroup('인계\n정보', [
          [['인계일', label(ctx, 'date')], ['인계 사유', label(ctx, 'reason')]],
          [['확인자', label(ctx, 'manager')]],
        ]),
      ]),
      section('h-1', '1. 담당 업무'),
      itemsTable(ctx, 'duties', 'duties', { numbered: true }),
      section('h-2', '2. 진행 중인 업무'),
      itemsTable(ctx, 'ongoing', 'ongoing', { numbered: true }),
      section('h-3', '3. 자료 위치'),
      itemsTable(ctx, 'files', 'files'),
      section('h-4', '4. 시스템 권한'),
      itemsTable(ctx, 'accounts', 'accounts'),
      note(ctx, 'pw', '※ 비밀번호는 이 문서에 적지 않습니다. 인계일에 관리자가 권한을 이관하거나 비밀번호를 재설정합니다.'),
      section('h-5', '5. 주요 연락처'),
      itemsTable(ctx, 'contacts', 'contacts'),
      ...(ctx.has('notes') ? [section('h-6', '6. 기타 유의사항'), form('notes', [formGroup('', [[bodyCell(ctx, '', 'notes', 16)]])])] : []),
      section('h-7', `${ctx.has('notes') ? 7 : 6}. 인계인수 확인`),
      circled(ctx, 'confirm', [
        '인계자는 위 업무와 자료를 빠짐없이 넘겼으며, 인계일 이후에도 인수자의 문의에 협조한다.',
        '인수자는 위 내용을 확인하고 인계일부터 업무를 책임지고 수행한다.',
      ]),
      signature(ctx, 'date', [
        { title: '인계자', lines: [['성명', 'fromName']] },
        { title: '인수자', lines: [['성명', 'toName']] },
        { title: '확인자', lines: [['성명', 'manager']] },
      ]),
    ];
  },
  validate(v) {
    return rowsOf(v, 'accounts').flatMap((r, i): Issue[] =>
      /비번|비밀번호|password|pw\s*[:=]/i.test(`${r.account ?? ''} ${r.note ?? ''}`) ? [{ level: 'warning', field: 'accounts', message: `${i + 1}행: 비밀번호는 문서에 적지 마세요` }] : []
    );
  },
};

/* ══════════════════════════════════════════════
 * 5. 시정조치 보고서
 * ══════════════════════════════════════════════ */

const SOURCES: Array<[string, string]> = [
  ['내부감사', '내부감사'],
  ['고객 불만', '고객 불만'],
  ['공정 점검', '공정 점검'],
  ['외부 심사', '외부 심사'],
  ['기타', '기타'],
];

export const correctiveAction: TemplateDef = {
  id: 'corrective-action',
  name: '시정조치 보고서',
  category: 'report',
  summary: '부적합 내용, 임시 조치, 5 Why 원인 분석, 근본 원인, 시정 조치와 기한, 효과 확인과 종결까지 기록',
  about: [
    '왜를 다섯 번 묻는 5 Why 표로 근본 원인을 찾아요',
    '임시 조치와 근본 대책을 나눠 기록',
    '조치마다 담당과 기한, 효과 확인 결과로 종결 여부를 정합니다',
    '기한이 발견일보다 빠르거나 효과가 없으면 알려 줘요',
  ],
  risk: 'low',
  fields: [
    F.text('docNo', '관리번호', { group: '개요', placeholder: 'CA-2026-012' }),
    F.text('subject', '제목', { required: true, group: '개요', placeholder: '출고 제품 라벨 오기재' }),
    F.select('source', '발견 경로', SOURCES, { group: '개요' }),
    F.date('foundDate', '발견일', { required: true, group: '개요' }),
    F.text('dept', '해당 부서', { group: '개요' }),
    F.text('owner', '조치 책임자', { group: '개요' }),
    F.area('issue', '부적합 내용', { required: true, group: '부적합', hint: '무엇이 기준과 달랐는지 사실대로' }),
    F.area('containment', '임시 조치', { group: '부적합' }),
    F.items('whys', '원인 분석(5 Why)', [col('answer', '답', 'text', { width: 100, required: true })], { group: '원인', emptyRows: 3 }),
    F.area('rootCause', '근본 원인', { group: '원인' }),
    F.items('actions', '시정 조치', [col('action', '조치', 'text', { width: 56, required: true }), col('owner', '담당', 'text', { width: 18, align: 'center' }), col('due', '기한', 'date', { width: 26 })], { group: '조치', emptyRows: 3 }),
    F.date('verifyDate', '효과 확인일', { group: '효과 확인' }),
    F.select('verify', '효과 확인 결과', [['pending', '확인 전'], ['effective', '효과 있음(종결)'], ['ineffective', '효과 없음(재조치)']], { group: '효과 확인' }),
    F.text('verifier', '확인자', { group: '효과 확인' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const whys = ctx.items('whys');
    const verify = String(v.verify ?? 'pending');
    const whyRows: Array<Array<string | Inline[]>> = whys.length
      ? whys.map((r, i) => [`왜 ${i + 1}`, [{ text: trim(r.answer), field: 'whys' }]])
      : [['왜 1', ''], ['왜 2', ''], ['왜 3', '']];
    return [
      approval(['작성', '검토', '승인']),
      title('시정조치 보고서'),
      form('meta', [
        formGroup('', [
          [['제목', label(ctx, 'subject')]],
          [['관리번호', label(ctx, 'docNo')], ['발견일', label(ctx, 'foundDate')]],
          [['발견 경로', label(ctx, 'source')], ['해당 부서', label(ctx, 'dept')]],
          [['조치 책임자', label(ctx, 'owner')]],
          [bodyCell(ctx, '부적합 내용', 'issue', 24)],
          [bodyCell(ctx, '임시 조치', 'containment', 18, '1.')],
        ]),
      ]),
      section('h-3', '1. 원인 분석(5 Why)'),
      table('whys', ['단계', '왜 그런가'], whyRows, { widths: [15, 85], align: ['center', 'left'], join: true }),
      form('root', [formGroup('', [[['근본 원인', label(ctx, 'rootCause')]]])]),
      section('h-4', '2. 시정 조치'),
      itemsTable(ctx, 'actions', 'actions', { numbered: true }),
      section('h-5', '3. 효과 확인'),
      form('verify', [
        formGroup('', [
          [['확인일', label(ctx, 'verifyDate')], ['확인자', label(ctx, 'verifier')]],
          [['결과', label(ctx, 'verify')]],
        ]),
      ]),
      para(
        ctx,
        'close',
        verify === 'effective'
          ? '시정 조치의 효과가 확인되어 이 건을 종결한다.'
          : verify === 'ineffective'
            ? '시정 조치의 효과가 충분하지 않아 원인을 다시 분석하고 추가 조치를 시행한다.'
            : '조치 완료 후 같은 부적합이 다시 생기는지 확인하여 종결 여부를 정한다.'
      ),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    rowsOf(v, 'actions').forEach((r, i) => {
      const d = daysBetween(String(v.foundDate ?? ''), String(r.due ?? ''));
      if (Number.isFinite(d) && d < 0) out.push({ level: 'warning', field: 'actions', message: `조치 ${i + 1}: 기한이 발견일보다 빠릅니다` });
    });
    if (v.verify === 'ineffective') out.push({ level: 'info', field: 'verify', message: '효과가 없으면 근본 원인을 다시 분석해 보세요' });
    return out;
  },
};

export const REPORT = [incidentReport, auditChecklist, progressReport, handover, correctiveAction];

/* ── 예시 값 ──────────────────────────────────── */

export const REPORT_SAMPLES: Record<string, Values> = {
  'incident-report': {
    incident: '결제 서버 응답 지연', kind: 'system', severity: 'moderate', occurredAt: '2026-12-21 14:20', place: '결제 API 서버',
    reporter: '이도윤', dept: '개발팀', reportDate: '2026-12-22',
    timeline: [
      { time: '14:20', event: '결제 응답 시간 10초 초과 알림 발생' },
      { time: '14:28', event: '데이터베이스 연결 수 한도 도달 확인' },
      { time: '14:41', event: '연결 풀 설정 조정 후 서버 재시작' },
      { time: '14:55', event: '응답 시간 정상화 확인, 고객 공지' },
    ],
    damage: '결제 실패 312건(재시도 후 287건 완료)\n고객 문의 48건',
    cause: '연말 프로모션으로 동시 접속이 평소의 4배로 늘었으나 연결 풀 한도가 기본값으로 남아 있었음',
    immediate: '연결 풀 한도 상향과 서버 재시작\n결제 실패 고객 대상 개별 안내',
    prevention: [
      { action: '트래픽 예측 기반 연결 풀 자동 조정 적용', owner: '이도윤', due: '2027-01-08' },
      { action: '프로모션 전 부하 테스트 의무화', owner: '한지후', due: '2027-01-15' },
    ],
  },
  'audit-checklist': {
    target: '경영지원팀 경비 처리', period: '2026년 하반기', auditor: '감사팀 서도현', date: '2026-12-22',
    checks: [
      { area: '증빙', check: '3만원 초과 지출에 적격증빙이 있는가', result: '적합', evidence: '표본 40건 확인' },
      { area: '증빙', check: '접대비에 접대 대상과 목적이 적혀 있는가', result: '부적합', evidence: '6건 중 2건 누락' },
      { area: '승인', check: '50만원 이상 지출에 사전 품의가 있는가', result: '적합', evidence: '해당 9건 모두 품의' },
      { area: '승인', check: '법인카드 한도 변경에 대표 승인이 있는가', result: '해당없음', evidence: '기간 중 변경 없음' },
      { area: '정산', check: '개인 선지출이 월말까지 정산되었는가', result: '적합', evidence: '' },
      { area: '정산', check: '분할 결제로 한도를 피한 건이 없는가', result: '적합', evidence: '카드 내역 대조' },
    ],
    opinion: '경비 처리 전반은 규정대로 운영되고 있으나, 접대비 기록 누락이 반복되어 지출결의서 양식에 접대 대상 필수 항목을 추가할 것을 권고합니다.',
  },
  'progress-report': {
    project: '브랜드 홈페이지 개편', period: '2027년 2월 2주차', reporter: '김하늘', date: '2027-02-13',
    status: 'yellow', planPct: '45', actualPct: '38',
    done: '메인, 서비스 소개 페이지 디자인 확정\n퍼블리싱 환경 구성과 공통 컴포넌트 개발',
    milestones: [
      { name: '요구사항 확정', due: '2027-01-16', state: '완료' },
      { name: '디자인 시안 승인', due: '2027-02-06', state: '지연', note: '1주 지연' },
      { name: '개발 완료, 테스트', due: '2027-03-20', state: '진행' },
    ],
    budget: '30000000', spent: '12400000',
    issues: [{ issue: '디자인 시안 승인 1주 지연', impact: '개발 착수 지연', action: '퍼블리싱 병행 착수, 주말 리뷰', owner: '김하늘' }],
    next: '나머지 6페이지 디자인 승인\n퍼블리싱 50% 완료',
    request: '상세 페이지 시안 승인을 2월 20일까지 부탁드립니다',
  },
  handover: {
    fromName: '윤가람', fromDept: '경영지원팀 매니저', toName: '서도현', toDept: '경영지원팀 매니저', manager: '정하은', reason: '휴직', date: '2027-01-29',
    duties: [
      { duty: '4대 보험 신고', detail: '입, 퇴사자 발생 시 14일 이내 취득, 상실 신고', cycle: '수시' },
      { duty: '채용 운영', detail: '공고 게시, 면접 일정 조율, 입사 서류 수합', cycle: '수시' },
      { duty: '근태 마감', detail: '매월 말일 근태 시스템 마감 후 급여 담당에 전달', cycle: '월' },
    ],
    ongoing: [
      { task: '디자이너 채용', status: '서류 합격자 4명 면접 일정 조율 중', next: '2월 1주 면접 진행', due: '2027-02-06' },
      { task: '1월 입사자 보험 취득', status: '2명 중 1명 신고 완료', next: '나머지 1명 신고', due: '2027-02-03' },
    ],
    files: [
      { name: '채용 현황표', location: '공유 드라이브 > 경영지원 > 채용 > 2027' },
      { name: '4대 보험 신고 내역', location: '공유 드라이브 > 경영지원 > 보험' },
    ],
    accounts: [
      { system: '4대 사회보험 정보연계센터', account: '회사 공동인증서', note: '인증서 보관함 이관' },
      { system: '채용 사이트 기업 계정', account: '관리자 권한', note: '인수자 계정으로 관리자 추가' },
    ],
    contacts: [{ name: '김민수', org: '담당 노무법인', contact: '02-555-0000', note: '보험, 노무 자문' }],
    notes: '2월 6일 면접관 일정은 이미 공유됨',
  },
  'corrective-action': {
    docNo: 'CA-2026-012', subject: '출고 제품 라벨 오기재', source: '고객 불만', foundDate: '2026-12-15', dept: '물류팀', owner: '오세린',
    issue: '12월 14일 출고한 A형 제품 120개 중 18개에 B형 라벨이 붙어 고객사가 반품을 요청함.',
    containment: '출고 대기 재고 전수 검사, 오부착 3개 추가 발견 후 교체\n고객사 반품 18개 교환 발송',
    whys: [
      { answer: 'A형과 B형 라벨이 같은 출력 대기열에 섞였다' },
      { answer: '두 제품의 출고 작업을 같은 시간대에 진행했다' },
      { answer: '라벨 출력 후 제품 코드 대조 절차가 없었다' },
    ],
    rootCause: '라벨 부착 후 제품 코드를 대조하는 확인 단계가 출고 절차에 없음',
    actions: [
      { action: '출고 절차에 라벨 바코드 스캔 대조 단계 추가', owner: '오세린', due: '2026-12-29' },
      { action: '제품별 출고 작업 시간 분리', owner: '물류팀장', due: '2026-12-22' },
    ],
    verifyDate: '2027-01-31', verify: 'pending', verifier: '품질 담당 한지후',
  },
};
