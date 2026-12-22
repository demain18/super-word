/**
 * 문서에서 고른 부분만 AI로 고치기.
 * 고른 글이 값이나 문구 안의 한 곳으로 정해지면 그 글자만 갈아 끼우고(나머지는 그대로),
 * 정해지지 않으면(계산된 금액, 여러 줄에 걸친 선택 등) 고른 칸과 블록만 바꿀 수 있게 막는다.
 */
import type { DocModel, ItemRow, TemplateDef, Values } from './types';
import { EXTRA_KEY, OVERRIDE_KEY, blockText, editable, extrasOf, overridesOf } from './custom';

export interface DocSelection {
  /** 고른 글(화면에 보이는 그대로) */
  text: string;
  blocks: string[];
  fields: string[];
}

export type Spot =
  | { kind: 'field'; id: string; start: number; end: number }
  | { kind: 'cell'; id: string; row: number; col: string; start: number; end: number }
  | { kind: 'block'; id: string; start: number; end: number }
  | { kind: 'extra'; index: number; part: 'heading' | 'body'; start: number; end: number };

/** 화면에서 온 값이라 모양과 크기를 확인하고 문서에 있는 것만 남긴다 */
export function cleanSelection(raw: unknown, tpl: TemplateDef, doc: DocModel): DocSelection | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 200) : []);
  const text = typeof o.text === 'string' ? o.text.trim().slice(0, 4000) : '';
  const blockIds = new Set(doc.blocks.map((b) => b.id));
  const fieldIds = new Set(tpl.fields.map((f) => f.id));
  const blocks = [...new Set(strs(o.blocks))].filter((b) => blockIds.has(b));
  const fields = [...new Set(strs(o.fields))].filter((f) => fieldIds.has(f));
  return text && (blocks.length || fields.length) ? { text, blocks, fields } : null;
}

/** 줄바꿈, 띄어쓰기, 글머리표는 화면과 값이 다를 수 있어 빼고 비교한다 */
const SKIP = /[\s•①-⑳]/;
function squeeze(s: string): { s: string; at: number[] } {
  let out = '';
  const at: number[] = [];
  for (let i = 0; i < s.length; i++) {
    if (SKIP.test(s[i])) continue;
    out += s[i];
    at.push(i);
  }
  return { s: out, at };
}

/** text 안에서 needle이 나오는 모든 자리 */
function find(text: string, needle: string): { start: number; end: number }[] {
  const h = squeeze(text);
  const n = squeeze(needle).s;
  const out: { start: number; end: number }[] = [];
  if (!n) return out;
  for (let i = h.s.indexOf(n); i >= 0; i = h.s.indexOf(n, i + 1)) out.push({ start: h.at[i], end: h.at[i + n.length - 1] + 1 });
  return out;
}

const isText = (type: string) => type === 'text' || type === 'textarea';
const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []);

/** 고른 글이 있는 단 한 곳. 없거나 여러 곳이면 null */
export function locate(sel: DocSelection, tpl: TemplateDef, doc: DocModel, values: Values): Spot | null {
  const inFields: Spot[] = [];
  for (const id of sel.fields) {
    const f = tpl.fields.find((x) => x.id === id);
    if (!f) continue;
    if (f.type === 'items') {
      const cols = (f.columns ?? []).filter((c) => isText(c.type));
      rowsOf(values, id).forEach((r, row) => {
        for (const c of cols) for (const p of find(String(r[c.id] ?? ''), sel.text)) inFields.push({ kind: 'cell', id, row, col: c.id, ...p });
      });
    } else if (isText(f.type)) {
      for (const p of find(String(values[id] ?? ''), sel.text)) inFields.push({ kind: 'field', id, ...p });
    }
  }
  if (inFields.length) return inFields.length === 1 ? inFields[0] : null;

  const inBlocks: Spot[] = [];
  const extras = extrasOf(values);
  for (const id of sel.blocks) {
    const x = /^x-(\d+)-([hp])$/.exec(id);
    if (x) {
      const index = Number(x[1]);
      const part = x[2] === 'h' ? 'heading' : 'body';
      if (extras[index]) for (const p of find(extras[index][part], sel.text)) inBlocks.push({ kind: 'extra', index, part, ...p });
      continue;
    }
    const b = doc.blocks.find((y) => y.id === id);
    if (b && editable(b)) for (const p of find(blockText(b), sel.text)) inBlocks.push({ kind: 'block', id, ...p });
  }
  return inBlocks.length === 1 ? inBlocks[0] : null;
}

const splice = (s: string, p: { start: number; end: number }, to: string) => {
  const before = s.slice(0, p.start);
  const after = s.slice(p.end);
  // 지우면 앞뒤 띄어쓰기가 겹치지 않게
  return to ? before + to + after : (before + (/(^|\s)$/.test(before) ? after.replace(/^\s/, '') : after)).trimEnd();
};

/** 그 자리의 글자만 바꾼 값 묶음(바뀐 키만) */
export function replaceAt(spot: Spot, to: string, doc: DocModel, values: Values): Values {
  switch (spot.kind) {
    case 'field':
      return { [spot.id]: splice(String(values[spot.id] ?? ''), spot, to) };
    case 'cell':
      return { [spot.id]: rowsOf(values, spot.id).map((r, i) => (i === spot.row ? { ...r, [spot.col]: splice(String(r[spot.col] ?? ''), spot, to) } : r)) };
    case 'block': {
      const b = doc.blocks.find((x) => x.id === spot.id);
      if (!b) return {};
      const ov = overridesOf(values);
      ov.set(spot.id, splice(blockText(b), spot, to));
      return { [OVERRIDE_KEY]: [...ov].map(([id, text]) => ({ id, text })) };
    }
    case 'extra':
      return {
        [EXTRA_KEY]: extrasOf(values).map((x, i) => {
          const y = i === spot.index ? { ...x, [spot.part]: splice(x[spot.part], spot, to) } : x;
          return { heading: y.heading, body: y.body, ...(y.after ? { after: y.after } : {}) };
        }),
      };
  }
}

/** 한 곳으로 못 정했을 때: 고른 칸과 블록이 아닌 변경은 버린다 */
export function limitTo<T extends { set?: Record<string, unknown>; clear?: unknown; extras?: unknown; overrides?: unknown }>(sel: DocSelection, parsed: T, values: Values): T {
  const pick = (o: unknown, ids: string[]) =>
    o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).filter(([k]) => ids.includes(k))) : undefined;
  const chosen = new Set(sel.blocks.flatMap((b) => /^x-(\d+)-/.exec(b)?.[1] ?? []).map(Number));
  const old = extrasOf(values);
  // 추가 섹션은 고른 것만 바꾸고 개수는 그대로 둔다
  const extras =
    chosen.size && Array.isArray(parsed.extras) && parsed.extras.length === old.length ? parsed.extras.map((x, i) => (chosen.has(i) ? x : old[i])) : null;
  return {
    ...parsed,
    set: pick(parsed.set, sel.fields),
    clear: Array.isArray(parsed.clear) ? parsed.clear.filter((k) => sel.fields.includes(String(k))) : [],
    extras,
    overrides: pick(parsed.overrides, sel.blocks),
  };
}
