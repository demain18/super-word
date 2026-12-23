import type { Inline, Issue, ItemRow, TemplateDef, Values } from '../types';
import { formatNumber, formatWon, parseNumber } from '../format';
import { barText, orgGrid, type OrgNode } from '../diagram';
import {
  F,
  approval,
  articles,
  chapter,
  circled,
  col,
  form,
  formGroup,
  itemsTable,
  kv,
  note,
  numOf,
  section,
  sumCol,
  table,
  title,
} from './kit';

const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => String(x ?? '').trim()));
const trim = (s: unknown) => String(s ?? '').trim();

/* ══════════════════════════════════════════════
 * 1. 조직도
 * ══════════════════════════════════════════════ */

interface Unit {
  row: ItemRow;
  depth: number;
  children: Unit[];
}

/** 상위 조직 이름으로 트리를 만든다. 상위가 없거나 목록에 없으면 최상위 */
function buildTree(rows: ItemRow[]): Unit[] {
  const nodes = rows.map((row) => ({ row, depth: 0, children: [] as Unit[] }));
  const byName = new Map(nodes.map((n) => [trim(n.row.name), n]));
  const roots: Unit[] = [];
  for (const n of nodes) {
    const p = byName.get(trim(n.row.parent));
    if (p && p !== n) p.children.push(n);
    else roots.push(n);
  }
  const out: Unit[] = [];
  const seen = new Set<Unit>();
  const walk = (n: Unit, d: number) => {
    if (seen.has(n)) return;
    seen.add(n);
    n.depth = d;
    out.push(n);
    n.children.forEach((c) => walk(c, d + 1));
  };
  roots.forEach((r) => walk(r, 0));
  nodes.forEach((n) => walk(n, 0)); // 순환으로 빠진 것
  return out;
}

const headcount = (n: Unit): number => {
  const own = parseNumber(n.row.count);
  return (Number.isFinite(own) ? own : 0) + n.children.reduce((a, c) => a + headcount(c), 0);
};

export const orgChart: TemplateDef = {
  id: 'org-chart',
  name: '조직도',
  category: 'org',
  summary: '상위 조직만 적으면 계층을 들여 써서 정리하고, 부문별 인원과 총원을 자동으로 합산하는 조직 현황표',
  about: [
    '상위 조직 이름을 따라 계층 구조를 자동으로 들여 씁니다',
    '부문마다 하위 조직 인원까지 더한 소계를 계산',
    '책임자, 주요 기능을 한 표에서 확인',
    '상위 조직 이름이 목록에 없으면 알려 줘요',
  ],
  risk: 'low',
  fields: [
    F.text('company', '회사명', { required: true, group: '기본 정보' }),
    F.text('ceo', '대표자', { group: '기본 정보' }),
    F.date('baseDate', '기준일', { group: '기본 정보' }),
    F.items(
      'units',
      '조직',
      [
        col('name', '조직명', 'text', { width: 24, required: true }),
        col('parent', '상위 조직', 'text', { width: 18 }),
        col('leader', '책임자', 'text', { width: 14 }),
        col('role', '주요 기능', 'text', { width: 34 }),
        col('count', '인원', 'number', { width: 10 }),
      ],
      { required: true, group: '조직', emptyRows: 6, hint: '최상위 조직은 상위 조직을 비워 두세요' }
    ),
  ],
  build(ctx) {
    const tree = buildTree(ctx.items('units'));
    const total = sumCol(ctx.items('units'), 'count');
    const roots = tree.filter((n) => n.depth === 0);
    // 대표 아래 부문들이 실제 "부문"이므로 최상위가 하나면 그 자식들을 요약한다
    const divisions = roots.length === 1 && roots[0].children.length ? roots[0].children : roots;

    const body: Inline[][][] = tree.map((n) => [
      [{ text: `${n.depth ? '\u3000'.repeat(n.depth - 1) + '└ ' : ''}${n.row.name}`, bold: n.depth === 0 || undefined, field: 'units' }],
      [{ text: trim(n.row.leader), field: 'units' }],
      [{ text: trim(n.row.role), field: 'units' }],
      [{ text: trim(n.row.count) ? `${formatNumber(parseNumber(n.row.count))}명` : '', field: 'units' }],
    ]);
    for (let i = body.length; i < 6; i++) body.push([[{ text: '' }], [{ text: '' }], [{ text: '' }], [{ text: '' }]]);

    // 최상위가 하나면 그 조직이 꼭대기, 여럿이면 회사 이름 아래에 나란히 둔다
    const node = (n: Unit): OrgNode => ({ name: trim(n.row.name), sub: [trim(n.row.leader), trim(n.row.count) ? `${formatNumber(parseNumber(n.row.count))}명` : ''].filter(Boolean).join(' / '), children: n.children.filter((c) => c.depth > n.depth).map(node) });
    const blank = (n: number, children: OrgNode[] = []): OrgNode[] => Array.from({ length: n }, () => ({ name: ' ', children }));
    const top: OrgNode = !roots.length
      ? { name: '대표이사', children: blank(4, blank(3)) }
      : roots.length === 1 && roots[0].children.length
        ? node(roots[0])
        : { name: ctx.s('company') || '회사명', sub: ctx.s('ceo') || undefined, children: roots.map(node) };

    return [
      title('조 직 도'),
      form('meta', [
        formGroup('', [
          [['회사명', [ctx.v('company')]], ['대표자', [ctx.v('ceo')]]],
          [['기준일', [ctx.v('baseDate')]], ['총원', total > 0 ? [{ text: `${formatNumber(total)}명`, bold: true }] : [{ text: '[자동 계산]', placeholder: true }]]],
        ]),
      ]),
      orgGrid('chart', top, 'units'),
      section('tree-h', '1. 조직 구성'),
      { id: 'tree', type: 'table', head: ['조직', '책임자', '주요 기능', '인원'], widths: [30, 16, 42, 12], align: ['left', 'center', 'left', 'right'], rows: body, foot: [{ label: '총원', value: [{ text: `${formatNumber(total)}명`, bold: true }] }] },
      note(ctx, 'tree-note', '※ 인원은 해당 조직에 직접 속한 인원이며, 하위 조직까지 더한 인원은 아래 표에 정리하였다.'),
      section('div-h', '2. 부문별 인원(하위 조직 포함)'),
      table(
        'divisions',
        ['부문', '책임자', '하위 조직', '인원', '구성비'],
        divisions.length
          ? divisions.map((d) => {
              const hc = headcount(d);
              return [trim(d.row.name), trim(d.row.leader), `${d.children.length}개`, `${formatNumber(hc)}명`, total > 0 ? `${barText((hc / total) * 100)} ${Math.round((hc / total) * 100)}%` : ''];
            })
          : [['', '', '', '', '']],
        { widths: [24, 18, 14, 14, 30], align: ['left', 'center', 'center', 'right', 'left'] }
      ),
    ];
  },
  validate(v) {
    const rows = rowsOf(v, 'units');
    const names = rows.map((r) => trim(r.name)).filter(Boolean);
    const set = new Set(names);
    const out: Issue[] = [];
    if (set.size !== names.length) out.push({ level: 'warning', field: 'units', message: '같은 이름의 조직이 두 번 있어요. 계층이 섞일 수 있습니다' });
    rows.forEach((r, i) => {
      const p = trim(r.parent);
      if (p && !set.has(p)) out.push({ level: 'warning', field: 'units', message: `${i + 1}행: 상위 조직 "${p}"이(가) 목록에 없음` });
      if (p && p === trim(r.name)) out.push({ level: 'error', field: 'units', message: `${i + 1}행: 자기 자신을 상위 조직으로 적었어요` });
    });
    return out;
  },
};

/* ══════════════════════════════════════════════
 * 2. 업무분장표
 * ══════════════════════════════════════════════ */

export const roleMatrix: TemplateDef = {
  id: 'role-matrix',
  name: '업무분장표',
  category: 'org',
  summary: '업무별 정, 부 담당자와 주기, 산출물을 정하고 담당자별 업무량을 자동으로 집계하는 분장표',
  about: [
    '업무마다 정 담당과 부 담당을 두어 공백을 막아요',
    '담당자별 정, 부 업무 수를 자동으로 세어 쏠림을 보여 줍니다',
    '대무(代務)와 분장 변경 원칙을 기본 문안으로 포함',
    '정 담당이 비었거나 정, 부가 같은 사람이면 알려 줘요',
  ],
  risk: 'low',
  fields: [
    F.text('dept', '부서명', { required: true, group: '기본 정보' }),
    F.text('manager', '부서장', { group: '기본 정보' }),
    F.date('date', '시행일', { group: '기본 정보' }),
    F.items(
      'tasks',
      '업무',
      [
        col('task', '업무', 'text', { width: 20, required: true }),
        col('detail', '세부 내용', 'text', { width: 30 }),
        col('main', '정 담당', 'text', { width: 11, align: 'center' }),
        col('sub', '부 담당', 'text', { width: 11, align: 'center' }),
        col('cycle', '주기', 'text', { width: 9, align: 'center' }),
        col('output', '산출물', 'text', { width: 14 }),
      ],
      { required: true, group: '업무', emptyRows: 8 }
    ),
  ],
  build(ctx) {
    const rows = ctx.items('tasks');
    const load = new Map<string, { main: string[]; sub: string[] }>();
    for (const r of rows) {
      for (const k of ['main', 'sub'] as const) {
        const name = trim(r[k]);
        if (!name) continue;
        const cur = load.get(name) ?? { main: [], sub: [] };
        cur[k].push(trim(r.task));
        load.set(name, cur);
      }
    }
    const loadRows = [...load.entries()].sort((a, b) => b[1].main.length - a[1].main.length || b[1].sub.length - a[1].sub.length);
    return [
      approval(['담당', '부서장']),
      title('업 무 분 장 표'),
      form('meta', [
        formGroup('', [
          [['부서', [ctx.v('dept')]], ['부서장', [ctx.v('manager')]]],
          [['시행일', [ctx.v('date')]], ['업무 수', rows.length ? [{ text: `${rows.length}건` }] : [{ text: '[자동 계산]', placeholder: true }]]],
        ]),
      ]),
      section('h-1', '1. 업무 분장'),
      itemsTable(ctx, 'tasks', 'tasks', { numbered: true }),
      section('h-2', '2. 담당자별 업무'),
      table(
        'load',
        ['담당자', '정 담당 업무', '부 담당 업무', '합계'],
        loadRows.length
          ? loadRows.map(([n, c]) => [n, c.main.join('\n'), c.sub.join('\n'), `정 ${c.main.length}, 부 ${c.sub.length}`])
          : Array.from({ length: 3 }, () => ['', '', '', '']),
        { widths: [16, 34, 34, 16], align: ['center', 'left', 'left', 'center'] }
      ),
      section('h-3', '3. 운영 원칙'),
      circled(ctx, 'rules', [
        '정 담당은 업무의 처리와 결과에 책임을 지고, 부 담당은 정 담당이 자리를 비운 동안 업무를 대신 처리한다.',
        '부 담당이 대신 처리한 업무는 정 담당이 복귀한 뒤 처리 내용과 남은 일을 공유한다.',
        '표에 없는 업무가 생기면 {{manager|부서장}}이 담당자를 정하고 이 표에 반영한다.',
        '조직 변경, 인력 변동이 있거나 업무가 크게 바뀌면 업무 분장을 다시 정한다.',
      ]),
    ];
  },
  validate(v) {
    return rowsOf(v, 'tasks').flatMap((r, i): Issue[] => {
      const out: Issue[] = [];
      if (trim(r.task) && !trim(r.main)) out.push({ level: 'warning', field: 'tasks', message: `${i + 1}행: 정 담당이 비어 있어요` });
      if (trim(r.main) && trim(r.main) === trim(r.sub)) out.push({ level: 'warning', field: 'tasks', message: `${i + 1}행: 정 담당과 부 담당이 같은 사람` });
      return out;
    });
  },
};

/* ══════════════════════════════════════════════
 * 3. 결재권한표(위임전결 규정)
 * ══════════════════════════════════════════════ */

const money = (s: string) => {
  const n = parseNumber(s);
  return Number.isFinite(n) && n > 0 ? formatWon(n) : '';
};

export const approvalAuthority: TemplateDef = {
  id: 'approval-authority',
  retired: true,
  name: '결재권한표',
  category: 'org',
  summary: '용어 정의, 전결, 대결, 후결 원칙과 안건, 금액 구간별 결재권자 표를 갖춘 위임전결 규정',
  about: [
    '기안, 검토, 합의, 전결, 대결, 후결을 조항으로 정의',
    '안건별 금액 구간과 기안, 검토, 전결권자를 한 표에',
    '금액 구간이 거꾸로이거나 전결권자가 비면 알려 줘요',
    '표에 없는 안건과 금액을 나눈 결재를 막는 조항 포함',
  ],
  risk: 'low',
  fields: [
    F.text('company', '회사명', { required: true, group: '기본 정보' }),
    F.text('topRole', '최종 결재권자', { group: '기본 정보', default: '대표이사' }),
    F.date('effective', '시행일', { group: '기본 정보' }),
    F.items(
      'rules',
      '결재 기준',
      [
        col('area', '구분', 'text', { width: 12, align: 'center' }),
        col('item', '안건', 'text', { width: 24, required: true }),
        col('min', '금액 이상', 'money', { width: 13 }),
        col('max', '금액 미만', 'money', { width: 13 }),
        col('draft', '기안', 'text', { width: 10, align: 'center' }),
        col('review', '검토, 합의', 'text', { width: 13, align: 'center' }),
        col('final', '전결권자', 'text', { width: 12, align: 'center', required: true }),
      ],
      { required: true, group: '결재 기준', emptyRows: 8 }
    ),
  ],
  build(ctx) {
    const art = articles(ctx, 'a');
    const rows = ctx.items('rules');
    const body: Inline[][][] = rows.map((r, i) => [
      [{ text: String(i + 1) }],
      [{ text: trim(r.area), field: 'rules' }],
      [{ text: trim(r.item), field: 'rules' }],
      [{ text: [money(r.min) && `${money(r.min)} 이상`, money(r.max) && `${money(r.max)} 미만`].filter(Boolean).join('\n') || '금액 무관', field: 'rules' }],
      [{ text: trim(r.draft), field: 'rules' }],
      [{ text: trim(r.review), field: 'rules' }],
      [{ text: trim(r.final), bold: true, field: 'rules' }],
    ]);
    for (let i = body.length; i < 8; i++) body.push(Array.from({ length: 7 }, () => [{ text: '' }]));
    return [
      title('결재권한표'),
      kv(ctx, 'meta', [
        ['회사명', 'company'],
        ['시행일', 'effective'],
      ]),
      chapter('ch1', '제1장 위임전결 원칙'),
      ...art('purpose', '목적', '이 규정은 {{company|회사}}의 업무 처리에 관한 결재 권한을 위임하여 책임을 분명히 하고 의사결정을 빠르게 함을 목적으로 한다.'),
      ...art('def', '용어의 정의', [
        '이 규정에서 쓰는 용어의 뜻은 다음과 같다.',
        [
          '기안: 처리할 안건의 내용을 문서로 작성하는 것',
          '검토: 기안 내용의 타당성과 규정 준수 여부를 확인하는 것',
          '합의: 관련 부서가 안건 내용에 의견을 내고 동의하는 것',
          '전결: 최종 결재권자로부터 위임받은 사람이 자기 책임으로 최종 결재하는 것',
          '대결: 결재권자가 자리에 없을 때 그 직무를 대리하는 사람이 대신 결재하는 것',
          '후결: 긴급한 사유로 먼저 처리하고 사후에 결재를 받는 것',
        ],
      ]),
      ...art('principle', '전결 원칙', [
        '전결권자는 별표의 결재 기준에 따라 결재하며, 그 결과에 대하여 책임을 진다.',
        '하나의 거래나 사업을 나누어 전결 금액 아래로 낮추는 방식의 결재는 할 수 없다.',
        '금액은 부가가치세를 포함한 총액을 기준으로 하며, 여러 해에 걸친 계약은 전체 기간의 총액으로 판단한다.',
        '별표에 없는 안건이나 판단이 어려운 안건은 {{topRole}}이 결재한다.',
      ]),
      ...art('proxy', '대결', '결재권자가 출장, 휴가 등으로 자리에 없는 경우 바로 아래 직위자가 대결할 수 있다. 다만, 중요한 안건은 결재권자가 복귀한 뒤 지체 없이 보고한다.'),
      ...art('after', '후결', '긴급한 사유로 정상적인 결재를 받을 수 없는 경우 먼저 처리한 뒤 3영업일 이내에 결재를 받아야 하며, 긴급 사유를 문서에 적는다.'),
      chapter('ch2', '제2장 결재 기준(별표)'),
      { id: 'rules', type: 'table', head: ['No', '구분', '안건', '금액 기준', '기안', '검토, 합의', '전결권자'], widths: [6, 11, 25, 20, 10, 14, 14], align: ['center', 'center', 'left', 'left', 'center', 'center', 'center'], rows: body },
      note(ctx, 'rules-note', '※ 금액 기준을 비워 두면 금액과 관계없이 적용합니다. 검토, 합의 칸에는 반드시 거쳐야 할 부서나 직위를 적습니다.'),
      chapter('ch3', '부칙'),
      ...art('effective', '시행일', '이 규정은 {{effective|시행일}}부터 시행한다.'),
    ];
  },
  validate(v) {
    return rowsOf(v, 'rules').flatMap((r, i): Issue[] => {
      const out: Issue[] = [];
      const a = parseNumber(r.min);
      const b = parseNumber(r.max);
      if (Number.isFinite(a) && Number.isFinite(b) && a >= b) out.push({ level: 'warning', field: 'rules', message: `${i + 1}행: 금액 구간이 거꾸로입니다` });
      if (trim(r.item) && !trim(r.final)) out.push({ level: 'error', field: 'rules', message: `${i + 1}행: 전결권자가 비어 있어요` });
      return out;
    });
  },
};

/* ══════════════════════════════════════════════
 * 4. 출장/여비 규정
 * ══════════════════════════════════════════════ */

export const travelPolicy: TemplateDef = {
  id: 'travel-policy',
  name: '출장/여비 규정',
  category: 'org',
  summary: '출장 승인, 여비 구분, 직급별 지급 기준표, 자가용 유류비, 가지급과 정산, 감액 기준까지 갖춘 여비 규정',
  about: [
    '직급별 숙박비, 일비, 식비, 교통 등급을 표로 정리',
    '당일 출장 일비, 숙박 제공 시 감액 같은 실무 기준을 미리 넣어 둡니다',
    '자가용 이용 시 km당 금액, 가지급금과 정산 기한 조항 포함',
    '숙박비보다 일비가 큰 등 기준표가 어색하면 알려 줘요',
  ],
  risk: 'low',
  fields: [
    F.text('company', '회사명', { required: true, group: '기본 정보' }),
    F.date('effective', '시행일', { group: '기본 정보' }),
    F.num('settleDays', '정산 기한(복귀 후 일)', { group: '기준', default: '7' }),
    F.money('mileage', '자가용 유류비(km당)', { group: '기준', default: '250' }),
    F.items(
      'rates',
      '직급별 기준',
      [
        col('grade', '직급', 'text', { width: 20, required: true }),
        col('lodging', '숙박비(1박 한도)', 'money', { width: 20 }),
        col('daily', '일비(1일)', 'money', { width: 16 }),
        col('meal', '식비(1일)', 'money', { width: 16 }),
        col('transport', '교통 등급', 'text', { width: 20 }),
      ],
      { required: true, group: '기준표', emptyRows: 4 }
    ),
  ],
  build(ctx) {
    const art = articles(ctx, 't');
    return [
      title('출장 및 여비 규정'),
      approval(['작성', '검토', '승인']),
      form('meta', [
        formGroup('', [
          [['회사명', [ctx.v('company')]], ['시행일', [ctx.v('effective', '시행일')]]],
          [['정산 기한', [{ text: `복귀 후 ${ctx.s('settleDays') || '7'}일 이내`, field: 'settleDays' }]], ['자가용 유류비', [ctx.v('mileage'), { text: ' / km' }]]],
        ]),
      ]),
      chapter('ch1', '제1장 총칙'),
      ...art('purpose', '목적', '이 규정은 {{company|회사}} 임직원의 국내 출장 절차와 여비 지급 기준을 정하여 출장 업무를 효율적으로 수행하게 함을 목적으로 한다.'),
      ...art('def', '정의', [
        '"출장"이란 업무 수행을 위하여 소속 근무지를 벗어나 다른 지역으로 이동하는 것을 말한다.',
        '"당일 출장"은 숙박 없이 그날 복귀하는 출장을, "숙박 출장"은 1박 이상 숙박하는 출장을 말한다.',
        '근무지와 같은 시, 군 안에서의 외근은 출장으로 보지 않는다.',
      ]),
      ...art('apply', '출장 신청과 승인', [
        '출장자는 출장 전에 목적, 기간, 행선지, 예상 경비를 적은 출장 신청서를 작성하여 소속 부서장의 승인을 받는다.',
        '긴급한 출장은 구두로 승인받고 출장 후 2영업일 이내에 신청서를 낸다.',
        '출장자는 복귀 후 출장 보고서를 작성하여 부서장에게 보고한다.',
      ]),
      chapter('ch2', '제2장 여비'),
      ...art('kinds', '여비의 구분', ['여비는 다음과 같이 구분한다.', ['교통비: 출발지에서 목적지까지의 왕복 운임과 현지 이동비', '숙박비: 숙박 출장 시 실제 숙박에 든 비용', '일비: 출장 중 현지 통신비, 잡비 등에 충당하는 정액', '식비: 출장 기간 중 식사 비용']]),
      ...art('rates', '지급 기준', '여비는 아래 직급별 기준에 따라 지급한다. 숙박비는 한도 안에서 실비로, 일비와 식비는 정액으로 지급한다.'),
      itemsTable(ctx, 'rates', 'rates'),
      ...art('transport', '교통비', [
        '교통비는 기준표의 교통 등급 범위에서 실제 운임을 지급한다.',
        '부득이하게 자가용을 이용한 경우 왕복 운행 거리 1km당 {{mileage}}을 유류비로 지급하며, 통행료와 주차비는 실비로 지급한다.',
        '택시는 대중교통을 이용하기 어려운 경우에 한하여 실비로 지급한다.',
      ]),
      ...art('reduce', '여비의 조정', [
        '당일 출장은 일비의 50%를 지급하고 숙박비는 지급하지 않는다.',
        '회사나 거래처가 숙박, 식사, 차량을 제공한 경우 해당 비용은 지급하지 않는다.',
        '친지 집 등에서 숙박하여 숙박비가 들지 않은 경우 숙박비는 지급하지 않는다.',
      ]),
      chapter('ch3', '제3장 가지급과 정산'),
      ...art('advance', '가지급금', '출장자는 예상 여비의 범위에서 가지급금을 신청할 수 있으며, 가지급금은 정산할 때 공제한다.'),
      ...art('settle', '정산', [
        '출장자는 복귀 후 {{settleDays}}일 이내에 영수증, 탑승권 등 증빙을 첨부하여 여비를 정산한다.',
        '정산 기한을 넘기거나 증빙이 없는 비용은 지급하지 않을 수 있다.',
        '가지급금이 실제 여비보다 많으면 정산일에 차액을 반납한다.',
      ]),
      ...art('except', '예외 승인', '기준을 넘는 비용이 불가피한 경우 사전에 대표이사의 승인을 받아야 하며, 사후에는 사유서를 첨부한다.'),
      chapter('ch4', '부칙'),
      ...art('effective', '시행일', '이 규정은 {{effective|시행일}}부터 시행한다.'),
      section('rev-h', '제정 및 개정 이력'),
      table('revisions', ['차수', '시행일', '주요 내용', '승인'], [['제정', [ctx.v('effective', '시행일')], '규정 제정', ''], ['', '', '', ''], ['', '', '', '']], {
        widths: [14, 26, 44, 16],
        align: ['center', 'center', 'left', 'center'],
      }),
    ];
  },
  validate(v) {
    return rowsOf(v, 'rates').flatMap((r, i): Issue[] => {
      const lodging = parseNumber(r.lodging);
      const daily = parseNumber(r.daily);
      return Number.isFinite(lodging) && Number.isFinite(daily) && daily > lodging
        ? [{ level: 'info', field: 'rates', message: `${i + 1}행: 일비가 숙박비 한도보다 커요. 금액을 확인해 주세요` }]
        : [];
    });
  },
};

/* ══════════════════════════════════════════════
 * 5. 경비 지출 규정
 * ══════════════════════════════════════════════ */

export const expensePolicy: TemplateDef = {
  id: 'expense-policy',
  name: '경비 지출 규정',
  category: 'org',
  summary: '지출 원칙, 사전 품의 기준, 항목별 한도와 승인자, 법인카드 사용 제한, 적격증빙과 정산 절차를 정한 규정',
  about: [
    '경비 항목별 1회 한도, 승인자, 필요한 증빙을 표로 정리',
    '사전 품의 금액과 적격증빙 기준 금액을 입력값으로 반영',
    '법인카드 금지 업종, 분할 결제 금지, 분실 신고를 조항으로',
    '접대비 3만원 초과 적격증빙 같은 세법 기준을 반영했어요',
  ],
  risk: 'low',
  fields: [
    F.text('company', '회사명', { required: true, group: '기본 정보' }),
    F.date('effective', '시행일', { group: '기본 정보' }),
    F.money('preApproveOver', '사전 품의 기준(이상)', { group: '기준', default: '500000' }),
    F.money('receiptOver', '적격증빙 필수(초과)', { group: '기준', default: '30000' }),
    F.items(
      'limits',
      '항목별 한도',
      [
        col('item', '경비 항목', 'text', { width: 22, required: true }),
        col('limit', '1회 한도', 'money', { width: 16 }),
        col('approver', '승인자', 'text', { width: 16, align: 'center' }),
        col('proof', '증빙', 'text', { width: 30 }),
      ],
      { required: true, group: '한도표', emptyRows: 5 }
    ),
  ],
  build(ctx) {
    const art = articles(ctx, 'e');
    return [
      title('경비 지출 규정'),
      approval(['작성', '검토', '승인']),
      form('meta', [
        formGroup('', [
          [['회사명', [ctx.v('company')]], ['시행일', [ctx.v('effective', '시행일')]]],
          [['사전 품의', [ctx.v('preApproveOver'), { text: ' 이상' }]], ['적격증빙', [ctx.v('receiptOver'), { text: ' 초과' }]]],
        ]),
      ]),
      chapter('ch1', '제1장 총칙'),
      ...art('purpose', '목적', '이 규정은 {{company|회사}}의 경비 지출 기준과 절차를 정하여 예산을 투명하고 효율적으로 집행함을 목적으로 한다.'),
      ...art('scope', '적용 범위', '이 규정은 임직원이 업무 수행을 위하여 지출하는 모든 경비에 적용한다. 출장 여비는 출장 및 여비 규정을 따른다.'),
      ...art('principle', '지출 원칙', [
        '경비는 업무와 직접 관련된 경우에만 지출하며, 개인 용도로 쓰지 않는다.',
        '가능하면 법인카드를 사용하고, 현금 지출은 최소화한다.',
        '같은 목적의 지출을 나누어 한도나 승인 기준을 피하지 않는다.',
      ]),
      chapter('ch2', '제2장 지출 절차'),
      ...art('pre', '사전 품의', '1건 {{preApproveOver}} 이상의 지출은 사전에 품의서를 작성하여 승인권자의 결재를 받은 후 집행한다.'),
      ...art('limits', '항목별 한도', '경비 항목별 1회 한도와 승인자, 필요한 증빙은 아래 표와 같다. 한도를 넘는 지출은 사전에 대표이사의 승인을 받는다.'),
      itemsTable(ctx, 'limits', 'limits'),
      ...art('card', '법인카드 사용', [
        '법인카드는 업무 목적에만 사용하며, 다음 각 호의 사용을 금지한다.',
        ['유흥업소, 사행업소 등 업무와 관련 없는 업종에서의 사용', '개인적인 물품 구매나 가족, 지인을 위한 사용', '한도를 피하기 위한 분할 결제', '현금 서비스와 상품권 구매(사전 승인을 받은 경우는 제외)'],
        '법인카드를 잃어버리거나 도난당한 경우 즉시 카드사와 회계 담당 부서에 알린다.',
      ]),
      ...art('proof', '적격증빙', [
        '{{receiptOver}}을 넘는 지출은 세금계산서, 계산서, 신용카드 매출전표, 현금영수증 중 하나를 갖춘다.',
        '경조사비는 청첩장, 부고 등 증빙으로 갈음할 수 있다.',
        '증빙을 갖추기 어려운 경우 지출결의서에 사유를 적고 부서장의 확인을 받는다.',
      ]),
      ...art('settle', '개인 선지출 정산', '개인이 먼저 지출한 경비는 지출일이 속한 달의 말일까지 증빙을 첨부하여 정산을 신청하며, 회사는 확인 후 다음 달 급여일까지 지급한다.'),
      chapter('ch3', '제3장 관리'),
      ...art('audit', '점검', '회계 담당 부서는 매월 경비 지출 내역을 점검하고 이상 거래를 대표이사에게 보고한다.'),
      ...art('misuse', '부당 지출의 처리', '이 규정을 위반한 지출은 회사가 환수할 수 있으며, 고의나 반복적인 위반은 취업규칙에 따라 징계할 수 있다.'),
      chapter('ch4', '부칙'),
      ...art('effective', '시행일', '이 규정은 {{effective|시행일}}부터 시행한다.'),
      section('rev-h', '제정 및 개정 이력'),
      table('revisions', ['차수', '시행일', '주요 내용', '승인'], [['제정', [ctx.v('effective', '시행일')], '규정 제정', ''], ['', '', '', ''], ['', '', '', '']], {
        widths: [14, 26, 44, 16],
        align: ['center', 'center', 'left', 'center'],
      }),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    if (numOf(v, 'receiptOver') > 30000) out.push({ level: 'info', field: 'receiptOver', message: '세법상 접대비는 3만원을 넘으면 적격증빙이 있어야 비용으로 인정돼요' });
    return out;
  },
};

export const ORG = [orgChart, roleMatrix, approvalAuthority, travelPolicy, expensePolicy];

/* ── 예시 값 ──────────────────────────────────── */

export const ORG_SAMPLES: Record<string, Values> = {
  'org-chart': {
    company: '새벽솔루션', ceo: '박서준', baseDate: '2026-12-22',
    units: [
      { name: '대표이사', leader: '박서준', role: '경영 총괄', count: '1' },
      { name: '제품본부', parent: '대표이사', leader: '이도윤', role: '서비스 기획, 개발, 디자인', count: '1' },
      { name: '개발팀', parent: '제품본부', leader: '한지후', role: '웹, 앱 개발과 운영', count: '7' },
      { name: '디자인팀', parent: '제품본부', leader: '최유나', role: '제품, 브랜드 디자인', count: '3' },
      { name: '영업본부', parent: '대표이사', leader: '김하늘', role: '고객 발굴과 계약', count: '1' },
      { name: '영업팀', parent: '영업본부', leader: '오세린', role: '기업 고객 영업', count: '5' },
      { name: '경영지원팀', parent: '대표이사', leader: '정하은', role: '인사, 재무, 총무', count: '3' },
    ],
  },
  'role-matrix': {
    dept: '경영지원팀', manager: '정하은', date: '2027-01-01',
    tasks: [
      { task: '급여 관리', detail: '근태 마감, 급여 계산, 명세서 발송', main: '정하은', sub: '윤가람', cycle: '월', output: '급여대장' },
      { task: '4대 보험', detail: '취득, 상실 신고와 보험료 확인', main: '윤가람', sub: '정하은', cycle: '수시', output: '신고 내역' },
      { task: '채용 운영', detail: '공고 게시, 면접 일정, 입사 서류', main: '윤가람', sub: '서도현', cycle: '수시', output: '채용 현황표' },
      { task: '경비 정산', detail: '법인카드 내역 확인, 개인 경비 지급', main: '서도현', sub: '윤가람', cycle: '월', output: '지출결의서' },
      { task: '자산 관리', detail: '노트북, 비품 등록과 연 1회 실사', main: '서도현', sub: '정하은', cycle: '분기', output: '자산대장' },
      { task: '부가세 신고 준비', detail: '매출, 매입 자료 정리 후 세무사 전달', main: '정하은', sub: '서도현', cycle: '분기', output: '신고 자료' },
    ],
  },
  'approval-authority': {
    company: '새벽솔루션', effective: '2027-01-01',
    rules: [
      { area: '구매', item: '비품, 소모품 구매', max: '1000000', draft: '담당', review: '경영지원', final: '팀장' },
      { area: '구매', item: '비품, 소모품 구매', min: '1000000', max: '10000000', draft: '담당', review: '경영지원', final: '본부장' },
      { area: '계약', item: '매출, 용역 계약 체결', min: '30000000', draft: '담당', review: '경영지원, 법무', final: '대표이사' },
      { area: '인사', item: '채용 확정', draft: '팀장', review: '경영지원', final: '대표이사' },
      { area: '인사', item: '휴가 승인', draft: '본인', final: '팀장' },
      { area: '재무', item: '법인카드 한도 변경', draft: '경영지원', review: '본부장', final: '대표이사' },
    ],
  },
  'travel-policy': {
    company: '새벽솔루션', effective: '2027-01-01',
    rates: [
      { grade: '임원', lodging: '150000', daily: '40000', meal: '45000', transport: 'KTX 특실, 항공 일반석' },
      { grade: '팀장', lodging: '120000', daily: '30000', meal: '35000', transport: 'KTX 일반실' },
      { grade: '팀원', lodging: '100000', daily: '25000', meal: '30000', transport: 'KTX 일반실' },
    ],
  },
  'expense-policy': {
    company: '새벽솔루션', effective: '2027-01-01',
    limits: [
      { item: '식대(야근, 주말 근무)', limit: '15000', approver: '팀장', proof: '카드 전표' },
      { item: '회의비, 다과', limit: '100000', approver: '팀장', proof: '카드 전표, 참석자 명단' },
      { item: '거래처 접대', limit: '300000', approver: '본부장', proof: '카드 전표, 접대 대상' },
      { item: '도서, 교육', limit: '200000', approver: '팀장', proof: '영수증, 수료증' },
      { item: '경조사비', limit: '100000', approver: '경영지원팀장', proof: '청첩장, 부고' },
    ],
  },
};
