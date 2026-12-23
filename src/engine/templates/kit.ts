/** 템플릿 작성 도구. 블록 id는 템플릿 안에서 의미 있는 고정 키로 준다(편집기와 AI 부분 수정이 이 id로 위치를 찾는다). */
import type { Block, BuildCtx, CellPara, FieldDef, FormCell, FormGroup, Inline, ItemColumn, KvRow } from '../types';
import { cellText } from '../build';
import { localePack } from '../locale';
import { pack } from '../compose';
import { amountInWords, formatNumber, formatWon, parseDate, parseNumber } from '../format';

/* ── 필드 ─────────────────────────────────────── */

type FieldOpts = Partial<Omit<FieldDef, 'id' | 'label' | 'type'>>;

export const F = {
  text: (id: string, label: string, o: FieldOpts = {}): FieldDef => ({ id, label, type: 'text', ...o }),
  area: (id: string, label: string, o: FieldOpts = {}): FieldDef => ({ id, label, type: 'textarea', ...o }),
  date: (id: string, label: string, o: FieldOpts = {}): FieldDef => ({ id, label, type: 'date', ...o }),
  num: (id: string, label: string, o: FieldOpts = {}): FieldDef => ({ id, label, type: 'number', ...o }),
  money: (id: string, label: string, o: FieldOpts = {}): FieldDef => ({ id, label, type: 'money', ...o }),
  email: (id: string, label: string, o: FieldOpts = {}): FieldDef => ({ id, label, type: 'email', ...o }),
  phone: (id: string, label: string, o: FieldOpts = {}): FieldDef => ({ id, label, type: 'phone', ...o }),
  bizno: (id: string, label: string, o: FieldOpts = {}): FieldDef => ({ id, label, type: 'bizno', ...o }),
  select: (id: string, label: string, options: Array<[string, string]>, o: FieldOpts = {}): FieldDef => ({
    id,
    label,
    type: 'select',
    options: options.map(([value, l]) => ({ value, label: l })),
    default: options[0]?.[0],
    ...o,
  }),
  items: (id: string, label: string, columns: ItemColumn[], o: FieldOpts = {}): FieldDef => ({
    id,
    label,
    type: 'items',
    columns,
    emptyRows: 3,
    ...o,
  }),
};

export const col = (
  id: string,
  label: string,
  type: ItemColumn['type'] = 'text',
  o: Partial<ItemColumn> = {}
): ItemColumn => ({
  id,
  label,
  type,
  align: type === 'money' || type === 'number' ? 'right' : type === 'date' ? 'center' : 'left',
  ...o,
});

/* ── 블록 ─────────────────────────────────────── */

export const title = (text: string, sub?: string): Block => ({ id: 'title', type: 'title', text, sub });
export const heading = (id: string, text: string): Block => ({ id, type: 'heading', text });

export const para = (ctx: BuildCtx, id: string, text: string, align?: 'left' | 'center' | 'right'): Block => ({
  id,
  type: 'paragraph',
  runs: ctx.t(text),
  align,
});

export const kv = (ctx: BuildCtx, id: string, pairs: Array<[string, string]>, cols: 1 | 2 = 2): Block => ({
  id,
  type: 'kv',
  cols,
  rows: pairs.map(([label, field]): KvRow => ({ label, value: [ctx.v(field, label)] })),
});

/** 여러 줄 입력 필드를 목록 블록으로. 비어 있으면 자리 표시 한 줄 */
export const lines = (ctx: BuildCtx, id: string, field: string, ordered = false): Block => {
  const raw = ctx.s(field);
  const items = raw
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
  return {
    id,
    type: 'list',
    ordered,
    items: items.length ? items.map((t) => [{ text: t, field }]) : [[ctx.v(field)]],
  };
};

/** 여러 줄 입력 필드를 문단으로 */
export const textOf = (ctx: BuildCtx, id: string, field: string): Block => ({
  id,
  type: 'paragraph',
  runs: [ctx.v(field)],
});

/** 고정 문구 목록(조항 본문 등). {{필드}} 치환 지원 */
export const bullets = (ctx: BuildCtx, id: string, texts: string[], ordered = false): Block => ({
  id,
  type: 'list',
  ordered,
  items: texts.map((t) => ctx.t(t)),
});

/** 조항: [제목, 본문] 목록 → 제목 + 본문 블록 */
export const clauses = (ctx: BuildCtx, prefix: string, list: Array<[string, string | string[]]>, start = 1): Block[] =>
  list.flatMap(([h, body], i) => {
    const n = i + start;
    const head = heading(`${prefix}-${n}`, `제${n}조 (${h})`);
    if (Array.isArray(body)) return [head, bullets(ctx, `${prefix}-${n}-b`, body, true)];
    return [head, para(ctx, `${prefix}-${n}-b`, body)];
  });

/** 표 안 날짜는 칸이 좁아 짧게 쓴다(2026.12.22, 12/22/2026, 2026/12/22) */
const dateCell = (ctx: BuildCtx, type: string, raw?: string) => {
  const iso = type === 'date' ? parseDate(raw ?? '') : null;
  return iso ? localePack(ctx.locale).cellDate(iso) : undefined;
};

/** 반복 행 표. 빈 행은 emptyRows만큼 채워 양식 모양을 유지한다 */
export const itemsTable = (
  ctx: BuildCtx,
  id: string,
  field: string,
  o: { numbered?: boolean; foot?: KvRow[]; fill?: boolean; join?: boolean; merge?: number; cap?: string; extra?: Array<{ label: string; width?: number; align?: 'left' | 'center' | 'right'; value: (row: Record<string, string>) => string }> } = {}
): Block => {
  const def = ctx.field(field);
  const cols = def?.columns ?? [];
  const rows = ctx.items(field);
  const head = [...(o.numbered ? ['No'] : []), ...cols.map((c) => c.label), ...(o.extra ?? []).map((e) => e.label)];
  const widths = [...(o.numbered ? [7] : []), ...cols.map((c) => c.width ?? 15), ...(o.extra ?? []).map((e) => e.width ?? 15)];
  const align = [
    ...(o.numbered ? (['center'] as const) : []),
    ...cols.map((c) => c.align ?? 'left'),
    ...(o.extra ?? []).map((e) => e.align ?? 'right'),
  ];
  const body: Inline[][][] = rows.map((r, i) => [
    ...(o.numbered ? [[{ text: String(i + 1) }]] : []),
    ...cols.map((c) => [{ text: dateCell(ctx, c.type, r[c.id]) ?? cellText(c.type, r[c.id], localePack(ctx.locale)), field }]),
    ...(o.extra ?? []).map((e) => [{ text: e.value(r) }]),
  ]);
  // 아무것도 안 넣은 빈 양식에는 합계 0을 찍지 않는다
  const foot = rows.length ? o.foot : o.foot?.map((f) => ({ ...f, value: [{ text: '' }] }));
  const empty = Math.max(0, (def?.emptyRows ?? 3) - body.length);
  for (let i = 0; i < empty; i++) body.push(head.map(() => [{ text: '' }]));
  return { id, type: 'table', head, widths, align: [...align], rows: body, foot, fill: o.fill, join: o.join, merge: o.merge, cap: o.cap };
};

export const approval = (roles: string[] = ['담당', '팀장', '대표']): Block => ({ id: 'approval', type: 'approval', roles });

export const callout = (id: string, label: string, value: Inline[]): Block => ({ id, type: 'callout', label, value });

/** 필드가 ''인 줄은 손으로 쓰는 빈 칸이다 */
export const signature = (
  ctx: BuildCtx,
  dateField: string | null,
  parties: Array<{ title: string; lines: Array<[string, string]>; self?: boolean }>,
  to?: Inline[]
): Block => ({
  id: 'signature',
  type: 'signature',
  date: dateField ? [ctx.v(dateField)] : undefined,
  parties: parties.map((p) => ({ title: p.title, self: p.self, lines: p.lines.map(([label, f]) => ({ label, value: f ? [ctx.v(f, label || undefined)] : [{ text: '' }] })) })),
  to,
});

/** 회사 이름을 가운데 크게 쓰는 발급, 청구 서명란 */
export const issuerSignature = (ctx: BuildCtx, dateField: string, company: string, ceo: string, info?: Inline[]): Block => ({
  id: 'signature',
  type: 'signature',
  date: [ctx.v(dateField)],
  parties: [{ title: '', self: true, lines: [] }],
  issuer: { name: [ctx.v(company, '상호')], rep: [{ text: `${repTitle(ctx.s(company))} ` }, ctx.v(ceo, '대표자')], info },
});

/** 묶음 표. 줄마다 [이름, 값] 한 쌍 또는 두 쌍. 본문 칸은 bodyCell, longCell로 만든 것을 그대로 넣는다 */
export type Pair = [string, Inline[], 'seal'?];
export const formGroup = (label: string, rows: Array<Array<Pair | FormCell>>): FormGroup => ({
  label: label || undefined,
  rows: rows.map((r) => r.map((c) => (Array.isArray(c) ? { label: c[0], value: c[1], seal: c[2] === 'seal' || undefined } : c))),
});
/** [이름, 입력 칸] 목록을 묶음 표로. 짧은 값은 둘씩, 주소처럼 긴 값은 한 줄 */
export const pairRows = (ctx: BuildCtx, pairs: Array<[string, string]>): FormCell[][] => pack(pairs.map(([label, f]) => ({ label, value: [ctx.v(f, label)] })));

/** 여러 줄 입력을 칸 안 문단으로. 앞에 번호나 -가 있으면 그대로 내어쓰고, 없으면 mark를 붙인다 */
export const parasOf = (ctx: BuildCtx, field: string, mark: '-' | '1.' | '' = '-'): CellPara[] => {
  const raw = ctx.s(field).split('\n').map((l) => l.trim()).filter(Boolean);
  if (!raw.length) return [{ runs: [ctx.v(field)] }];
  return raw.map((l, i) => {
    const m = /^([-*•]|\d+[.)])\s*(.*)$/.exec(l);
    const text = m ? m[2] : l;
    const own = m ? (/\d/.test(m[1]) ? m[1].replace(')', '.') : '-') : mark === '1.' ? `${i + 1}.` : mark;
    return { runs: [{ text, field }], mark: raw.length > 1 || m ? own || undefined : undefined };
  });
};
/** 본문을 쓰는 큰 칸. tall은 최소 높이(mm)이고, 한 장에 자리가 남으면 늘어난다 */
export const bodyCell = (ctx: BuildCtx, label: string, field: string, tall?: number, mark: '-' | '1.' | '' = '-'): FormCell => ({ label, value: [], paras: parasOf(ctx, field, mark), tall });
export const textCell = (ctx: BuildCtx, label: string, texts: string[], o: { tall?: number; mark?: '-' | '1.' | '' } = {}): FormCell => ({
  label,
  value: [],
  paras: texts.map((t, i) => ({ runs: ctx.t(t), mark: o.mark === '1.' ? `${i + 1}.` : o.mark || undefined })),
  tall: o.tall,
});
/** 줄 전체를 차지하는 소제목 띠 */
export const barRow = (text: string): FormCell[] => [{ label: '', value: [{ text }], bar: true }];

export const form = (id: string, groups: FormGroup[]): Block => ({ id, type: 'form', groups });

/** 회사 이름에 맞는 대표자 호칭. 주식회사와 유한회사만 대표이사라고 쓴다 */
export const repTitle = (company: string) => (/주식회사|유한회사|\(주\)|㈜|\(유\)/.test(company) ? '대표이사' : '대표');

/** 숫자 칸 줄 */
export const stats = (id: string, items: Array<{ label: string; value: Inline[] | string; sub?: string; accent?: boolean }>): Block => ({
  id,
  type: 'stats',
  items: items.map((it) => ({ ...it, value: typeof it.value === 'string' ? [{ text: it.value }] : it.value })),
});

/** 요약 상자 */
export const summary = (id: string, label: string, items: Inline[][]): Block => ({ id, type: 'summary', label, items });

/* ── 금액 계산 ─────────────────────────────────── */

export interface Totals {
  supply: number;
  vat: number;
  total: number;
}

/** 수량 × 단가 합계와 부가세. vatMode: 'separate'(별도 10%) | 'included'(포함) | 'none'(면세) */
export function totals(rows: Array<Record<string, string>>, qty: string, price: string, vatMode: string): Totals {
  let sum = 0;
  for (const r of rows) {
    const q = parseNumber(r[qty]);
    const p = parseNumber(r[price]);
    if (Number.isFinite(q) && Number.isFinite(p)) sum += q * p;
  }
  sum = Math.round(sum);
  if (vatMode === 'included') {
    const supply = Math.round(sum / 1.1);
    return { supply, vat: sum - supply, total: sum };
  }
  if (vatMode === 'none') return { supply: sum, vat: 0, total: sum };
  const vat = Math.floor(sum * 0.1);
  return { supply: sum, vat, total: sum + vat };
}

export const lineAmount = (qty: string, price: string) => (r: Record<string, string>) => {
  const q = parseNumber(r[qty]);
  const p = parseNumber(r[price]);
  return Number.isFinite(q) && Number.isFinite(p) ? formatNumber(q * p) : '';
};

export const VAT_OPTIONS: Array<[string, string]> = [
  ['separate', '부가세 별도(10%)'],
  ['included', '부가세 포함'],
  ['none', '면세'],
];

export function totalsFoot(t: Totals, vatMode: string): KvRow[] {
  return [
    { label: '공급가액', value: [{ text: formatWon(t.supply) }] },
    { label: vatMode === 'none' ? '세액(면세)' : '세액', value: [{ text: formatWon(t.vat) }] },
    { label: '합계', value: [{ text: formatWon(t.total), bold: true }] },
  ];
}

export const amountCallout = (id: string, label: string, n: number): Block =>
  callout(id, label, n > 0 ? [{ text: amountInWords(n) }] : [{ text: '[품목을 넣으면 자동 계산]', placeholder: true }]);

/* ── 자주 쓰는 필드 묶음 ───────────────────────── */

export const companyFields = (prefix: string, who: string, group: string, o: { bizno?: boolean; ceo?: boolean } = {}): FieldDef[] => [
  F.text(`${prefix}Name`, `${who} 상호`, { group, required: true }),
  ...(o.bizno === false ? [] : [F.bizno(`${prefix}BizNo`, `${who} 사업자등록번호`, { group, placeholder: '123-45-67890' })]),
  ...(o.ceo === false ? [] : [F.text(`${prefix}Ceo`, `${who} 대표자`, { group })]),
  F.text(`${prefix}Addr`, `${who} 주소`, { group }),
  F.phone(`${prefix}Tel`, `${who} 연락처`, { group }),
];

/* ── 규정, 계약서용 ────────────────────────────── */

/** 장 제목(제1장 총칙). 가운데, 아래 줄 */
export const chapter = (id: string, text: string): Block => ({ id, type: 'heading', text, level: 1 });

/** 절 제목. level 2 */
export const section = (id: string, text: string): Block => ({ id, type: 'heading', text, level: 2 });

/** 조항 제목. level 3 */
export const clause = (id: string, text: string): Block => ({ id, type: 'heading', text, level: 3 });

/** 이름과 주소처럼 줄로 이어지는 칸. 다 비어 있으면 자리 표시를 모두 두어 손으로 쓸 높이를 남긴다 */
export const stack = (ctx: BuildCtx, name: string, ...rest: string[]): Inline[] => {
  const blank = ![name, ...rest].some((f) => ctx.has(f));
  return [{ ...ctx.v(name), bold: true }, ...rest.filter((f) => blank || ctx.has(f)).flatMap((f): Inline[] => [{ text: '\n' }, ctx.v(f)])];
};

/** 여기서 새 쪽 */
export const pageBreak = (id: string): Block => ({ id, type: 'break' });

/** ※ 같은 작은 안내 문구 */
export const note = (ctx: BuildCtx, id: string, text: string): Block => ({ id, type: 'paragraph', runs: ctx.t(text), note: true });

/** ①②③ 항 목록 */
export const circled = (ctx: BuildCtx, id: string, texts: string[], start = 1): Block => ({
  id,
  type: 'list',
  circled: true,
  start,
  items: texts.map((t) => ctx.t(t)),
});

/** 1. 2. 3. 호 목록 */
export const numbered = (ctx: BuildCtx, id: string, texts: string[]): Block => ({
  id,
  type: 'list',
  ordered: true,
  items: texts.map((t) => ctx.t(t)),
});

/**
 * 조항 작성기. 장이 바뀌어도 조 번호가 이어진다.
 * body가 문자열이면 문단, 배열이면 ①② 항, 배열 안의 배열은 바로 앞 항에 딸린 1. 2. 호.
 * id는 key로 고정해 조항이 빠지거나 더해져도 다른 조항의 id가 흔들리지 않는다.
 */
export type ArticleBody = string | Array<string | string[]>;

export function articles(ctx: BuildCtx, prefix: string) {
  let n = 0;
  const write = (key: string, name: string, body: ArticleBody): Block[] => {
    n += 1;
    const head: Block = { id: `${prefix}-${key}`, type: 'heading', level: 3, text: `제${n}조(${name})` };
    if (typeof body === 'string') return [head, para(ctx, `${prefix}-${key}-b`, body)];
    const out: Block[] = [head];
    let run: string[] = [];
    let start = 1;
    let part = 0;
    const flush = () => {
      if (!run.length) return;
      // 항이 하나뿐이면 번호 없이 문단으로
      const single = run.length === 1 && start === 1 && !body.some((x) => Array.isArray(x));
      out.push(single ? para(ctx, `${prefix}-${key}-${part}`, run[0]) : circled(ctx, `${prefix}-${key}-${part}`, run, start));
      start += run.length;
      run = [];
      part += 1;
    };
    for (const item of body) {
      if (Array.isArray(item)) {
        flush();
        out.push(numbered(ctx, `${prefix}-${key}-${part}`, item));
        part += 1;
      } else run.push(item);
    }
    flush();
    return out;
  };
  write.count = () => n;
  return write;
}

/** 값이 이미 계산된 kv 표 */
export const kvRows = (id: string, rows: Array<[string, Inline[]]>, cols: 1 | 2 = 2): Block => ({
  id,
  type: 'kv',
  cols,
  rows: rows.map(([label, value]) => ({ label, value })),
});

/** 고정 표 */
export const table = (
  id: string,
  head: string[],
  rows: Array<Array<string | Inline[]>>,
  o: { widths?: number[]; align?: Array<'left' | 'center' | 'right'>; foot?: KvRow[]; merge?: number; cap?: string; join?: boolean; top?: boolean } = {}
): Block => ({
  id,
  type: 'table',
  head,
  widths: o.widths,
  align: o.align,
  rows: rows.map((r) => r.map((c) => (typeof c === 'string' ? [{ text: c }] : c))),
  foot: o.foot,
  merge: o.merge,
  cap: o.cap,
  join: o.join,
  top: o.top,
});

/* ── 값 도우미(모든 분야 공용) ──────────────────── */

/** 숫자 입력값. 비었거나 숫자가 아니면 0 */
export const numOf = (v: Record<string, unknown>, id: string): number => {
  const n = parseNumber(String(v[id] ?? ''));
  return Number.isFinite(n) ? n : 0;
};

/** 표 칸용: 입력값이 있으면 그 값, 없으면 [라벨] 자리 표시 */
export const val = (ctx: BuildCtx, id: string, label?: string): Inline[] => [ctx.v(id, label)];

/** 금액 칸. 0이면 자리 표시 */
export const won = (n: number, field?: string, ph = '금액'): Inline[] =>
  n > 0 ? [{ text: formatWon(n), field }] : [{ text: `[${ph}]`, field, placeholder: true }];

/** 여러 줄 입력을 줄 목록으로(앞의 -, 1. 같은 기호는 뗀다) */
export const splitLines = (raw: string): string[] =>
  raw
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);

/** 행 배열에서 한 열의 숫자 합 */
export const sumCol = (rows: Array<Record<string, string>>, key: string): number =>
  rows.reduce((a, r) => {
    const n = parseNumber(r[key]);
    return a + (Number.isFinite(n) ? n : 0);
  }, 0);
