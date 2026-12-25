import type { Block, CellPara, DocLayout, DocModel, FormCell, FormGroup, GridRow, Inline } from './types';
import { compose } from './compose';
import { localePack, type Locale } from './locale';
import { lookOf, type DocStyle, type Look, type Skin } from './style';

/**
 * 표와 글의 치수, 그리고 한 장짜리 서식(layout: form)의 남는 자리 채우기.
 * 남는 자리를 어림해 품목표에는 빈 행을 깔고, 본문 칸은 키우고, 증명서는 날짜와 이름 위 여백을 벌린다.
 * 내용이 한 장을 넘으면 줄이지 않고 그대로 다음 장으로 넘긴다.
 * 미리보기와 워드가 같은 값을 써야 하므로 렌더러 앞에서 한 번만 계산한다.
 */

/** 본문 폭(mm). 용지가 달라도 좌우 여백으로 맞춰 언제나 같다 */
export const PAGE_MM = { w: 166 };
/** 본문 높이(mm) */
export const pageH = (locale?: Locale) => {
  const { h, my } = localePack(locale).paper;
  return h - my * 2;
};
const PT = 0.3528;
/** 글자 크기 대비 줄 높이. 글꼴마다 기본 줄 높이가 달라 두 렌더러 모두 이 값으로 고정한다 */
export const lineOf = (s: DocStyle) => s.line ?? 1.55;
/** 표 밖 글의 줄 높이. 조항과 보고서 본문은 표 안보다 넉넉하게 */
export const proseOf = (s: DocStyle, layout?: DocLayout) => (layout === 'form' ? lineOf(s) : (s.prose ?? 1.7));
/** 어림이 빗나가도 두 장으로 넘어가지 않게 남겨 두는 자리 */
const SAFETY = 4;
/** 일본 글꼴은 표가 많을수록 어림보다 조금씩 더 길어져 여유를 늘린다 */
const safety = (doc: DocModel) =>
  doc.locale === 'ja' ? SAFETY + Math.max(0, doc.blocks.filter((b) => ['table', 'form', 'grid', 'callout', 'approval'].includes(b.type)).length - 2) : SAFETY;
/** 워드가 줄마다 테두리 몫으로 더 쓰는 높이(mm) */
const EDGE_MM = 0.17;
const MAX_ROWS = 18;
/** 비고처럼 늘어나는 칸이 함께 있을 때 품목표를 채우는 행 수 */
const FILL_ROWS = 12;
export const BLOCK_GAP = 4;
export const TITLE_GAP = 8;
export const PARA_GAP = 2.5;
/** 목록 줄 사이와 끝(mm). 끝은 다음 목록이 바로 이어지면 줄 사이와 같다 */
export const itemGap = (s: DocStyle) => s.itemGap ?? 1;
export const listEnd = (s: DocStyle, nextList = false) => (s.itemGap === undefined ? 3 : nextList ? s.itemGap : PARA_GAP);
/** 제목 띠의 안쪽 위아래 여백(mm) */
export const BOX_PAD = 1.6;
/** 결재란 옆 제목 띠와 결재란 사이(mm) */
export const BOX_GAP = 4;
/** 거래 서류 머리의 왼쪽 폭(%) */
export const MAST_LEFT = 41;
export const MAST_COLS = [7, 18, 28, 15, 32];
/** 오른쪽을 글줄로 쓸 때의 왼쪽 폭(%) */
export const MAST_TEXT = 56;

/** 표 안쪽 위아래 여백(mm) */
export const padY = (k: Look) => (k.density === 'compact' ? 0.8 : k.density === 'airy' ? 1.5 : 1.2);
/** 한 줄짜리 행의 높이(mm). 두 렌더러 모두 이 높이를 최소 높이로 준다 */
export const rowMm = (s: DocStyle, k: Look) => Math.round((s.bodyPt * lineOf(s) * PT + padY(k) * 2 + 0.3) * 10) / 10;

const text = (runs: Inline[]) => runs.map((r) => r.text).join('');

/** 글자 폭(em). 맑은 고딕 기준 어림 */
function charEm(ch: string): number {
  if (ch === ' ') return 0.35;
  if (/[-.,:;/()'|!\u2018\u2019\u201c\u201d]/.test(ch)) return 0.4;
  if (/[A-Z@%&]/.test(ch)) return 0.7;
  if (/[a-z]/.test(ch)) return 0.52;
  if (/[\u0000-\u00ff]/.test(ch)) return 0.56;
  return /[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/.test(ch) ? 1 : 0.95;
}

/** 폭(mm)에 넣었을 때 줄 수 */
export function linesIn(str: string, widthMm: number, pt: number): number {
  const em = pt * PT;
  return str.split('\n').reduce((n, line) => {
    let w = 0;
    for (const ch of line) w += charEm(ch);
    return n + Math.max(1, Math.ceil((w * em * 1.03) / Math.max(5, widthMm)));
  }, 0);
}

const lineMm = (pt: number, s: DocStyle) => pt * lineOf(s) * PT;

/** 내어쓰기 폭(mm). 두 렌더러가 같이 쓴다 */
export const markMm = (mark: string) => (mark === '-' ? 3.4 : /^[•・]$/.test(mark) ? 4.2 : mark.length > 2 ? 6.6 : 5.2);
/** 칸 안 문단 사이 */
export const CELL_GAP = 0.8;

const parasMm = (ps: CellPara[], w: number, s: DocStyle) =>
  ps.reduce((a, p) => a + linesIn(text(p.runs), w - (p.mark ? markMm(p.mark) : 0), s.bodyPt) * lineMm(s.bodyPt, s), 0) + Math.max(0, ps.length - 1) * CELL_GAP;

/** cells: [글이나 문단들, 폭, 칸 이름인지]. 칸 이름은 좌우 여백이 좁다 */
function cellRow(cells: Array<[string | CellPara[], number, boolean?]>, s: DocStyle, k: Look): number {
  const h = Math.max(lineMm(s.bodyPt, s), ...cells.map(([t, w, head]) => (typeof t === 'string' ? linesIn(t, w - (head ? 2.6 : 4.8), s.bodyPt) * lineMm(s.bodyPt, s) : parasMm(t, w - 4.8, s))));
  return rowMm(s, k) + EDGE_MM + h - lineMm(s.bodyPt, s);
}

function groupMm(g: FormGroup, widthMm: number, cols: number[], s: DocStyle, k: Look): number {
  const mm = (p: number) => (widthMm * p) / 100;
  const [gw, lw, v1, , v2] = cols;
  const rest = 100 - (g.label ? gw : 0);
  const body = (c: FormCell) => c.paras ?? text(c.value) + (c.seal ? ' (인)' : '');
  const rows = g.rows.reduce((a, r) => {
    const tall = Math.max(0, ...r.map((c) => c.tall ?? 0));
    if (r.length === 1) {
      const c = r[0];
      const h = cellRow([[c.label, mm(g.label ? lw : gw + lw), true], [body(c), mm(rest - (c.label && !c.bar ? lw + (g.label ? 0 : gw) : 0))]], s, k);
      return a + Math.max(h, tall + EDGE_MM);
    }
    return a + Math.max(tall + EDGE_MM, cellRow(r.flatMap((c, i): Array<[string | CellPara[], number, boolean?]> => [[c.label, mm(lw), true], [body(c), mm(i ? v2 : v1)]]), s, k));
  }, 0);
  return Math.max(rows, g.label ? g.label.split('\n').length * lineMm(s.bodyPt, s) + padY(k) * 2 : 0);
}

/**
 * 칸 이름 벌려 쓰기(성  명). 글자는 그대로 두고 마지막 글자 앞까지의 자간만 넓힌다. 자간(em)을 돌려주고, 0이면 그대로.
 * room은 칸 폭(mm). 네 글자 폭에 맞출 자리가 없으면 두 글자만 조금 벌리고, 그 자리도 없으면 붙여 쓴다.
 */
export function spreadOf(label: string, s: DocStyle, fit: Skin['fit'], room = 0): number {
  const n = /^([가-힣]{2,3}|[\u4e00-\u9fff]{2,3})$/.test(label) && fit !== 'none' ? label.length : 0;
  if (!n) return 0;
  if (fit === 'spread' && room >= 4 * s.bodyPt * PT + 2.4) return (4 - n) / (n - 1);
  return n === 2 && (!room || room >= 3.1 * s.bodyPt * PT + 2.2) ? 1.1 : 0;
}

/** 표 머리의 칸 이름에 쓰는 폭. 넓은 열이라도 네 글자 폭까지는 벌리지 않는다 */
export const headRoom = (pct: number, s: DocStyle): number => Math.min((PAGE_MM.w * pct) / 100, 4 * s.bodyPt * PT + 2.3);

/** 묶음 표의 열 폭(%): [묶음, 이름, 값, 이름, 값]. 이름이 길면 이름 칸을 넓혀 한 줄에 쓴다. 묶음 이름이 없으면 첫 칸은 0 */
export function formWidths(groups: FormGroup[], s: DocStyle): number[] {
  const pct = (label: string) => {
    const em = Math.max(0, ...label.split('\n').map((l) => [...l].reduce((a, ch) => a + charEm(ch), 0)));
    // 한글 이름은 글꼴과 굵기에 따라 어림보다 조금 넓다. '사업자등록번호'가 한 글자만 꺾이지 않게 여유를 둔다
    const slack = s.justify ? 1.8 : 0;
    return ((em * s.bodyPt * PT + 4.2 + slack) / PAGE_MM.w) * 100;
  };
  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
  const g = groups.some((x) => x.label) ? clamp(Math.max(...groups.map((x) => pct(x.label ?? ''))), 9, 15) : 0;
  const l = clamp(Math.max(...groups.flatMap((x) => x.rows.flatMap((r) => r.map((c) => (c.bar ? 0 : pct(c.label)))))), g ? 14 : 15, 20);
  const v = (100 - g - l * 2) / 2;
  return [g, l, v, l, v];
}
/** 금액 줄(callout)의 이름 칸 폭(%). 견적 조건 표의 이름 칸과 끝이 맞는다 */
export const CALLOUT_W = 23;

/** 결재란(mm) */
export const APPROVAL = { side: 8, role: 19, head: 6.5, sign: 15 };
/** 왼쪽에 크게 쓰는 제목은 '견 적 서'처럼 벌린 글자를 붙인다 */
export const titleOf = (text: string, k: Look): string => (k.titleAlign === 'left' && /^(\S )+\S$/.test(text) ? text.replace(/ /g, '') : text);

/** 결재란 옆 제목 크기. 한 줄에 들어가게 줄인다 */
export function titlePtOf(b: { text: string; roles?: { names: string[] } }, s: DocStyle, layout: DocLayout = 'standard'): number {
  const gap = lookOf(s).titleAlign === 'left' ? 0 : (s.titleGap ?? 0.2);
  const base = s.titlePt + (layout === 'form' ? 6 : 5) - (s.titleCut ?? 0);
  if (!b.roles) {
    // 조금 긴 제목은 두 줄로 꺾지 않고 크기를 줄인다. 많이 길면 원래 크기로 두 줄
    const one = Math.floor(((PAGE_MM.w - 4) / ([...b.text].reduce((a, ch) => a + charEm(ch) + gap, 0) * PT)) * 2) / 2;
    return one < s.headingPt + 3 ? base : Math.min(base, one);
  }
  const room = PAGE_MM.w - APPROVAL.side - APPROVAL.role * b.roles.names.length - 8;
  const em = [...b.text].reduce((a, ch) => a + (charEm(ch) + (s.titleGap ?? 0.2)) * 1.06, 0);
  return Math.max(s.bodyPt + 4, Math.min(base, Math.floor((room / (em * PT)) * 2) / 2));
}
/** 서명 줄(한 명)의 왼쪽 시작(%)과 이름 칸 폭(mm) */
export const SIGN = { left: 52, label: 24 };

/** 표지 치수(mm). 두 렌더러가 같은 자리에 쓴다 */
export function coverMm(b: { title: string; lines: unknown[] }, s: DocStyle, locale?: Locale) {
  const pt = s.titlePt + 12;
  const titleMm = linesIn(b.title, PAGE_MM.w - 10, pt * 1.12) * lineMm(pt, s);
  // 치수는 A4 기준. 본문이 짧은 용지(레터)에서는 회사 이름이 다음 쪽으로 밀리지 않게 그만큼 당긴다
  const less = Math.max(0, pageH('ko') - pageH(locale)) * 1.5;
  const top = 58;
  const row = 9;
  const metaTop = 158 - less / 2;
  const orgTop = 222 - less;
  return { pt, top, row, gap1: Math.max(10, metaTop - top - titleMm - 16 - 10), gap2: Math.max(6, orgTop - metaTop - b.lines.length * row) };
}

/** 줄이 많은 표(dense)의 글자 크기. 본문이 큰 스타일에서도 한 달 치가 한 장에 들어가야 한다 */
export const smallPt = (s: DocStyle, dense = false) => (dense ? Math.min(8.5, s.bodyPt - 1.5) : s.bodyPt - 1.5);

/** 글이 접히는 칸까지 본 자유 칸 표의 행 높이. 세로로 합친 칸은 뺀다 */
function gridRowMm(r: GridRow, cols: number[], s: DocStyle, dense = false): number {
  const total = cols.reduce((a, x) => a + x, 0) || 1;
  // 위에서 내려온 칸은 맨 앞에 있으므로 남는 열 수로 시작 자리를 센다
  let at = cols.length - r.cells.reduce((a, c) => a + (c.span ?? 1), 0);
  return r.cells.reduce((h, c) => {
    const w = (cols.slice(at, at + (c.span ?? 1)).reduce((a, x) => a + x, 0) / total) * PAGE_MM.w;
    at += c.span ?? 1;
    const pt = c.small ? smallPt(s, dense) : s.bodyPt;
    return (c.rows ?? 1) > 1 ? h : Math.max(h, linesIn(text(c.runs ?? []), w - 2.2, pt) * lineMm(pt, s) + (dense ? 0.3 : 1.2));
  }, 0);
}

/** 블록 높이 어림(mm) */
export function blockMm(b: Block, s: DocStyle, k: Look, layout: DocLayout = 'form'): number {
  const W = PAGE_MM.w;
  const prose = (pt: number) => pt * proseOf(s, layout) * PT;
  switch (b.type) {
    case 'title': {
      const h = lineMm(titlePtOf(b, s, layout), s) + (b.sub ? lineMm(s.bodyPt + 1, s) : 0);
      return Math.max(h, b.roles ? APPROVAL.head + APPROVAL.sign : 0) + (b.roles ? 8.5 : TITLE_GAP) + (k.titleRule === 'none' || b.roles ? 0 : k.titleRule === 'frame' ? 5 : 3);
    }
    case 'heading':
      return lineMm(s.headingPt, s) + 8;
    case 'paragraph':
      return linesIn(text(b.runs), W, b.note ? s.bodyPt - 1 : s.bodyPt) * prose(b.note ? s.bodyPt - 1 : s.bodyPt) + PARA_GAP;
    case 'list':
      return b.items.reduce((a, it) => a + linesIn(text(it), W - 6, s.bodyPt) * prose(s.bodyPt) + itemGap(s), listEnd(s));
    case 'form': {
      const ws = formWidths(b.groups, s);
      return b.groups.reduce((a, g) => a + groupMm(g, W, ws, s, k), 0) + BLOCK_GAP;
    }
    case 'masthead': {
      const lw = (W * (b.from ? MAST_TEXT : MAST_LEFT)) / 100 - 4;
      const left = linesIn(text(b.to), lw, s.bodyPt + 4) * lineMm(s.bodyPt + 4, s) + 4 + b.lines.reduce((a, l) => a + linesIn(text(l), lw, s.bodyPt) * lineMm(s.bodyPt, s) + 0.8, 0);
      if (b.from) return Math.max(left, b.from.reduce((a, l) => a + linesIn(text(l), (W * (100 - MAST_TEXT)) / 100, s.bodyPt) * lineMm(s.bodyPt, s) + 0.8, 0)) + BLOCK_GAP + 1;
      return Math.max(left, groupMm(b.party, (W * (100 - MAST_LEFT)) / 100, MAST_COLS, s, k)) + BLOCK_GAP + 1;
    }
    case 'callout':
      return rowMm(s, k) + (b.label.includes('\n') ? lineMm(s.bodyPt, s) - 1 : 0) + 3 + (b.join ? 0 : BLOCK_GAP);
    case 'table': {
      const ws = b.widths ?? b.head.map(() => 1);
      const total = ws.reduce((a, x) => a + x, 0) || 1;
      const rows = b.rows.reduce((a, r) => a + cellRow(r.map((c, i) => [text(c), (W * ws[i]) / total]), s, k), 0);
      return rows + (1 + (b.foot?.length ?? 0)) * (rowMm(s, k) + EDGE_MM) + (b.join ? 0 : BLOCK_GAP) + (b.cap ? 5 : 0);
    }
    case 'grid':
      return b.rows.reduce((a, r) => a + Math.max(r.mm ?? rowMm(s, k), b.frame ? gridRowMm(r, b.cols, s, b.dense) : 0) + EDGE_MM, 0) + BLOCK_GAP;
    case 'signature': {
      const date = b.date ? lineMm(s.bodyPt + 1, s) : 0;
      if (b.issuer) return date + lineMm(s.titlePt, s) + lineMm(s.bodyPt + 4, s) + (b.issuer.info ? linesIn(text(b.issuer.info), W, s.bodyPt - 1) * lineMm(s.bodyPt - 1, s) + 5 : 0) + (b.to ? lineMm(s.bodyPt + 5, s) : 0) + 6;
      const to = b.to ? lineMm(s.bodyPt + 5, s) : 0;
      const d = b.drawn;
      if (!d) return date + to;
      if ('lines' in d) return date + to + d.lines.length * (lineMm(s.bodyPt, s) + 1);
      if ('cols' in d) return date + to + d.rows.reduce((a, r) => a + Math.max(r.mm ?? 0, d.plain ? gridRowMm(r, d.cols, s) : 0) + EDGE_MM, 0) + BLOCK_GAP;
      const ws = formWidths(d.groups, s);
      return date + to + d.groups.reduce((a, g) => a + groupMm(g, W, ws, s, k), 0) + BLOCK_GAP;
    }
    default:
      return 0;
  }
}

/** 이 높이(mm)까지의 표는 쪽 사이에서 나누지 않고 통째로 넘긴다 */
const WHOLE_MM = 78;
export const keepsWhole = (b: Block, s: DocStyle, k: Look): boolean =>
  b.type === 'grid' ? blockMm(b, s, k) < 190 : (b.type === 'table' || b.type === 'form') && blockMm(b, s, k) < WHOLE_MM;

export interface Fitted {
  doc: DocModel;
  look: Look;
  /** 한 장에 다 들어가는 서식인지(쪽 번호를 쓰지 않는다) */
  single: boolean;
}

export function fitDoc(src: DocModel, s: DocStyle): Fitted {
  const look = lookOf(s);
  const doc = compose(src, s.sign);
  const cutAt = doc.blocks.findIndex((b) => b.type === 'break');
  if (cutAt >= 0) {
    // 쪽을 정해 둔 문서는 쪽마다 따로 맞춘다. 로고는 모든 쪽 머리에 들어간다
    const parts: Block[][] = [[]];
    for (const b of doc.blocks) {
      if (b.type === 'break') parts.push([b]);
      else parts[parts.length - 1].push(b);
    }
    const fitPart = (blocks: Block[]) => {
      const p = { ...doc, blocks };
      return ((doc.layout === 'form' && fill(p, s, look)) || trim(p, s, look) || p).blocks;
    };
    return { doc: { ...doc, blocks: parts.flatMap(fitPart) }, look, single: false };
  }
  const form = doc.layout === 'form';
  const full = form ? fill(doc, s, look) : null;
  if (full) return { doc: full, look, single: true };
  const cut = trim(doc, s, look);
  if (!cut) return { doc, look, single: false };
  return { doc: (form && fill(cut, s, look)) || cut, look, single: form };
}

const blank = (r: Inline[][]) => r.every((c) => !text(c).trim());

/** 둘째 장으로 조금 넘치는 문서는 빈 행과 본문 칸의 빈 자리만 덜어 한 장에 담는다. 글자와 간격은 줄이지 않는다. 그래도 넘치면 null */
function trim(doc: DocModel, s: DocStyle, k: Look): DocModel | null {
  if (doc.blocks.some((b) => b.type === 'cover' || b.type === 'toc')) return null;
  const mm = (b: Block) => blockMm(b, s, k, doc.layout);
  const sign = doc.blocks.find((b) => b.type === 'signature');
  const gaps = sign?.type !== 'signature' ? 0 : sign.issuer ? TIGHT_GAPS[0] + TIGHT_GAPS[1] + (sign.to ? DEFAULT_GAPS[2] : 0) : (sign.date ? DEFAULT_GAPS[0] : 0) + DEFAULT_GAPS[1] + (sign.to ? DEFAULT_GAPS[2] : 0);
  let over = doc.blocks.reduce((a, b) => a + mm(b), 0) + (doc.brand?.logo ? 14 : 0) + gaps - (pageH(doc.locale) - safety(doc));
  // 서명 위 여백만 좁히면 들어가는 서식
  if (over <= 0) return doc.layout === 'form' && sign?.type === 'signature' && sign.issuer ? { ...doc, blocks: doc.blocks.map((b) => (b === sign ? { ...sign, gaps: [...TIGHT_GAPS, DEFAULT_GAPS[2]] } : b)) } : null;
  const row = rowMm(s, k);
  const spare = (b: Block) => (b.type === 'table' ? Math.max(0, b.rows.filter(blank).length - (b.rows.every(blank) ? 2 : 0)) : 0);
  const flat = (b: Block): Block => (b.type === 'form' ? { ...b, groups: b.groups.map((g) => ({ ...g, rows: g.rows.map((r) => r.map((c) => ({ ...c, tall: undefined }))) })) } : b);
  const slack = doc.blocks.reduce((a, b) => a + (talls(b) ? mm(b) - mm(flat(b)) : 0), 0);
  if (over > slack + doc.blocks.reduce((a, b) => a + spare(b) * row, 0)) return null;
  const blocks = [...doc.blocks];
  for (let i = blocks.length - 1; i >= 0 && over > 0; i--) {
    const b = blocks[i];
    let n = Math.min(spare(b), Math.ceil(over / row));
    if (b.type !== 'table' || !n) continue;
    over -= n * row;
    const rows = [...b.rows];
    for (let r = rows.length - 1; r >= 0 && n; r--) {
      if (!blank(rows[r])) continue;
      rows.splice(r, 1);
      n--;
    }
    blocks[i] = { ...b, rows };
  }
  const at = blocks.findIndex((b) => b.type === 'signature' && b.issuer);
  const last = blocks[at];
  if (last?.type === 'signature') blocks[at] = { ...last, gaps: [...TIGHT_GAPS, DEFAULT_GAPS[2]] };
  if (over <= 0) return { ...doc, blocks };
  const keep = 1 - Math.min(1, over / slack);
  return { ...doc, blocks: blocks.map((b) => (b.type === 'form' ? { ...b, groups: b.groups.map((g) => ({ ...g, rows: g.rows.map((r) => r.map((c) => (c.tall ? { ...c, tall: c.tall * keep } : c))) })) } : b)) };
}

const DEFAULT_GAPS: [number, number, number] = [7, 7, 10];
/** 한 장에 맞출 때 기관 서명 위 여백(날짜 위, 회사명 위) */
const TIGHT_GAPS: [number, number] = [5, 4];
const talls = (b: Block) => (b.type === 'form' ? b.groups.flatMap((g) => g.rows.flat()).reduce((a, c) => a + (c.tall ?? 0), 0) : 0);

/** 한 장에 들어가면 남는 자리를 채운 문서, 넘치면 null */
function fill(doc: DocModel, s: DocStyle, k: Look): DocModel | null {
  // 여기서 잰 높이가 실제보다 작으면 두 장이 된다. 바꾸면 워드로 열어 쪽수를 확인할 것
  const used = doc.blocks.reduce((a, b) => a + blockMm(b, s, k), 0) + (doc.brand?.logo ? 14 : 0);
  const left = pageH(doc.locale) - used - safety(doc);
  const sign = doc.blocks.find((b) => b.type === 'signature');
  const issuer = sign?.type === 'signature' && !!sign.issuer;
  const base = issuer ? 16 + (sign?.type === 'signature' && sign.to ? DEFAULT_GAPS[2] : 0) : sign?.type === 'signature' ? (sign.date ? DEFAULT_GAPS[0] : 0) + DEFAULT_GAPS[1] + (sign.to ? DEFAULT_GAPS[2] : 0) : 0;
  if (left < base) return null;
  const tall = doc.blocks.reduce((a, b) => a + talls(b), 0);
  const filled = doc.blocks.some((b) => b.type === 'table' && b.fill);
  // 빈 행이나 본문 칸이 남는 자리를 가져가고, 그런 칸이 없으면 서명 위 여백을 벌린다
  const eats = tall > 0 || filled;
  const x = left - base;
  const gaps: [number, number, number] = eats
    ? [DEFAULT_GAPS[0], DEFAULT_GAPS[1], DEFAULT_GAPS[2]]
    : [DEFAULT_GAPS[0] + Math.min(24, x * 0.3), DEFAULT_GAPS[1] + Math.min(16, x * 0.2), DEFAULT_GAPS[2] + Math.min(26, x * 0.3)];
  const room = eats ? x : 0;
  // 품목표와 본문 칸이 둘 다 있으면 품목 행을 먼저 깔고, 남는 만큼 본문 칸을 키운다
  const row = rowMm(s, k) + EDGE_MM;
  const base2 = doc.blocks.reduce((a, b) => (b.type === 'table' && b.fill ? a + b.rows.length : a), 0);
  let pad = Math.min(Math.floor(room / row), tall ? Math.max(0, FILL_ROWS - base2) : MAX_ROWS);
  const grow = tall ? Math.min(3.2, 1 + (room - (filled ? pad * row : 0)) / tall) : 1;
  return {
    ...doc,
    blocks: doc.blocks.map((b) => {
      if (b.type === 'table' && b.fill) {
        const n = Math.max(0, Math.min(pad, MAX_ROWS - b.rows.length));
        pad = 0;
        return n ? { ...b, rows: [...b.rows, ...Array.from({ length: n }, () => b.head.map((): Inline[] => [{ text: '' }]))] } : b;
      }
      if (b.type === 'form' && grow > 1 && talls(b))
        return { ...b, groups: b.groups.map((g) => ({ ...g, rows: g.rows.map((r) => r.map((c) => (c.tall ? { ...c, tall: c.tall * grow } : c))) })) };
      if (b.type === 'signature') return issuer ? { ...b, gaps: eats ? [8, 8] : ((b.to ? [Math.min(24, left * 0.3), Math.min(24, left * 0.3), Math.min(26, left * 0.32)] : [Math.min(45, left * 0.5), Math.min(40, left * 0.44)]) as [number, number, number?]) } : { ...b, gaps };
      return b;
    }),
  };
}
