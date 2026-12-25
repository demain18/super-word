import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeightRule,
  HorizontalPositionRelativeFrom,
  ImageRun,
  LineRuleType,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Tab,
  TabStopType,
  LeaderType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  VerticalMergeType,
  VerticalPositionRelativeFrom,
  WidthType,
  XmlAttributeComponent,
  XmlComponent,
  convertMillimetersToTwip,
} from 'docx';
import type { Align, Block, DocBrand, DocLayout, DocModel, FormCell, FormGroup, FormRow, GridCell, GridRow, Inline } from './types';
import { rowSpans } from './compose';
import { docStyle, lookOf, skinOf, type DocStyle, type Look, type Skin, type StyleArg, type Tone } from './style';
import { localePack, type LocalePack } from './locale';
import { circledNum } from './render-html';
import {
  APPROVAL, BLOCK_GAP, BOX_GAP, BOX_PAD, CALLOUT_W, itemGap, listEnd, CELL_GAP, MAST_COLS, MAST_LEFT, MAST_TEXT, PAGE_MM, PARA_GAP, SIGN, TITLE_GAP,
  coverMm, fitDoc, formWidths, lineOf, linesIn, markMm, padY, proseOf, rowMm, keepsWhole, headRoom, smallPt, spreadOf, titleOf, titlePtOf,
} from './fit';

/** 문서 모델 → DOCX. 미리보기(render-html)와 같은 모델에서 나오므로 내용이 일치한다. */

export interface DocxOptions {
  style?: StyleArg;
}

const half = (pt: number) => Math.round(pt * 2);

/** 렌더 중 스타일: 색, 크기에 배치 변주(look)까지 */
type RS = DocStyle & { blankDate?: string; k: Look; /** 표의 선과 칸 이름 모양 */ sk: Skin };

/** 본문 폭을 twip으로. 표 열 폭을 이 값의 비율로 고정한다 */
const CONTENT_TWIP = convertMillimetersToTwip(PAGE_MM.w);
const twipOf = (pct: number) => Math.round((CONTENT_TWIP * pct) / 100);
const ALIGN: Record<Align, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
};

/**
 * 손으로 쓸 자리. 화면의 [이름] 안내는 파일에 넣지 않는다. 글 속에서는 밑줄, 비어 있는 칸은 빈칸,
 * 날짜는 '년 월 일'(영문은 밑줄)
 */
const NB = '\u00a0';
/** 칸 안이라도 앞뒤에 글이 있으면(인도 후 __일 이내) 쓸 자리를 보여 준다 */
const hasText = (list: Inline[]) => list.some((r) => !r.placeholder && r.text.trim());
/** 밑줄 빈칸이 있는 줄은 양쪽에 맞추면 낱말 사이가 크게 벌어진다 */
const hasBlank = (list: Inline[]) => list.some((r) => r.placeholder);
const isSerif = (font: string) => /바탕|Times|Mincho|명조/.test(font);

function runs(list: Inline[], s: RS, extra: { bold?: boolean; size?: number; color?: string; /** 표 밖의 글 */ prose?: boolean } = {}): TextRun[] {
  const out: TextRun[] = [];
  const line = extra.prose || hasText(list);
  for (const r of list) {
    if (r.placeholder) {
      const o = { font: s.font, size: half(r.pt ?? extra.size ?? s.bodyPt) };
      const date = r.blank === 'date' ? s.blankDate : undefined;
      if (date) out.push(new TextRun({ ...o, text: date }));
      else if (line) {
        const em = typeof r.blank === 'number' ? r.blank : r.blank === 'date' ? 9 : 6;
        // 띄어쓰기 한 칸의 폭은 글꼴마다 다르다(바탕 0.5, 나머지 약 0.3)
        out.push(new TextRun({ ...o, text: NB.repeat(Math.round(em / (s.font === '바탕' ? 0.5 : isSerif(s.font) ? 0.25 : 0.33))), underline: {} }));
      }
      continue;
    }
    const parts = r.text.split('\n');
    parts.forEach((p, i) => {
      out.push(
        new TextRun({
          text: p,
          font: s.font,
          size: half(r.pt ?? extra.size ?? s.bodyPt),
          bold: extra.bold || r.bold,
          color: extra.color,
          break: i > 0 ? 1 : undefined,
        })
      );
    });
  }
  return out;
}

/** 도장 자리 글자의 색 */
const sealInk = (s: RS) => (s.ink ? '000000' : '808080');

/** 블록 뒤에 띄우는 빈 문단들. 문서 끝에 오면 자리를 차지하지 않게 바꾼다 */
const GAPS = new WeakSet<object>();
const asGap = (p: Paragraph): Paragraph => {
  GAPS.add(p);
  return p;
};

/** data URL → 바이트와 크기(png는 머리에서 읽고, jpeg는 3:1로 가정) */
function imageOf(dataUrl: string | undefined): { data: Buffer; type: 'png' | 'jpg'; w: number; h: number } | null {
  const m = dataUrl?.match(/^data:image\/(png|jpeg);base64,(.+)$/);
  if (!m) return null;
  const data = Buffer.from(m[2], 'base64');
  if (m[1] === 'png' && data.length > 24) return { data, type: 'png', w: data.readUInt32BE(16), h: data.readUInt32BE(20) };
  return { data, type: 'jpg', w: 300, h: 100 };
}

/** 최대 상자(mm)에 맞춘 그림(px, 96dpi) */
function imageRun(img: NonNullable<ReturnType<typeof imageOf>>, maxWmm: number, maxHmm: number): ImageRun {
  const px = (mm: number) => (mm / 25.4) * 96;
  const k = Math.min(px(maxWmm) / img.w, px(maxHmm) / img.h);
  return new ImageRun({ type: img.type, data: img.data, transformation: { width: Math.round(img.w * k), height: Math.round(img.h * k) } });
}

const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE };

const mmT = (mm: number) => convertMillimetersToTwip(mm);
/** 표 사이 간격. 빈 문단의 기본 줄 높이가 끼지 않게 높이를 고정한다 */
const gapPara = (mm: number) => asGap(new Paragraph({ spacing: { before: 0, after: 0, line: mmT(mm), lineRule: LineRuleType.EXACT }, children: [] }));
/** 줄 높이 고정. 맑은 고딕은 워드 기본 줄 높이가 커서 자동에 맡기면 한 장을 넘긴다 */
const exact = (s: DocStyle, size: number, ratio = lineOf(s)) => ({ line: Math.round(size * ratio * 20), lineRule: LineRuleType.EXACT });
const formOuter = (s: RS) => s.sk.outer.color;

/**
 * 칸 위아래 여백. 칸 여백(tcMar)이 아니라 문단 간격으로 준다.
 * 칸 여백을 쓰면 워드가 인쇄할 때 세로선을 여백 높이에서 끊어 그려서, PDF로 뽑으면 칸마다 선 굵기와 진하기가 달라 보인다.
 * contextualSpacing은 쓰지 않는다. 워드가 위아래 칸 사이에도 적용해서 여백이 사라진다
 */
const padded = (pad: number) => ({ before: pad, after: pad });

interface Edge { top?: boolean; bottom?: boolean; left?: boolean; right?: boolean }

/** 바깥쪽이면 진한 선, 안쪽이면 옅은 선 */
function formBorders(s: RS, e: Edge, closed = false, rule?: Skin['headRule']) {
  const of = (l: { color: string; sz: number }) => ({ style: BorderStyle.SINGLE, size: l.sz, color: l.color });
  const out = of(s.sk.outer);
  const inn = of(s.sk.inner);
  const g = closed ? 'full' : s.k.grid;
  const end = g === 'sides' ? NONE : out;
  const side = g === 'open' ? { left: NONE, right: NONE } : { left: e.left ? end : inn, right: e.right ? end : inn };
  return { top: e.top ? out : inn, bottom: rule ? of(rule) : e.bottom ? out : inn, ...side };
}

/** 칸 이름. room은 칸 폭(mm)으로, 짧은 이름을 벌려 쓸 때 본다 */
function labelRuns(label: string, s: RS, tone: Tone = s.sk.label, room = 0, fit = s.sk.fit): TextRun[] {
  const o = { font: s.font, size: half(s.bodyPt), bold: tone.bold, color: tone.color };
  const gap = spreadOf(label, s, fit, room);
  if (gap) return [new TextRun({ ...o, text: label.slice(0, -1), characterSpacing: Math.round(s.bodyPt * 20 * gap) }), new TextRun({ ...o, text: label.slice(-1) })];
  return label.split('\n').map((t, i) => new TextRun({ ...o, text: t, break: i ? 1 : undefined }));
}

/** 글자 위에 겹쳐 찍는 직인. 세로 위치는 문단 위 간격까지 넣어 재므로 칸 안에서는 그 간격(pad, mm)만큼 내린다 */
function stampRun(seal: NonNullable<ReturnType<typeof imageOf>>, mm: number, at: [number, number] = [-mm / 2 - 1.5, -mm / 2 + 3], pad = 0): ImageRun {
  const px = (mm / 25.4) * 96;
  const k = Math.min(px / seal.w, px / seal.h);
  const emu = (v: number) => Math.round(v * 36000);
  return new ImageRun({
    type: seal.type,
    data: seal.data,
    transformation: { width: Math.round(seal.w * k), height: Math.round(seal.h * k) },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.CHARACTER, offset: emu(at[0]) },
      verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: emu(at[1] + pad) },
      allowOverlap: true,
      layoutInCell: true,
      behindDocument: true,
    },
  });
}

interface FCell {
  size?: number;
  children: (TextRun | ImageRun)[];
  /** 여러 문단. 있으면 children 대신 쓴다. 첫 문단 위와 끝 문단 아래에 칸 여백을 넣어서 준다 */
  paras?: Paragraph[];
  w: number;
  span?: number;
  rows?: number;
  head?: boolean;
  /** 이름 칸의 모양. 없으면 기본 칸 이름 */
  tone?: Tone;
  /** 스타일과 상관없이 네 면을 닫는다(결재란) */
  closed?: boolean;
  /** 표 머리 아래 선 */
  rule?: Skin['headRule'];
  align?: Align;
  edge: Edge;
  /** 다음 행과 같은 쪽에 둔다 */
  keep?: boolean;
  /** 위에서부터 쓴다(높이를 준 본문 칸) */
  top?: boolean;
  /** 세로로 합친 칸. more는 위 칸에 이어지는 자리 */
  merge?: 'start' | 'more';
}

function formCell(c: FCell, s: RS): TableCell {
  const fill = c.head ? (c.tone ?? s.sk.label).fill : null;
  const pad = padded(mmT(padY(s.k)));
  const left = c.head && c.align !== 'left' ? 60 : 120;
  const right = c.head && c.align !== 'right' ? 60 : 120;
  return new TableCell({
    children: c.paras ?? [
      new Paragraph({ keepNext: c.keep, alignment: c.align ? ALIGN[c.align] : undefined, spacing: { ...pad, ...exact(s, c.size ?? s.bodyPt) }, children: c.children }),
    ],
    borders: formBorders(s, c.edge, c.closed, c.rule),
    columnSpan: c.span,
    rowSpan: c.rows,
    // rowSpan을 쓰면 라이브러리가 넣는 빈 칸에 '다음 줄과 같은 쪽' 표시가 없어 워드가 표를 아무 데서나 나눈다. 나눔을 막을 표는 직접 합친다
    verticalMerge: c.merge === 'start' ? VerticalMergeType.RESTART : c.merge ? VerticalMergeType.CONTINUE : undefined,
    verticalAlign: c.top ? VerticalAlign.TOP : VerticalAlign.CENTER,
    shading: fill ? { type: ShadingType.SOLID, color: fill, fill } : undefined,
    width: { size: twipOf(c.w), type: WidthType.DXA },
    margins: { top: 0, bottom: 0, left, right },
  });
}

const formRow = (cells: TableCell[], s: RS, mm = rowMm(s, s.k), header = false, split = false) =>
  new TableRow({ cantSplit: !split, tableHeader: header || undefined, height: { value: mmT(mm), rule: HeightRule.ATLEAST }, children: cells });

const formTable = (pcts: number[], rows: TableRow[]) =>
  new Table({ width: { size: CONTENT_TWIP, type: WidthType.DXA }, columnWidths: pcts.map(twipOf), layout: TableLayoutType.FIXED, rows });

/** 번호나 줄표를 내어쓴 문단 */
const markPara = (mark: string, list: (TextRun | ImageRun)[], s: RS, spacing: { before?: number; after: number; line: number; lineRule: (typeof LineRuleType)[keyof typeof LineRuleType] }, opts: { left?: number; mm?: number; keepNext?: boolean; justify?: boolean } = {}) => {
  const hang = mmT(opts.mm ?? markMm(mark));
  return new Paragraph({
    keepNext: opts.keepNext,
    widowControl: true,
    alignment: opts.justify ? AlignmentType.BOTH : undefined,
    spacing: { before: 0, ...spacing },
    indent: { left: hang + mmT(opts.left ?? 0), hanging: hang },
    children: [new TextRun({ children: [mark, new Tab()], font: s.font, size: half(s.bodyPt) }), ...list],
  });
};

function valueRuns(c: FormCell, s: RS, L: LocalePack, brand?: DocBrand, pad = 0): (TextRun | ImageRun)[] {
  const out: (TextRun | ImageRun)[] = runs(c.value, s);
  if (c.seal) {
    out.push(...runs([{ text: ` ${L.seal ?? ''}` }], s, { color: sealInk(s) }));
    const seal = c.seal === true ? imageOf(brand?.seal) : null;
    if (seal) out.push(stampRun(seal, 17, undefined, pad));
  }
  return out;
}

/** 묶음의 행별 칸 목록. ws는 [묶음, 이름, 값, 이름, 값] 폭(%). 묶음 폭이 0이면 네 칸 표 */
function groupCells(g: FormGroup, ws: number[], s: RS, L: LocalePack, brand: DocBrand | undefined, edge: { top: boolean; bottom: boolean }, keeps: (row: number) => boolean = () => false): TableCell[][] {
  const labelAlign = s.k.labelAlign;
  const sided = ws[0] > 0;
  return g.rows.map((r, i) => {
    const keep = keeps(i);
    const top = edge.top && i === 0;
    const bottom = edge.bottom && i === g.rows.length - 1;
    const out: TableCell[] = [];
    if (g.label)
      out.push(
        formCell({ children: i ? [] : labelRuns(g.label, s, s.sk.group), tone: s.sk.group, w: ws[0], merge: g.rows.length < 2 ? undefined : i ? 'more' : 'start', head: true, align: 'center', keep, edge: { top: edge.top && i === 0, bottom, left: true } }, s)
      );
    const all = 100 - (g.label ? ws[0] : 0);
    const allSpan = g.label || !sided ? 4 : 5;
    r.forEach((c, j) => {
      const first = !g.label && j === 0;
      const paras = c.paras?.map((p, n) => {
        const spacing = { before: n ? 0 : mmT(padY(s.k) + (c.tall ? 0.8 : 0)), after: mmT(n === c.paras!.length - 1 ? padY(s.k) : CELL_GAP), ...exact(s, s.bodyPt) };
        return p.mark ? markPara(p.mark, runs(p.runs, s), s, spacing, { keepNext: keep }) : new Paragraph({ keepNext: keep, widowControl: true, spacing, children: runs(p.runs, s) });
      });
      const body = { children: paras ? [] : valueRuns(c, s, L, brand, padY(s.k)), paras: paras?.length ? paras : undefined, keep, top: !!c.tall };
      if (c.bar) {
        out.push(formCell({ children: runs(c.value, s, { bold: s.sk.head.bold, color: s.sk.head.color }), tone: s.sk.head, w: all, span: allSpan, head: true, align: 'center', keep: true, edge: { top, bottom, left: first, right: true } }, s));
        return;
      }
      if (!c.label) {
        out.push(formCell({ ...body, w: all, span: allSpan, edge: { top, bottom, left: first, right: true } }, s));
        return;
      }
      const wide = first && sided;
      out.push(formCell({ children: labelRuns(c.label, s, s.sk.label, (PAGE_MM.w * (wide ? ws[0] + ws[1] : ws[j ? 3 : 1])) / 100), w: wide ? ws[0] + ws[1] : ws[j ? 3 : 1], span: wide ? 2 : undefined, head: true, align: labelAlign, keep, edge: { top, bottom, left: first } }, s));
      const solo = r.length === 1;
      out.push(formCell({ ...body, w: solo ? ws[2] + ws[3] + ws[4] : ws[j ? 4 : 2], span: solo ? 3 : undefined, edge: { top, bottom, right: solo || j === 1 } }, s));
    });
    return out;
  });
}

const rowTall = (r: FormRow, s: RS) => Math.max(rowMm(s, s.k), ...r.map((c) => c.tall ?? 0));
/** 긴 본문 칸은 쪽 사이에서 나뉘어도 된다 */
const rowSplit = (r: FormRow) => r.some((c) => (c.paras?.length ?? 0) > 4 || linesIn(c.value.map((x) => x.text).join(''), 120, 10) > 8);

/** keep: 표 전체를 한 쪽에 둔다. edge.bottom이 없으면(다음 표와 이어지면) 마지막 행도 다음 표에 붙인다 */
function groupsTable(groups: FormGroup[], s: RS, L: LocalePack, brand: DocBrand | undefined, edge: { top: boolean; bottom: boolean }, keep = false): Table {
  const ws = formWidths(groups, s);
  const rows = groups.flatMap((g, i) => {
    const cells = groupCells(g, ws, s, L, brand, { top: i === 0 && edge.top, bottom: i === groups.length - 1 && edge.bottom }, (n) => keep && !(edge.bottom && i === groups.length - 1 && n === g.rows.length - 1));
    return cells.map((c, n) => formRow(c, s, rowTall(g.rows[n], s), false, rowSplit(g.rows[n])));
  });
  return formTable(ws[0] > 0 ? ws : ws.slice(1), rows);
}

/** mm: 행 높이. 빈 칸에 글 한 줄이 들어갈 만한지 볼 때 쓴다 */
function gridCell(c: GridCell, w: number, s: RS, keep: boolean, mm: number, frame?: Edge, more = false, brand?: DocBrand, rules = false, dense = false, plain = false): TableCell {
  const pad = dense ? 0.15 : 0.6;
  const edge = c.edge ?? (c.kind && c.kind !== 'none' ? 'trbl' : '');
  const line = { style: BorderStyle.SINGLE, size: 4, color: formOuter(s) };
  const on = (e: string) => (edge.includes(e) ? line : NONE);
  const fill = c.kind === 'head' ? (frame ? s.sk.head.fill : s.headerBgColor) : c.kind === 'bar' ? s.sk.bar : null;
  const size = c.small ? (rules ? s.bodyPt - 1 : smallPt(s, dense)) : s.bodyPt;
  const seal = c.seal ? imageOf(brand?.seal) : null;
  const empty = more || !c.runs?.length;
  const lineMm = (pt: number) => (pt * lineOf(s) * 25.4) / 72;
  // 선이 있는 빈 칸은 받은 사람이 워드에서 채우는 자리다. 줄 높이가 낮으면 쓴 글이 잘리므로 그 표의 글과 같게 둔다
  const blank = empty && !more && (!!frame || edge.includes('b')) && mm >= lineMm(size) + pad * 2;
  const bare = empty && !blank;
  // 줄이 높아져 문단이 위로 올라간 만큼 도장을 내린다
  const drop = blank ? lineMm(size) - lineMm(2) + pad : 0;
  const list = c.kind === 'head' && frame ? (c.runs ?? []).map((r) => ({ ...r, bold: s.sk.head.bold })) : (c.runs ?? []);
  const room = padded(bare ? 0 : mmT(pad));
  if (plain && (c.name || c.mark || c.runs?.length)) {
    const kids = [
      ...(c.name ? labelRuns(c.name, s, { ...s.sk.label, bold: false }, (PAGE_MM.w * w) / 100, s.sk.fit === 'none' ? 'none' : 'spread') : []),
      ...runs(c.runs ?? [], s, { color: c.runs?.[0]?.bold ? s.titleColor : undefined }),
      ...(c.mark ? runs([{ text: c.mark }], s) : []),
      ...(seal ? [stampRun(seal, 17, undefined, pad)] : []),
    ];
    return new TableCell({
      children: [new Paragraph({ keepNext: keep, alignment: c.align ? ALIGN[c.align] : undefined, spacing: { ...padded(mmT(pad)), ...exact(s, s.bodyPt) }, children: kids })],
      borders: { top: NONE, right: NONE, bottom: on('b'), left: NONE },
      columnSpan: c.span,
      verticalAlign: VerticalAlign.TOP,
      width: { size: twipOf(w), type: WidthType.DXA },
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });
  }
  return new TableCell({
    children: [new Paragraph({ keepNext: keep, alignment: c.align ? ALIGN[c.align] : undefined, spacing: { ...room, ...exact(s, bare ? 2 : size) }, ...(!bare && size !== s.bodyPt ? { run: { size: half(size) } } : {}), children: empty ? (seal ? [stampRun(seal, 11, [2, -10.5 + drop], bare ? 0 : pad)] : []) : [...runs(list, s, { size, color: c.kind === 'head' && frame ? s.sk.head.color : rules && c.small ? '555555' : undefined }), ...(seal ? [stampRun(seal, 18, undefined, pad)] : [])] })],
    borders: frame ? formBorders(s, frame) : { top: on('t'), right: on('r'), bottom: on('b'), left: on('l') },
    columnSpan: c.span,
    verticalMerge: more ? VerticalMergeType.CONTINUE : (c.rows ?? 1) > 1 ? VerticalMergeType.RESTART : undefined,
    verticalAlign: rules ? VerticalAlign.BOTTOM : VerticalAlign.CENTER,
    shading: fill ? { type: ShadingType.SOLID, color: fill, fill } : undefined,
    width: { size: twipOf(w), type: WidthType.DXA },
    margins: { top: 0, bottom: 0, left: c.small || bare || rules ? 0 : 60, right: c.small || bare || rules ? 0 : 60 },
  });
}

/** 자유 칸 표. 서명 밑줄 표(rules)도 이것으로 그린다 */
function gridTable(b: { cols: number[]; rows: GridRow[]; frame?: boolean; dense?: boolean; plain?: string }, s: RS, whole: boolean, rules = false, brand?: DocBrand): Table {
  const total = b.cols.reduce((a, x) => a + x, 0) || 1;
  const ws = b.cols.map((w) => (w / total) * 100);
  // 위 행에서 내려온 세로 병합 칸 자리에는 이어지는 칸을 넣는다(formCell과 같은 이유로 직접 합친다)
  const held = new Map<number, { c: GridCell; left: number }>();
  const rows = b.rows.map((r, n) => {
    const cells: TableCell[] = [];
    const queue = [...r.cells];
    // 선 없는 서명란은 뒤따르는 빈 문단까지 붙여, 쪽 끝에 딱 맞을 때 빈 쪽이 생기지 않게 한다
    const keep = whole && (!!b.plain || n < b.rows.length - 1);
    for (let at = 0; at < ws.length; ) {
      const up = held.get(at);
      const c = up?.c ?? queue.shift();
      if (!c) break;
      const span = c.span ?? 1;
      const rest = (up ? up.left : (c.rows ?? 1)) - 1;
      const w = ws.slice(at, at + span).reduce((a, x) => a + x, 0);
      const edge = b.frame ? { top: n === 0, bottom: n === b.rows.length - 1, left: at === 0, right: at + span >= ws.length } : undefined;
      cells.push(gridCell(c, w, s, keep, r.mm ?? rowMm(s, s.k), edge, !!up, brand, rules, b.dense, !!b.plain));
      if (rest > 0) held.set(at, { c, left: rest });
      else held.delete(at);
      at += span;
    }
    const texty = r.cells.some((c) => c.runs?.length || c.name);
    return new TableRow({ cantSplit: true, height: { value: mmT(r.mm ?? rowMm(s, s.k)), rule: texty || !r.mm ? HeightRule.ATLEAST : HeightRule.EXACT }, children: cells });
  });
  return formTable(ws, rows);
}

/** 제목과 결재란 치수의 표. 제목이 없으면 결재란만 오른쪽에 둔다 */
function approvalCells(roles: string[], s: RS, L: LocalePack): [TableCell[], TableCell[]] {
  const pct = (mm: number) => (mm / PAGE_MM.w) * 100;
  const last = roles.length - 1;
  return [
    [
      formCell({ children: labelRuns(L.approvalSide, s), w: pct(APPROVAL.side), rows: 2, head: true, closed: true, align: 'center', keep: true, edge: { top: true, bottom: true, left: true } }, s),
      ...roles.map((r, i) => formCell({ children: labelRuns(r, s), w: pct(APPROVAL.role), head: true, closed: true, align: 'center', keep: true, edge: { top: true, right: i === last } }, s)),
    ],
    roles.map((_, i) => formCell({ children: [], w: pct(APPROVAL.role), closed: true, keep: true, edge: { bottom: true, right: i === last } }, s)),
  ];
}

const TABLES = new Set<string>(['table', 'form', 'callout', 'grid']);

interface Near {
  prev?: Block;
  next?: Block;
}

function block(b: Block, s: RS, L: LocalePack, brand: DocBrand | undefined, joined: boolean, layout: DocLayout, near: Near): (Paragraph | Table)[] {
  const tail = 'join' in b && b.join ? [] : [gapPara(BLOCK_GAP)];
  const bottomEdge = !('join' in b && b.join);
  const prose = proseOf(s, layout);
  const nt = near.next?.type;
  // 서명란만 다음 쪽에 남지 않게 앞 글을 붙여 보낸다
  const stick = nt === 'signature' || nt === 'table' || nt === 'form' || nt === 'callout' || nt === 'grid';
  switch (b.type) {
    case 'title': {
      const left = s.k.titleAlign === 'left';
      const size = titlePtOf(b, s, layout);
      const align = left ? AlignmentType.LEFT : AlignmentType.CENTER;
      const rule = b.roles || b.sub ? undefined : s.k.titleRule;
      // 문단 테두리는 글 바깥에 그려진다. 띠의 양 끝이 표와 맞도록 그만큼 들인다
      const inset = mmT(BOX_PAD);
      const boxLine = { style: BorderStyle.SINGLE, size: 8, color: '000000', space: Math.round((BOX_PAD * 72) / 25.4) };
      const after = b.roles ? 0 : mmT(TITLE_GAP);
      const out = [
        new Paragraph({
          alignment: align,
          keepNext: true,
          spacing: { before: 0, after: b.sub ? 0 : after, ...exact(s, size) },
          indent: rule === 'box' ? { left: inset, right: inset } : undefined,
          border:
            rule === 'box'
              ? { top: boxLine, bottom: boxLine, left: boxLine, right: boxLine }
            : rule === 'double'
              ? { bottom: { style: BorderStyle.DOUBLE, size: 6, color: '333333', space: 6 } }
              : rule === 'frame'
                  ? { top: { style: BorderStyle.SINGLE, size: 18, color: formOuter(s), space: 5 }, bottom: { style: BorderStyle.SINGLE, size: 6, color: formOuter(s), space: 5 } }
                  : undefined,
          children: [new TextRun({ text: b.placeholder ? '' : titleOf(b.text, s.k), font: s.headFont ?? s.font, size: half(size), bold: true, color: s.titleColor, characterSpacing: Math.round(size * (left ? 0 : (s.titleGap ?? 0.2)) * 20) })],
        }),
        ...(b.sub
          ? [new Paragraph({ alignment: align, keepNext: true, spacing: { before: 0, after, ...exact(s, s.bodyPt + 1) }, children: [new TextRun({ text: b.sub, font: s.font, size: half(s.bodyPt + 1), color: '444444', characterSpacing: 16 })] })]
          : []),
      ];
      if (!b.roles) return out;
      const rest = PAGE_MM.w - APPROVAL.side - APPROVAL.role * b.roles.names.length;
      const [h1, h2] = approvalCells(b.roles.names, s, L);
      // 공공기관: 결재란과 높이가 같은 제목 띠
      const band = s.k.titleRule === 'box' && !b.sub;
      const edge = { style: BorderStyle.SINGLE, size: 8, color: '000000' };
      const wide = band ? rest - BOX_GAP : rest;
      const box = new TableCell({
        borders: band ? { top: edge, bottom: edge, left: edge, right: edge } : NO_BORDERS,
        rowSpan: 2,
        verticalAlign: VerticalAlign.CENTER,
        width: { size: mmT(wide), type: WidthType.DXA },
        margins: { top: 0, bottom: 0, left: 0, right: band ? 0 : mmT(6) },
        children: out,
      });
      const space = new TableCell({ borders: { ...NO_BORDERS, ...(band ? { left: edge } : {}) }, rowSpan: 2, width: { size: mmT(BOX_GAP), type: WidthType.DXA }, children: [new Paragraph({ spacing: { before: 0, after: 0, ...exact(s, 2) } })] });
      const table = new Table({
        width: { size: CONTENT_TWIP, type: WidthType.DXA },
        columnWidths: [mmT(wide), ...(band ? [mmT(BOX_GAP)] : []), mmT(APPROVAL.side), ...b.roles.names.map(() => mmT(APPROVAL.role))],
        layout: TableLayoutType.FIXED,
        rows: [formRow([box, ...(band ? [space] : []), ...h1], s, APPROVAL.head), formRow(h2, s, APPROVAL.sign)],
      });
      return [table, gapPara(6)];
    }
    case 'heading': {
      const lv = b.level ?? 2;
      const size = lv === 1 ? s.headingPt + 2 : lv === 3 ? s.bodyPt + 0.5 : s.headingPt;
      const [before, after] = lv === 1 ? [11, 4] : lv === 3 ? [4.2, 1] : [6, 2.4];
      const mark = lv === 2 ? s.k.headingMark : 'none';
      const gap = near.prev?.type === 'title' ? 0 : mmT(before);
      // 왼쪽 막대는 문단 위 간격까지 그려지므로 간격을 앞 문단으로 뺀다
      const apart = mark === 'bar' && gap > 0;
      return [
        ...(apart ? [new Paragraph({ keepNext: true, spacing: { before: 0, after: 0, line: gap, lineRule: LineRuleType.EXACT }, children: [] })] : []),
        new Paragraph({
          keepNext: true,
          keepLines: true,
          alignment: lv === 1 ? AlignmentType.CENTER : undefined,
          spacing: { before: apart ? 0 : gap, after: mmT(after), ...exact(s, size) },
          indent: mark === 'bar' ? { left: mmT(2.6) } : undefined,
          border:
            mark === 'bar' ? { left: { style: BorderStyle.SINGLE, size: 18, color: s.headingColor, space: 6 } } : undefined,
          children: [new TextRun({ text: b.text, font: s.headFont ?? s.font, size: half(size), bold: true, color: s.headingColor, characterSpacing: lv === 1 ? Math.round(size * 3) : undefined })],
        }),
      ];
    }
    case 'paragraph': {
      const size = b.note ? s.bodyPt - 1 : s.bodyPt;
      return [
        new Paragraph({
          keepNext: !b.note && stick,
          // 서명 앞 문단은 나누지 않고 통째로 넘긴다(미리보기와 같은 규칙)
          keepLines: (!b.note && nt === 'signature') || undefined,
          widowControl: true,
          alignment: b.align ? ALIGN[b.align] : s.justify && !b.note && !hasBlank(b.runs) ? AlignmentType.BOTH : undefined,
          spacing: { before: b.note && near.prev?.type === 'signature' && !near.prev.issuer ? mmT(7) : 0, after: mmT(s.tableGap && !b.note && TABLES.has(nt ?? '') ? s.tableGap : PARA_GAP), ...exact(s, size, prose) },
          children: runs(b.runs, s, { size, color: b.note ? (s.ink ? '000000' : '555555') : undefined, prose: true }),
        }),
      ];
    }
    case 'list': {
      const start = b.start ?? 1;
      const inner = !b.circled && near.prev?.type === 'list' && near.prev.circled;
      const n = b.items.length;
      return b.items.map((it, i) =>
        markPara(b.circled ? circledNum(start + i) : b.ordered ? `${i + 1}.` : L.bullet, runs(it, s, { prose: true }), s, { after: mmT(i === n - 1 ? listEnd(s, nt === 'list') : itemGap(s)), ...exact(s, s.bodyPt, prose) }, { mm: b.circled ? 6 : undefined, left: inner ? 6 : 0, keepNext: i === n - 1 && nt === 'signature', justify: s.justify && !hasBlank(it) })
      );
    }
    case 'form':
      return [groupsTable(b.groups, s, L, brand, { top: !joined, bottom: bottomEdge }, keepsWhole(b, s, s.k)), ...tail];
    case 'masthead': {
      const wide = b.from ? MAST_TEXT : MAST_LEFT;
      const right = 100 - wide;
      const ws = MAST_COLS.map((w) => (w * right) / 100);
      const seal = b.from ? imageOf(brand?.seal) : null;
      const textLine = (l: Inline[], stamp = false) => new Paragraph({ spacing: { after: mmT(0.8), ...exact(s, s.bodyPt) }, children: [...runs(l, s), ...(stamp && seal ? [stampRun(seal, 18, [1, -6])] : [])] });
      const rows = b.from
        ? [[new TableCell({ borders: NO_BORDERS, verticalAlign: VerticalAlign.TOP, width: { size: twipOf(right), type: WidthType.DXA }, margins: { top: 0, bottom: 0, left: 0, right: 0 }, children: b.from.map((l, i) => textLine(l, i === b.from!.findIndex((x) => x[0]?.bold))) })]]
        : groupCells(b.party, ws, s, L, brand, { top: true, bottom: true });
      const left = new TableCell({
        borders: NO_BORDERS,
        rowSpan: rows.length,
        verticalAlign: VerticalAlign.TOP,
        width: { size: twipOf(wide), type: WidthType.DXA },
        margins: { top: 0, bottom: 0, left: 0, right: mmT(4) },
        children: [
          new Paragraph({
            spacing: { after: mmT(2), ...exact(s, s.bodyPt + 4) },
            border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: formOuter(s), space: 2 } },
            children: runs(b.to, s, { bold: true, size: s.bodyPt + 4 }),
          }),
          ...b.lines.map((l) => textLine(l)),
        ],
      });
      return [formTable(b.from ? [wide, right] : [wide, ...ws], rows.map((r, i) => formRow(i === 0 ? [left, ...r] : r, s))), gapPara(BLOCK_GAP + 1)];
    }
    case 'callout':
      return [
        formTable(
          [CALLOUT_W, 100 - CALLOUT_W],
          [
            formRow(
              [
                formCell({ children: labelRuns(b.label, s, s.sk.total), tone: s.sk.total, w: CALLOUT_W, head: true, align: s.k.labelAlign, keep: b.join, edge: { top: !joined, bottom: bottomEdge, left: true } }, s),
                formCell({ size: s.bodyPt + 2, children: runs(b.value, s, { bold: true, size: s.bodyPt + 2 }), w: 100 - CALLOUT_W, keep: b.join, edge: { top: !joined, bottom: bottomEdge, right: true } }, s),
              ],
              s,
              rowMm(s, s.k) + 3
            ),
          ]
        ),
        ...tail,
      ];
    case 'table': {
      const raw = b.widths ?? b.head.map(() => 1);
      const total = raw.reduce((a, x) => a + x, 0) || 1;
      const ws = raw.map((w) => (w / total) * 100);
      const last = ws.length - 1;
      const foot = b.foot ?? [];
      const spans = rowSpans(b.rows, b.merge);
      const whole = keepsWhole(b, s, s.k);
      const head = formRow(b.head.map((h, i) => formCell({ children: labelRuns(h, s, s.sk.head, headRoom(ws[i], s)), tone: s.sk.head, rule: s.sk.headRule, w: ws[i], head: true, align: s.sk.headAlign === 'col' ? (b.align?.[i] ?? 'left') : 'center', keep: true, edge: { top: !joined, left: i === 0, right: i === last } }, s)), s, undefined, true);
      const body = b.rows.map((r, n) =>
        formRow(
          r.flatMap((c, i) => {
            const m = spans[n][i];
            const more = !m;
            const joinedCell = more || m > 1;
            const end = n + Math.max(1, m) >= b.rows.length;
            const next = !more && m > 1 ? false : end;
            // 합계 줄만 다음 쪽에 남지 않게 마지막 두 줄은 합계와 붙인다
            const keep = (whole && (n < b.rows.length - 1 || !bottomEdge)) || (foot.length > 0 && (whole || n >= b.rows.length - 2));
            return [formCell({ children: more ? [] : runs(c, s), w: ws[i], merge: joinedCell ? (more ? 'more' : 'start') : undefined, keep, top: b.top, align: b.align?.[i], edge: { left: i === 0, right: i === last, bottom: bottomEdge && !foot.length && next } }, s)];
          }),
          s,
          undefined,
          false,
          r.some((c, i) => linesIn(c.map((x) => x.text).join(''), (PAGE_MM.w * ws[i]) / 100 - 4.8, s.bodyPt) > 10)
        )
      );
      const footRows = foot.map((f, n) => {
        const bottom = bottomEdge && n === foot.length - 1;
        const at = Math.min(last, Math.max(1, f.at ?? last));
        const sum = (a: number, z: number) => ws.slice(a, z).reduce((x, y) => x + y, 0);
        const main = n === foot.length - 1;
        return formRow(
          [
            formCell({ children: runs([{ text: f.label }], s, { bold: main || s.sk.label.bold, color: main && !s.sk.label.fill ? '222222' : s.sk.label.color }), w: sum(0, at), span: at, head: true, align: 'right', keep: !bottom, edge: { left: true, bottom } }, s),
            formCell({ size: s.bodyPt + 1, children: runs(f.value, s, main ? { bold: true, size: s.bodyPt + 1 } : {}), w: ws[at], align: b.align?.[at] === 'center' ? 'center' : 'right', keep: !bottom, edge: { right: at === last, bottom } }, s),
            ...(at < last ? [formCell({ children: [], w: sum(at + 1, last + 1), span: last - at, keep: !bottom, edge: { right: true, bottom } }, s)] : []),
          ],
          s
        );
      });
      const cap = b.cap
        ? [new Paragraph({ keepNext: true, alignment: AlignmentType.RIGHT, spacing: { before: 0, after: mmT(0.6), ...exact(s, s.bodyPt - 1) }, children: runs([{ text: b.cap }], s, { size: s.bodyPt - 1, color: '444444' }) })]
        : [];
      return [...cap, formTable(ws, [head, ...body, ...footRows]), ...tail];
    }
    case 'grid':
      return [gridTable(b, s, keepsWhole(b, s, s.k)), gapPara(BLOCK_GAP)];
    case 'break':
      return [new Paragraph({ pageBreakBefore: true, spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT }, children: [] })];
    case 'cover': {
      const m = coverMm(b, s, L.id);
      const align = s.k.titleAlign === 'left' ? AlignmentType.LEFT : AlignmentType.CENTER;
      const rule = { style: BorderStyle.SINGLE, size: 12, color: formOuter(s), space: 22 };
      const line = (runsOf: TextRun[], size: number, before = 0) => new Paragraph({ alignment: align, spacing: { before: mmT(before), after: 0, ...exact(s, size) }, children: runsOf });
      const low = { style: BorderStyle.SINGLE, size: 4, color: s.sk.inner.color };
      const cellOf = (kids: TextRun[], mm: number) =>
        new TableCell({ borders: { ...NO_BORDERS, bottom: low }, verticalAlign: VerticalAlign.CENTER, width: { size: mmT(mm), type: WidthType.DXA }, margins: { left: 60, right: 60 }, children: [new Paragraph({ spacing: { before: 0, after: 0, ...exact(s, s.bodyPt + 1) }, children: kids })] });
      const w = PAGE_MM.w * 0.62;
      return [
        gapPara(m.top),
        new Paragraph({ alignment: align, ...(s.k.titleRule === 'box' ? { border: { top: { ...rule, color: '000000' }, bottom: { ...rule, color: '000000' }, left: { ...rule, color: '000000', space: 5 }, right: { ...rule, color: '000000', space: 5 } }, indent: { left: 100, right: 100 } } : { border: { top: rule, bottom: rule } }), spacing: { before: 0, after: 0, ...exact(s, m.pt) }, children: [new TextRun({ text: b.title, font: s.headFont ?? s.font, size: half(m.pt), bold: true, color: s.titleColor, characterSpacing: Math.round(m.pt * 2) })] }),
        ...(b.sub ? [line(runs(b.sub, s, { size: s.bodyPt + 4, color: '333333' }), s.bodyPt + 4, 11)] : []),
        gapPara(m.gap1 + (b.sub ? 0 : 10)),
        new Table({
          width: { size: mmT(w), type: WidthType.DXA },
          columnWidths: [mmT(w * 0.34), mmT(w * 0.66)],
          alignment: align,
          layout: TableLayoutType.FIXED,
          rows: b.lines.map((l) => new TableRow({ height: { value: mmT(m.row), rule: HeightRule.ATLEAST }, children: [cellOf(labelRuns(l.label, s), w * 0.34), cellOf(runs(l.value, s, { size: s.bodyPt + 1 }), w * 0.66)] })),
        }),
        gapPara(m.gap2),
        line(runs(b.org, s.headFont ? { ...s, font: s.headFont } : s, { size: s.bodyPt + 8, bold: true }), s.bodyPt + 8),
      ];
    }
    case 'toc':
      return [
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: mmT(4), after: mmT(12), ...exact(s, s.titlePt + 2) }, children: [new TextRun({ text: L.toc, font: s.headFont ?? s.font, size: half(s.titlePt + 2), bold: true, color: s.titleColor })] }),
        ...(b.items ?? []).map(
          (it) =>
            new Paragraph({
              tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_TWIP, leader: LeaderType.DOT }],
              spacing: { before: 0, after: mmT(4.5), ...exact(s, s.bodyPt + 1) },
              children: [new TextRun({ text: it.text, font: s.font, size: half(s.bodyPt + 1) }), new TextRun({ children: [new Tab(), it.range ?? ''], font: s.font, size: half(s.bodyPt), color: '444444' })],
            })
        ),
      ];
    case 'signature': {
      if (b.issuer) {
        const [g1, g2, g3 = 10] = b.gaps ?? [10, 10];
        const seal = b.issuer.plain ? null : imageOf(brand?.seal);
        const line = (size: number, children: (TextRun | ImageRun)[], before = 0, last = false) =>
          new Paragraph({ alignment: AlignmentType.CENTER, keepNext: !last, keepLines: true, spacing: { before: mmT(before), after: 0, ...exact(s, size) }, children });
        return [
          ...(b.date ? [line(s.bodyPt + 1, runs(b.date, s, { size: s.bodyPt + 1, prose: true }), g1)] : []),
          line(s.titlePt, runs(b.issuer.name, s, { bold: true, size: s.titlePt, prose: true }), g2),
          line(s.bodyPt + 4, [...runs([...b.issuer.rep, { text: ' ' }], s, { bold: true, size: s.bodyPt + 4 }), ...runs([{ text: L.seal ?? '' }], s, { color: sealInk(s) }), ...(seal ? [stampRun(seal, 20)] : [])], 1, !b.issuer.info && !b.to),
          ...(b.issuer.info ? [line(s.bodyPt - 1, runs(b.issuer.info, s, { size: s.bodyPt - 1, color: '555555' }), 5, !b.to)] : []),
          ...(b.to ? [line(s.bodyPt + 5, runs(b.to, s, { bold: true, size: s.bodyPt + 5 }), g3, true)] : []),
          gapPara(4),
        ];
      }
      const [g1, g2, g3 = 10] = b.gaps ?? [9, 8, 10];
      const d = b.drawn;
      if (!d) return [];
      const out: (Paragraph | Table)[] = [];
      if (b.date) out.push(new Paragraph({ keepNext: true, alignment: AlignmentType.CENTER, spacing: { before: mmT(g1), after: 0, ...exact(s, s.bodyPt + 1) }, children: runs(b.date, s, { size: s.bodyPt + 1, prose: true }) }));
      if ('lines' in d) {
        const at = (PAGE_MM.w * SIGN.left) / 100;
        const ls = d.lines;
        ls.forEach((l, i) =>
          out.push(
            new Paragraph({
              keepNext: i < ls.length - 1 || !!b.to,
              keepLines: true,
              spacing: { before: i ? 0 : mmT(g2), after: mmT(1), ...exact(s, s.bodyPt) },
              indent: { left: mmT(at + SIGN.label + 2), hanging: mmT(SIGN.label + 2) },
              children: [...labelRuns(l.label, s, { ...s.sk.label, color: s.sk.label.fill ? '222222' : s.sk.label.color }, SIGN.label), new TextRun({ children: [new Tab()] }), ...valueRuns(l, s, L, brand)],
            })
          )
        );
      } else {
        out.push(new Paragraph({ keepNext: true, spacing: { before: 0, after: 0, line: mmT(g2), lineRule: LineRuleType.EXACT }, children: [] }));
        out.push('cols' in d ? gridTable(d, s, true, true, brand) : groupsTable(d.groups, s, L, brand, { top: true, bottom: true }, true));
        if (!b.to) out.push(gapPara(BLOCK_GAP));
      }
      if (b.to) out.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: mmT(g3), after: 0, ...exact(s, s.bodyPt + 5) }, children: [...runs(b.to, s, { bold: true, size: s.bodyPt + 5 })] }));
      return out;
    }
    case 'approval': {
      // 제목이 없는 문서의 결재란
      const [h1, h2] = approvalCells(b.roles, s, L);
      const w = APPROVAL.side + APPROVAL.role * b.roles.length;
      return [
        new Table({ width: { size: mmT(w), type: WidthType.DXA }, columnWidths: [mmT(APPROVAL.side), ...b.roles.map(() => mmT(APPROVAL.role))], alignment: AlignmentType.RIGHT, layout: TableLayoutType.FIXED, rows: [formRow(h1, s, APPROVAL.head), formRow(h2, s, APPROVAL.sign)] }),
        gapPara(6),
      ];
    }
    default:
      return [];
  }
}

class Attrs extends XmlAttributeComponent<Record<string, string>> {
  protected readonly xmlKeys = { type: 'w:type', default: 'w:default', styleId: 'w:styleId', val: 'w:val', ascii: 'w:ascii', hAnsi: 'w:hAnsi', eastAsia: 'w:eastAsia', cs: 'w:cs' };
}
class El extends XmlComponent {
  constructor(name: string, attrs: Record<string, string> | null, kids: XmlComponent[] = []) {
    super(name);
    if (attrs) this.root.push(new Attrs(attrs));
    this.root.push(...kids);
  }
}
/**
 * 한국어 문서의 기본 문단. 값을 적지 않으면 워드가 한글을 낱말 중간에서 끊어 '있 / 다.'처럼 한 글자만 다음 줄로 넘긴다.
 * 한글과 숫자 사이를 저절로 벌리는 기능(제 1 조)도 끈다.
 * 라이브러리의 wordWrap 옵션은 반대로 끊는 쪽(0)만 쓸 수 있어 직접 적는다
 */
class KoNormal extends El {
  constructor(font: string, size: number) {
    super('w:style', { type: 'paragraph', default: '1', styleId: 'Normal' }, [
      new El('w:name', { val: 'Normal' }),
      new El('w:pPr', null, [new El('w:wordWrap', { val: '1' }), new El('w:autoSpaceDE', { val: '0' }), new El('w:autoSpaceDN', { val: '0' })]),
      new El('w:rPr', null, [new El('w:rFonts', { ascii: font, hAnsi: font, eastAsia: font, cs: font }), new El('w:sz', { val: String(size) }), new El('w:szCs', { val: String(size) }), new El('w:lang', { val: 'en-US', eastAsia: 'ko-KR' })]),
    ]);
  }
}

export function renderDocx(src: DocModel, opts: DocxOptions = {}): Document {
  const L = localePack(src.locale);
  const base = docStyle(opts.style, L, src.layout);
  const s: RS = { ...base, blankDate: L.blankDate, sk: skinOf(base), k: lookOf(base) };
  const fit = fitDoc(src, s);
  const doc = fit.doc;
  const draw = (b: Block, i: number) => {
    const near = { prev: doc.blocks[i - 1], next: doc.blocks[i + 1] };
    return block(b, s, L, doc.brand, !!near.prev && 'join' in near.prev && !!near.prev.join, doc.layout ?? 'standard', near);
  };
  // 표지와 목차는 저마다 한 쪽을 쓰고, 쪽 번호는 본문부터 센다
  const isFront = (b: Block) => b.type === 'cover' || b.type === 'toc';
  const fronts = doc.blocks.filter(isFront).map((b) => draw(b, doc.blocks.indexOf(b)));
  const children = doc.blocks.flatMap((b, i) => (isFront(b) ? [] : draw(b, i)));
  // 표로 끝나면 워드가 빈 문단을 하나 요구한다. 1pt로 줄여 쪽이 꽉 찼을 때 빈 쪽이 생기지 않게 한다
  if (GAPS.has(children[children.length - 1])) children.splice(-1, 1, gapPara(0.36));
  const logo = imageOf(doc.brand?.logo);
  const header = logo
    ? new Header({
        children: [
          new Paragraph({
            border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E4E6', space: 4 } },
            children: [
              imageRun(logo, 60, 11),
              ...(doc.brand?.company ? [new TextRun({ text: `   ${doc.brand.company}`, font: s.font, size: half(s.bodyPt - 1), bold: true, color: '333333' })] : []),
            ],
          }),
        ],
      })
    : undefined;
  const page = {
    size: { width: mmT(L.paper.w), height: mmT(L.paper.h) },
    margin: {
      top: mmT(L.paper.my),
      bottom: mmT(L.paper.my),
      left: mmT(L.paper.mx),
      right: mmT(L.paper.mx),
    },
  };
  const pn = { font: s.font, size: 16, color: s.ink ? '000000' : '808080' };
  const total = fronts.length ? PageNumber.TOTAL_PAGES_IN_SECTION : PageNumber.TOTAL_PAGES;
  const footer = new Footer({
    children: [new Paragraph({ alignment: AlignmentType.CENTER, children: fit.single ? [] : [new TextRun({ ...pn, children: [L.pageNo[0], PageNumber.CURRENT, L.pageNo[1], total, L.pageNo[2]].filter((x) => x !== '') })] })],
  });
  const blank = new Footer({ children: [new Paragraph({ children: [] })] });
  return new Document({
    creator: 'SuperWord',
    // 언어를 적어야 워드가 일본어 금칙(문장부호가 줄 앞에 오지 않게)과 한자 모양, 영어 맞춤법을 바르게 고른다. 글꼴도 적어야 빈칸에 한국어 워드의 기본 글꼴이 섞이지 않는다
    // 받은 사람이 빈칸에 쓰는 글도 본문과 같은 글꼴과 크기로 나오게 한다
    styles: L.id === 'ko' ? { importedStyles: [new KoNormal(s.font, half(s.bodyPt))] } : { default: { document: { run: { font: s.font, size: half(s.bodyPt), language: L.id === 'ja' ? { value: 'ja-JP', eastAsia: 'ja-JP' } : { value: 'en-US' } } } } },
    title: doc.title,
    sections: [
      ...fronts.map((kids) => ({ properties: { page }, footers: { default: blank }, children: kids })),
      {
        properties: { page: fronts.length ? { ...page, pageNumbers: { start: 1 } } : page },
        headers: header ? { default: header } : undefined,
        footers: { default: footer },
        children,
      },
    ],
  });
}

export async function renderDocxBuffer(doc: DocModel, opts: DocxOptions = {}): Promise<Buffer> {
  return Packer.toBuffer(renderDocx(doc, opts));
}
