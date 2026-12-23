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
  convertMillimetersToTwip,
} from 'docx';
import type { Align, Block, DocBrand, DocLayout, DocModel, FormCell, FormGroup, FormRow, GridCell, Inline, KvRow } from './types';
import { refined, rowSpans, signGroups, signLines } from './compose';
import { fxStyle, lookOf, resolveStyle, skinOf, type DocStyle, type Look, type Skin, type StyleArg, type Tone } from './style';
import { fontFor, localePack, type LocalePack } from './locale';
import { circledNum, dark } from './render-html';
import {
  APPROVAL, BLOCK_GAP, CALLOUT_W, CELL_GAP, LINE, MAST_COLS, MAST_LEFT, PAGE_MM, PARA_GAP, SIGN, TITLE_GAP,
  coverMm, fitDoc, formWidths, linesIn, markMm, padY, proseOf, rowMm, keepsWhole, headRoom, spreadOf, titleOf, titlePtOf,
} from './fit';

/** 문서 모델 → DOCX. 미리보기(render-html)와 같은 모델에서 나오므로 내용이 일치한다. */

export interface DocxOptions {
  style?: StyleArg;
}

const half = (pt: number) => Math.round(pt * 2);

/** 렌더 중 스타일: 색, 크기에 배치 변주(look)까지 */
type RS = DocStyle & { k: Look; /** 표의 선과 칸 이름 모양 */ sk: Skin; /** 새 표 모양을 쓰는 문서 */ fx: boolean };

/** 본문 폭(A4 210mm - 좌우 여백 22mm×2)을 twip으로. 표 열 폭을 이 값의 비율로 고정한다 */
const CONTENT_TWIP = convertMillimetersToTwip(210 - 44);
const twipOf = (pct: number) => Math.round((CONTENT_TWIP * pct) / 100);
/** 비율 목록 → 열 폭(twip). Word와 LibreOffice 모두 tblGrid를 따라야 비율이 지켜진다 */
const gridOf = (pcts: number[]) => {
  const total = pcts.reduce((a, x) => a + x, 0) || 1;
  return pcts.map((p) => twipOf((p / total) * 100));
};

const ALIGN: Record<Align, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
};

function runs(list: Inline[], s: RS, extra: { bold?: boolean; size?: number; color?: string } = {}): TextRun[] {
  const out: TextRun[] = [];
  for (const r of list) {
    const parts = r.text.split('\n');
    parts.forEach((p, i) => {
      out.push(
        new TextRun({
          text: p,
          font: s.font,
          size: half(extra.size ?? s.bodyPt),
          bold: extra.bold || r.bold,
          color: r.placeholder ? '808080' : extra.color,
          break: i > 0 ? 1 : undefined,
        })
      );
    });
  }
  return out;
}

function para(list: Inline[], s: RS, opts: { align?: Align; bold?: boolean; size?: number; after?: number; color?: string; keepNext?: boolean } = {}) {
  return new Paragraph({
    keepNext: opts.keepNext,
    alignment: opts.align ? ALIGN[opts.align] : undefined,
    spacing: { after: opts.after ?? 0, line: 300 },
    children: runs(list, s, { bold: opts.bold, size: opts.size, color: opts.color }),
  });
}

function borders(s: RS, full = false) {
  const b = { style: BorderStyle.SINGLE, size: 4, color: s.borderColor };
  if (s.k.grid === 'open' && !full) return { top: b, bottom: b, left: NONE, right: NONE };
  return { top: b, bottom: b, left: b, right: b };
}

const cellPad = (s: RS) =>
  s.k.density === 'compact' ? { top: 50, bottom: 50, left: 100, right: 100 } : s.k.density === 'airy' ? { top: 120, bottom: 120, left: 160, right: 160 } : { top: 80, bottom: 80, left: 120, right: 120 };

/** 표 머리 칸 색: 회색 칠, 진한 색 칠, 선만 */
const headFill = (s: RS) => (s.k.tableHead === 'dark' ? (dark(s.headingColor) ? '333333' : s.headingColor) : s.k.tableHead === 'line' ? null : s.headerBgColor);
const headText = (s: RS) => (s.k.tableHead === 'dark' ? 'FFFFFF' : s.k.tableHead === 'line' ? s.headingColor : undefined);

function cell(children: Paragraph[], s: RS, opts: { header?: boolean; widthPct?: number; span?: number; plainHeader?: boolean; full?: boolean } = {}) {
  // plainHeader: 정보표 라벨처럼 표 머리 변주를 받지 않는 회색 칸
  const fill = opts.header ? (opts.plainHeader ? s.headerBgColor : headFill(s)) : null;
  return new TableCell({
    children,
    borders: borders(s, opts.full),
    columnSpan: opts.span,
    verticalAlign: VerticalAlign.CENTER,
    shading: fill ? { type: ShadingType.SOLID, color: fill, fill } : undefined,
    width: opts.widthPct ? { size: twipOf(opts.widthPct), type: WidthType.DXA } : undefined,
    margins: cellPad(s),
  });
}

/** 블록 뒤에 띄우는 빈 문단들. 문서 끝에 오면 자리를 차지하지 않게 바꾼다 */
const GAPS = new WeakSet<object>();
const asGap = (p: Paragraph): Paragraph => {
  GAPS.add(p);
  return p;
};
const spacer = (after = 160) => asGap(new Paragraph({ spacing: { after }, children: [] }));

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

function kvTable(rows: KvRow[], cols: 1 | 2, s: RS): Table {
  const per = cols === 2 ? 2 : 1;
  const widths = per === 2 ? [16, 34, 16, 34] : [24, 76];
  const trs: TableRow[] = [];
  for (let i = 0; i < rows.length; i += per) {
    const chunk = rows.slice(i, i + per);
    const cells: TableCell[] = [];
    chunk.forEach((r, j) => {
      cells.push(cell([para([{ text: r.label }], s, { align: s.k.labelAlign, bold: s.k.tableHead !== 'line' })], s, { header: s.k.tableHead !== 'line', plainHeader: true, widthPct: widths[j * 2] }));
      cells.push(cell([para(r.value, s)], s, { widthPct: widths[j * 2 + 1] }));
    });
    while (cells.length < per * 2) {
      cells.push(cell([para([{ text: '' }], s)], s, { header: cells.length % 2 === 0 }));
    }
    trs.push(new TableRow({ children: cells }));
  }
  return new Table({ width: { size: CONTENT_TWIP, type: WidthType.DXA }, columnWidths: gridOf(widths), layout: TableLayoutType.FIXED, rows: trs });
}

/* ── 새 표 모양(compose.ts의 refined 문서) ─────────── */

const mmT = (mm: number) => convertMillimetersToTwip(mm);
/** 표 사이 간격. 빈 문단의 기본 줄 높이가 끼지 않게 높이를 고정한다 */
const gapPara = (mm: number) => asGap(new Paragraph({ spacing: { before: 0, after: 0, line: mmT(mm), lineRule: LineRuleType.EXACT }, children: [] }));
/** 줄 높이 고정. 맑은 고딕은 워드 기본 줄 높이가 커서 자동에 맡기면 한 장을 넘긴다 */
const exact = (size: number, ratio = LINE) => ({ line: Math.round(size * ratio * 20), lineRule: LineRuleType.EXACT });
const formOuter = (s: RS) => s.sk.outer.color;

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
function labelRuns(label: string, s: RS, tone: Tone = s.sk.label, room = 0): TextRun[] {
  const o = { font: s.font, size: half(s.bodyPt), bold: tone.bold, color: tone.color };
  const gap = spreadOf(label, s, s.sk.fit, room);
  if (gap) return [new TextRun({ ...o, text: label.slice(0, -1), characterSpacing: Math.round(s.bodyPt * 20 * gap) }), new TextRun({ ...o, text: label.slice(-1) })];
  return label.split('\n').map((t, i) => new TextRun({ ...o, text: t, break: i ? 1 : undefined }));
}

/** 글자 위에 겹쳐 찍는 직인 */
function stampRun(seal: NonNullable<ReturnType<typeof imageOf>>, mm: number): ImageRun {
  const px = (mm / 25.4) * 96;
  const k = Math.min(px / seal.w, px / seal.h);
  const emu = (v: number) => Math.round(v * 36000);
  return new ImageRun({
    type: seal.type,
    data: seal.data,
    transformation: { width: Math.round(seal.w * k), height: Math.round(seal.h * k) },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.CHARACTER, offset: emu(-mm / 2 - 1.5) },
      verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: emu(-mm / 2 + 3) },
      allowOverlap: true,
      layoutInCell: true,
      behindDocument: true,
    },
  });
}

interface FCell {
  size?: number;
  children: (TextRun | ImageRun)[];
  /** 여러 문단. 있으면 children 대신 쓴다 */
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
  const pad = mmT(padY(s.k));
  const left = c.head && c.align !== 'left' ? 60 : 120;
  const right = c.head && c.align !== 'right' ? 60 : 120;
  return new TableCell({
    children: c.paras ?? [
      new Paragraph({ keepNext: c.keep, alignment: c.align ? ALIGN[c.align] : undefined, spacing: { before: 0, after: 0, ...exact(c.size ?? s.bodyPt) }, children: c.children }),
    ],
    borders: formBorders(s, c.edge, c.closed, c.rule),
    columnSpan: c.span,
    rowSpan: c.rows,
    // rowSpan을 쓰면 라이브러리가 넣는 빈 칸에 '다음 줄과 같은 쪽' 표시가 없어 워드가 표를 아무 데서나 나눈다. 나눔을 막을 표는 직접 합친다
    verticalMerge: c.merge === 'start' ? VerticalMergeType.RESTART : c.merge ? VerticalMergeType.CONTINUE : undefined,
    verticalAlign: c.top ? VerticalAlign.TOP : VerticalAlign.CENTER,
    shading: fill ? { type: ShadingType.SOLID, color: fill, fill } : undefined,
    width: { size: twipOf(c.w), type: WidthType.DXA },
    margins: { top: c.top ? pad + mmT(0.8) : pad, bottom: pad, left, right },
  });
}

// 워드는 최소 높이에 칸 위아래 여백을 더하므로 그만큼 뺀다
const formRow = (cells: TableCell[], s: RS, mm = rowMm(s, s.k), header = false, split = false) =>
  new TableRow({ cantSplit: !split, tableHeader: header || undefined, height: { value: mmT(mm - padY(s.k) * 2), rule: HeightRule.ATLEAST }, children: cells });

const formTable = (pcts: number[], rows: TableRow[]) =>
  new Table({ width: { size: CONTENT_TWIP, type: WidthType.DXA }, columnWidths: pcts.map(twipOf), layout: TableLayoutType.FIXED, rows });

/** 번호나 줄표를 내어쓴 문단 */
const markPara = (mark: string, list: (TextRun | ImageRun)[], s: RS, spacing: { after: number; line: number; lineRule: (typeof LineRuleType)[keyof typeof LineRuleType] }, opts: { left?: number; mm?: number; keepNext?: boolean } = {}) => {
  const hang = mmT(opts.mm ?? markMm(mark));
  return new Paragraph({
    keepNext: opts.keepNext,
    widowControl: true,
    spacing: { before: 0, ...spacing },
    indent: { left: hang + mmT(opts.left ?? 0), hanging: hang },
    children: [new TextRun({ children: [mark, new Tab()], font: s.font, size: half(s.bodyPt) }), ...list],
  });
};

function valueRuns(c: FormCell, s: RS, L: LocalePack, brand?: DocBrand): (TextRun | ImageRun)[] {
  const out: (TextRun | ImageRun)[] = runs(c.value, s);
  if (c.seal) {
    out.push(...runs([{ text: ` ${L.seal ?? ''}`, placeholder: true }], s));
    const seal = c.seal === true ? imageOf(brand?.seal) : null;
    if (seal) out.push(stampRun(seal, 17));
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
        const spacing = { after: n === c.paras!.length - 1 ? 0 : mmT(CELL_GAP), ...exact(s.bodyPt) };
        return p.mark ? markPara(p.mark, runs(p.runs, s), s, spacing, { keepNext: keep }) : new Paragraph({ keepNext: keep, widowControl: true, spacing: { before: 0, ...spacing }, children: runs(p.runs, s) });
      });
      const body = { children: paras ? [] : valueRuns(c, s, L, brand), paras: paras?.length ? paras : undefined, keep, top: !!c.tall };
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

function gridCell(c: GridCell, w: number, s: RS, keep: boolean, frame?: Edge, more = false): TableCell {
  const edge = c.edge ?? (c.kind && c.kind !== 'none' ? 'trbl' : '');
  const line = { style: BorderStyle.SINGLE, size: 4, color: formOuter(s) };
  const on = (e: string) => (edge.includes(e) ? line : NONE);
  const fill = c.kind === 'head' ? (frame ? s.sk.head.fill : s.headerBgColor) : c.kind === 'bar' ? s.sk.bar : null;
  const size = c.small ? s.bodyPt - 1.5 : s.bodyPt;
  const empty = more || !c.runs?.length;
  const list = c.kind === 'head' && frame ? (c.runs ?? []).map((r) => ({ ...r, bold: s.sk.head.bold })) : (c.runs ?? []);
  return new TableCell({
    children: [new Paragraph({ keepNext: keep, alignment: c.align ? ALIGN[c.align] : undefined, spacing: { before: 0, after: 0, ...exact(empty ? 2 : size) }, children: empty ? [] : runs(list, s, { size, color: c.kind === 'head' && frame ? s.sk.head.color : undefined }) })],
    borders: frame ? formBorders(s, frame) : { top: on('t'), right: on('r'), bottom: on('b'), left: on('l') },
    columnSpan: c.span,
    verticalMerge: more ? VerticalMergeType.CONTINUE : (c.rows ?? 1) > 1 ? VerticalMergeType.RESTART : undefined,
    verticalAlign: VerticalAlign.CENTER,
    shading: fill ? { type: ShadingType.SOLID, color: fill, fill } : undefined,
    width: { size: twipOf(w), type: WidthType.DXA },
    margins: { top: empty ? 0 : mmT(0.6), bottom: empty ? 0 : mmT(0.6), left: c.small || empty ? 0 : 60, right: c.small || empty ? 0 : 60 },
  });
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

interface Near {
  prev?: Block;
  next?: Block;
}

/** 새 모양에서 따로 그리는 블록. 해당 없으면 null */
function fxBlock(b: Block, s: RS, L: LocalePack, brand: DocBrand | undefined, joined: boolean, layout: DocLayout, near: Near): (Paragraph | Table)[] | null {
  const tail = 'join' in b && b.join ? [] : [gapPara(BLOCK_GAP)];
  const bottomEdge = !('join' in b && b.join);
  const prose = proseOf(layout);
  const nt = near.next?.type;
  // 서명란만 다음 쪽에 남지 않게 앞 글을 붙여 보낸다
  const stick = nt === 'signature' || nt === 'table' || nt === 'form' || nt === 'callout' || nt === 'grid';
  switch (b.type) {
    case 'title': {
      const left = s.k.titleAlign === 'left';
      const size = titlePtOf(b, s, layout);
      const align = left ? AlignmentType.LEFT : AlignmentType.CENTER;
      const rule = b.roles || b.sub ? undefined : s.k.titleRule;
      const after = b.roles ? 0 : mmT(TITLE_GAP);
      const out = [
        new Paragraph({
          alignment: align,
          keepNext: true,
          spacing: { before: 0, after: b.sub ? 0 : after, ...exact(size) },
          border:
            rule === 'double'
              ? { bottom: { style: BorderStyle.DOUBLE, size: 6, color: '333333', space: 6 } }
              : rule === 'bar' || rule === 'line'
                ? { bottom: { style: BorderStyle.SINGLE, size: rule === 'bar' ? 18 : 4, color: formOuter(s), space: 6 } }
                : rule === 'frame'
                  ? { top: { style: BorderStyle.SINGLE, size: 18, color: formOuter(s), space: 5 }, bottom: { style: BorderStyle.SINGLE, size: 6, color: formOuter(s), space: 5 } }
                  : undefined,
          children: [new TextRun({ text: titleOf(b.text, s.k), font: s.font, size: half(size), bold: true, color: s.titleColor, characterSpacing: Math.round(size * (left ? 0 : 0.2) * 20) })],
        }),
        ...(b.sub
          ? [new Paragraph({ alignment: align, keepNext: true, spacing: { before: 0, after, ...exact(s.bodyPt + 1) }, children: [new TextRun({ text: b.sub, font: s.font, size: half(s.bodyPt + 1), color: '444444', characterSpacing: 16 })] })]
          : []),
      ];
      if (!b.roles) return out;
      const rest = PAGE_MM.w - APPROVAL.side - APPROVAL.role * b.roles.names.length;
      const [h1, h2] = approvalCells(b.roles.names, s, L);
      const box = new TableCell({ borders: NO_BORDERS, rowSpan: 2, verticalAlign: VerticalAlign.CENTER, width: { size: mmT(rest), type: WidthType.DXA }, margins: { top: 0, bottom: 0, left: 0, right: mmT(6) }, children: out });
      const table = new Table({
        width: { size: CONTENT_TWIP, type: WidthType.DXA },
        columnWidths: [mmT(rest), mmT(APPROVAL.side), ...b.roles.names.map(() => mmT(APPROVAL.role))],
        layout: TableLayoutType.FIXED,
        rows: [formRow([box, ...h1], s, APPROVAL.head), formRow(h2, s, APPROVAL.sign)],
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
          spacing: { before: apart ? 0 : gap, after: mmT(after), ...exact(size) },
          indent: mark === 'bar' ? { left: mmT(2.6) } : undefined,
          border:
            mark === 'underline'
              ? { bottom: { style: BorderStyle.SINGLE, size: 4, color: s.borderColor, space: 3 } }
              : mark === 'bar'
                ? { left: { style: BorderStyle.SINGLE, size: 18, color: s.headingColor, space: 6 } }
                : undefined,
          shading: mark === 'band' ? { type: ShadingType.SOLID, color: s.headerBgColor, fill: s.headerBgColor } : undefined,
          children: [new TextRun({ text: b.text, font: s.font, size: half(size), bold: true, color: s.headingColor, characterSpacing: lv === 1 ? Math.round(size * 3) : undefined })],
        }),
      ];
    }
    case 'paragraph': {
      const size = b.note ? s.bodyPt - 1 : s.bodyPt;
      return [
        new Paragraph({
          keepNext: !b.note && stick,
          widowControl: true,
          alignment: b.align ? ALIGN[b.align] : undefined,
          spacing: { before: b.note && near.prev?.type === 'signature' && !near.prev.issuer ? mmT(7) : 0, after: mmT(PARA_GAP), ...exact(size, prose) },
          children: runs(b.runs, s, { size, color: b.note ? '555555' : undefined }),
        }),
      ];
    }
    case 'list': {
      const start = b.start ?? 1;
      const inner = !b.circled && near.prev?.type === 'list' && near.prev.circled;
      const n = b.items.length;
      return b.items.map((it, i) =>
        markPara(b.circled ? circledNum(start + i) : b.ordered ? `${i + 1}.` : '-', runs(it, s), s, { after: mmT(i === n - 1 ? 3 : 1), ...exact(s.bodyPt, prose) }, { mm: b.circled ? 6 : undefined, left: inner ? 6 : 0, keepNext: i === n - 1 && nt === 'signature' })
      );
    }
    case 'form':
      return [groupsTable(b.groups, s, L, brand, { top: !joined, bottom: bottomEdge }, keepsWhole(b, s, s.k)), ...tail];
    case 'masthead': {
      const right = 100 - MAST_LEFT;
      const ws = MAST_COLS.map((w) => (w * right) / 100);
      const rows = groupCells(b.party, ws, s, L, brand, { top: true, bottom: true });
      const left = new TableCell({
        borders: NO_BORDERS,
        rowSpan: rows.length,
        verticalAlign: VerticalAlign.TOP,
        width: { size: twipOf(MAST_LEFT), type: WidthType.DXA },
        margins: { top: 0, bottom: 0, left: 0, right: mmT(4) },
        children: [
          new Paragraph({
            spacing: { after: mmT(2), ...exact(s.bodyPt + 4) },
            border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: formOuter(s), space: 2 } },
            children: runs(b.to, s, { bold: true, size: s.bodyPt + 4 }),
          }),
          ...b.lines.map((l) => new Paragraph({ spacing: { after: mmT(0.8), ...exact(s.bodyPt) }, children: runs(l, s) })),
        ],
      });
      return [formTable([MAST_LEFT, ...ws], rows.map((r, i) => formRow(i === 0 ? [left, ...r] : r, s))), gapPara(BLOCK_GAP + 1)];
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
            return [formCell({ children: more ? [] : runs(c, s), w: ws[i], merge: joinedCell ? (more ? 'more' : 'start') : undefined, keep, align: b.align?.[i], edge: { left: i === 0, right: i === last, bottom: bottomEdge && !foot.length && next } }, s)];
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
        ? [new Paragraph({ keepNext: true, alignment: AlignmentType.RIGHT, spacing: { before: 0, after: mmT(0.6), ...exact(s.bodyPt - 1) }, children: runs([{ text: b.cap }], s, { size: s.bodyPt - 1, color: '444444' }) })]
        : [];
      return [...cap, formTable(ws, [head, ...body, ...footRows]), ...tail];
    }
    case 'grid': {
      const total = b.cols.reduce((a, x) => a + x, 0) || 1;
      const ws = b.cols.map((w) => (w / total) * 100);
      // 위 행에서 내려온 세로 병합 칸 자리에는 이어지는 칸을 넣는다(formCell과 같은 이유로 직접 합친다)
      const held = new Map<number, { c: GridCell; left: number }>();
      const whole = keepsWhole(b, s, s.k);
      const rows = b.rows.map((r, n) => {
        const cells: TableCell[] = [];
        const queue = [...r.cells];
        const keep = whole && n < b.rows.length - 1;
        for (let at = 0; at < ws.length; ) {
          const up = held.get(at);
          const c = up?.c ?? queue.shift();
          if (!c) break;
          const span = c.span ?? 1;
          const rest = (up ? up.left : (c.rows ?? 1)) - 1;
          const w = ws.slice(at, at + span).reduce((a, x) => a + x, 0);
          const edge = b.frame ? { top: n === 0, bottom: n === b.rows.length - 1, left: at === 0, right: at + span >= ws.length } : undefined;
          cells.push(gridCell(c, w, s, keep, edge, !!up));
          if (rest > 0) held.set(at, { c, left: rest });
          else held.delete(at);
          at += span;
        }
        const texty = r.cells.some((c) => c.runs?.length);
        return new TableRow({ cantSplit: true, height: { value: mmT(r.mm ?? rowMm(s, s.k)) - (texty ? mmT(1.2) : 0), rule: texty || !r.mm ? HeightRule.ATLEAST : HeightRule.EXACT }, children: cells });
      });
      return [formTable(ws, rows), gapPara(BLOCK_GAP)];
    }
    case 'cover': {
      const m = coverMm(b, s);
      const align = s.k.titleAlign === 'left' ? AlignmentType.LEFT : AlignmentType.CENTER;
      const rule = { style: BorderStyle.SINGLE, size: 12, color: formOuter(s), space: 22 };
      const line = (runsOf: TextRun[], size: number, before = 0) => new Paragraph({ alignment: align, spacing: { before: mmT(before), after: 0, ...exact(size) }, children: runsOf });
      const low = { style: BorderStyle.SINGLE, size: 4, color: s.sk.inner.color };
      const cellOf = (kids: TextRun[], mm: number) =>
        new TableCell({ borders: { ...NO_BORDERS, bottom: low }, verticalAlign: VerticalAlign.CENTER, width: { size: mmT(mm), type: WidthType.DXA }, margins: { left: 60, right: 60 }, children: [new Paragraph({ spacing: { before: 0, after: 0, ...exact(s.bodyPt + 1) }, children: kids })] });
      const w = PAGE_MM.w * 0.62;
      return [
        gapPara(m.top),
        new Paragraph({ alignment: align, border: { top: rule, bottom: rule }, spacing: { before: 0, after: 0, ...exact(m.pt) }, children: [new TextRun({ text: b.title, font: s.font, size: half(m.pt), bold: true, color: s.titleColor, characterSpacing: Math.round(m.pt * 2) })] }),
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
        line(runs(b.org, s, { size: s.bodyPt + 8, bold: true }), s.bodyPt + 8),
      ];
    }
    case 'toc':
      return [
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: mmT(4), after: mmT(12), ...exact(s.titlePt + 2) }, children: [new TextRun({ text: '목    차', font: s.font, size: half(s.titlePt + 2), bold: true, color: s.titleColor })] }),
        ...(b.items ?? []).map(
          (it) =>
            new Paragraph({
              tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_TWIP, leader: LeaderType.DOT }],
              spacing: { before: 0, after: mmT(4.5), ...exact(s.bodyPt + 1) },
              children: [new TextRun({ text: it.text, font: s.font, size: half(s.bodyPt + 1) }), new TextRun({ children: [new Tab(), it.range ?? ''], font: s.font, size: half(s.bodyPt), color: '444444' })],
            })
        ),
      ];
    case 'signature': {
      if (b.issuer) {
        const [g1, g2, g3 = 10] = b.gaps ?? [10, 10];
        const seal = b.issuer.plain ? null : imageOf(brand?.seal);
        const line = (size: number, children: (TextRun | ImageRun)[], before = 0, last = false) =>
          new Paragraph({ alignment: AlignmentType.CENTER, keepNext: !last, keepLines: true, spacing: { before: mmT(before), after: 0, ...exact(size) }, children });
        return [
          ...(b.date ? [line(s.bodyPt + 1, runs(b.date, s, { size: s.bodyPt + 1 }), g1)] : []),
          line(s.titlePt, runs(b.issuer.name, s, { bold: true, size: s.titlePt }), g2),
          line(s.bodyPt + 4, [...runs([...b.issuer.rep, { text: ' ' }], s, { bold: true, size: s.bodyPt + 4 }), ...runs([{ text: L.seal ?? '', placeholder: true }], s), ...(seal ? [stampRun(seal, 20)] : [])], 1, !b.issuer.info && !b.to),
          ...(b.issuer.info ? [line(s.bodyPt - 1, runs(b.issuer.info, s, { size: s.bodyPt - 1, color: '555555' }), 5, !b.to)] : []),
          ...(b.to ? [line(s.bodyPt + 5, runs(b.to, s, { bold: true, size: s.bodyPt + 5 }), g3, true)] : []),
          gapPara(4),
        ];
      }
      const [g1, g2, g3 = 10] = b.gaps ?? [9, 8, 10];
      const out: (Paragraph | Table)[] = [];
      if (b.date) out.push(new Paragraph({ keepNext: true, alignment: AlignmentType.CENTER, spacing: { before: mmT(g1), after: 0, ...exact(s.bodyPt + 1) }, children: runs(b.date, s, { size: s.bodyPt + 1 }) }));
      if (b.parties.length === 1) {
        const at = (PAGE_MM.w * SIGN.left) / 100;
        const ls = signLines(b.parties[0]);
        ls.forEach((l, i) =>
          out.push(
            new Paragraph({
              keepNext: i < ls.length - 1 || !!b.to,
              keepLines: true,
              spacing: { before: i ? 0 : mmT(g2), after: mmT(1), ...exact(s.bodyPt) },
              indent: { left: mmT(at + SIGN.label + 2), hanging: mmT(SIGN.label + 2) },
              children: [...labelRuns(l.label, s, { ...s.sk.label, color: s.sk.label.fill ? '222222' : s.sk.label.color }, SIGN.label), new TextRun({ children: [new Tab()] }), ...valueRuns(l, s, L, brand)],
            })
          )
        );
      } else {
        out.push(new Paragraph({ keepNext: true, spacing: { before: 0, after: 0, line: mmT(g2), lineRule: LineRuleType.EXACT }, children: [] }));
        out.push(groupsTable(signGroups(b.parties), s, L, brand, { top: true, bottom: true }, true));
        if (!b.to) out.push(gapPara(BLOCK_GAP));
      }
      if (b.to) out.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: mmT(g3), after: 0, ...exact(s.bodyPt + 5) }, children: [...runs(b.to, s, { bold: true, size: s.bodyPt + 5 })] }));
      return out;
    }
    default:
      return null;
  }
}

function block(
  b: Block,
  s: RS,
  keepNext = false,
  L: LocalePack = localePack('ko'),
  layout: DocLayout = 'standard',
  brand?: DocBrand,
  joined = false,
  near: Near = {}
): (Paragraph | Table)[] {
  if (s.fx || b.type === 'form' || b.type === 'masthead' || b.type === 'grid' || b.type === 'cover' || b.type === 'toc') {
    const out = fxBlock(b, s, L, brand, joined, layout, near);
    if (out) return out;
  }
  switch (b.type) {
    case 'title':
      return [
        new Paragraph({
          alignment: s.k.titleAlign === 'left' ? AlignmentType.LEFT : AlignmentType.CENTER,
          spacing: { after: s.k.density === 'airy' ? 480 : 360 },
          border:
            s.k.titleRule === 'double'
              ? { bottom: { style: BorderStyle.DOUBLE, size: 6, color: '333333', space: 6 } }
              : s.k.titleRule === 'bar'
                ? { bottom: { style: BorderStyle.SINGLE, size: 18, color: dark(s.titleColor) ? '333333' : s.titleColor, space: 6 } }
                : s.k.titleRule === 'line'
                  ? { bottom: { style: BorderStyle.SINGLE, size: 4, color: s.borderColor, space: 4 } }
                  : undefined,
          children: [
            // 글자 사이를 공백 대신 자간으로 벌린다(이미 띄어 쓴 제목도 그대로 둔다)
            new TextRun({ text: b.text, font: s.font, size: half(s.titlePt + (s.k.titleAlign === 'left' ? 4 : 2)), bold: true, color: s.titleColor, characterSpacing: s.k.titleAlign === 'left' ? 10 : 60 }),
          ],
        }),
      ];
    case 'heading': {
      const lv = b.level ?? 2;
      if (lv === 1) {
        return [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            keepNext: true,
            spacing: { before: 480, after: 200 },
            border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: s.borderColor, space: 4 } },
            children: [new TextRun({ text: b.text, font: s.font, size: half(s.headingPt + 1), bold: true, color: s.headingColor, characterSpacing: 20 })],
          }),
        ];
      }
      return [
        new Paragraph({
          keepNext: true,
          spacing: lv === 3 ? { before: 200, after: 60 } : { before: 320, after: 120 },
          border:
            lv !== 2 || s.k.headingMark === 'none'
              ? undefined
              : s.k.headingMark === 'underline'
                ? { bottom: { style: BorderStyle.SINGLE, size: 4, color: s.borderColor, space: 3 } }
                : { left: { style: BorderStyle.SINGLE, size: 18, color: s.headingColor, space: 6 } },
          shading: lv === 2 && s.k.headingMark === 'band' ? { type: ShadingType.SOLID, color: s.headerBgColor, fill: s.headerBgColor } : undefined,
          children: [
            new TextRun({ text: b.text, font: s.font, size: half(lv === 3 ? s.bodyPt + 0.5 : s.headingPt), bold: true, color: s.headingColor }),
          ],
        }),
      ];
    }
    case 'paragraph':
      if (b.note) return [para(b.runs, s, { align: b.align, after: 160, size: s.bodyPt - 1, color: '555555' })];
      return [para(b.runs, s, { align: b.align, after: 100, keepNext })];
    case 'list':
      if (b.circled) {
        const start = b.start ?? 1;
        return b.items.map(
          (it, i) =>
            new Paragraph({
              spacing: { after: 60, line: 300 },
              indent: { left: 340, hanging: 340 },
              children: [new TextRun({ text: `${circledNum(start + i)} `, font: s.font, size: half(s.bodyPt) }), ...runs(it, s)],
            })
        );
      }
      return b.items.map(
        (it, i) =>
          new Paragraph({
            spacing: { after: 60, line: 300 },
            indent: { left: 360, hanging: 240 },
            children: [new TextRun({ text: b.ordered ? `${i + 1}. ` : '- ', font: s.font, size: half(s.bodyPt) }), ...runs(it, s)],
          })
      );
    case 'kv':
      return [kvTable(b.rows, b.cols, s), spacer()];
    case 'callout':
      return [
        new Table({
          width: { size: CONTENT_TWIP, type: WidthType.DXA },
          columnWidths: gridOf([24, 76]),
          layout: TableLayoutType.FIXED,
          rows: [
            new TableRow({
              children: [
                layout === 'trade' && !dark(s.titleColor)
                  ? new TableCell({
                      children: [para([{ text: b.label }], s, { align: 'center', bold: true, color: 'FFFFFF' })],
                      borders: borders(s),
                      verticalAlign: VerticalAlign.CENTER,
                      shading: { type: ShadingType.SOLID, color: s.titleColor, fill: s.titleColor },
                      width: { size: twipOf(24), type: WidthType.DXA },
                      margins: { top: 120, bottom: 120, left: 120, right: 120 },
                    })
                  : cell([para([{ text: b.label }], s, { align: 'center', bold: true })], s, { header: true, widthPct: 24 }),
                cell([para(b.value, s, { bold: true, size: s.bodyPt + (layout === 'trade' ? 3 : 1) })], s, { widthPct: 76 }),
              ],
            }),
          ],
        }),
        spacer(),
      ];
    case 'table': {
      const ws = b.widths ?? b.head.map(() => 1);
      const total = ws.reduce((a, x) => a + x, 0);
      const pct = ws.map((w) => Math.round((w / total) * 100));
      const head = new TableRow({
        tableHeader: true,
        children: b.head.map((h, i) => cell([para([{ text: h }], s, { align: 'center', bold: true, color: headText(s) })], s, { header: true, widthPct: pct[i] })),
      });
      const rows = b.rows.map(
        (r) =>
          new TableRow({
            cantSplit: true,
            children: r.map((c, i) => cell([para(c, s, { align: b.align?.[i] })], s, { widthPct: pct[i] })),
          })
      );
      const foot = (b.foot ?? []).map(
        (f) =>
          new TableRow({
            children: [
              cell([para([{ text: f.label }], s, { align: 'right', bold: true })], s, { header: true, span: Math.max(1, b.head.length - 1) }),
              cell([para(f.value, s, { align: 'right', bold: true })], s),
            ],
          })
      );
      return [
        new Table({ width: { size: CONTENT_TWIP, type: WidthType.DXA }, columnWidths: gridOf(ws), layout: TableLayoutType.FIXED, rows: [head, ...rows, ...foot] }),
        spacer(),
      ];
    }
    case 'summary': {
      const fill = 'F4F5F6';
      return [
        new Table({
          width: { size: CONTENT_TWIP, type: WidthType.DXA },
          columnWidths: [CONTENT_TWIP],
          layout: TableLayoutType.FIXED,
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  borders: { ...NO_BORDERS, left: { style: BorderStyle.SINGLE, size: 18, color: s.headingColor } },
                  shading: { type: ShadingType.SOLID, color: fill, fill },
                  margins: { top: 140, bottom: 140, left: 220, right: 220 },
                  children: [
                    para([{ text: b.label }], s, { bold: true, color: s.headingColor, after: 60 }),
                    ...b.items.map((it) => new Paragraph({ spacing: { after: 40, line: 300 }, indent: { left: 300, hanging: 200 }, children: [new TextRun({ text: '- ', font: s.font, size: half(s.bodyPt) }), ...runs(it, s)] })),
                  ],
                }),
              ],
            }),
          ],
        }),
        spacer(240),
      ];
    }
    case 'stats': {
      const n = b.items.length || 1;
      return [
        new Table({
          width: { size: CONTENT_TWIP, type: WidthType.DXA },
          columnWidths: gridOf(b.items.map(() => 1)),
          layout: TableLayoutType.FIXED,
          rows: [
            new TableRow({
              children: b.items.map(
                (it) =>
                  new TableCell({
                    borders: borders(s),
                    width: { size: twipOf(100 / n), type: WidthType.DXA },
                    margins: { top: 100, bottom: 100, left: 160, right: 160 },
                    children: [
                      para([{ text: it.label }], s, { size: s.bodyPt - 1.5, color: '666666' }),
                      para(it.value, s, { size: s.bodyPt + 6, bold: true, color: it.accent ? (dark(s.titleColor) ? 'C45500' : s.titleColor) : undefined }),
                      ...(it.sub ? [para([{ text: it.sub }], s, { size: s.bodyPt - 2, color: '888888' })] : []),
                    ],
                  })
              ),
            }),
          ],
        }),
        spacer(240),
      ];
    }
    case 'approval': {
      const head = new TableRow({
        children: [
          new TableCell({
            children: [para([{ text: L.approvalSide }], s, { align: 'center', bold: true })],
            rowSpan: 2,
            borders: borders(s, true),
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.SOLID, color: s.headerBgColor, fill: s.headerBgColor },
            margins: { top: 40, bottom: 40, left: 40, right: 40 },
          }),
          ...b.roles.map((r) => cell([para([{ text: r }], s, { align: 'center', bold: true })], s, { header: true, plainHeader: true, full: true })),
        ],
      });
      const sign = new TableRow({
        height: { value: convertMillimetersToTwip(16), rule: 'atLeast' as const },
        children: b.roles.map(() => cell([para([{ text: '' }], s)], s, { full: true })),
      });
      return [
        new Table({
          // 왼쪽 '결재' 칸 8mm, 결재자 칸 22mm씩
          width: { size: convertMillimetersToTwip(8 + 22 * b.roles.length), type: WidthType.DXA },
          columnWidths: [convertMillimetersToTwip(8), ...b.roles.map(() => convertMillimetersToTwip(22))],
          alignment: AlignmentType.RIGHT,
          layout: TableLayoutType.FIXED,
          rows: [head, sign],
        }),
        spacer(240),
      ];
    }
    case 'signature': {
      // 날짜와 서명란은 한 쪽에 같이 둔다
      const out: (Paragraph | Table)[] = [new Paragraph({ spacing: { after: 120 }, keepNext: true, children: [] })];
      if (b.date) out.push(para(b.date, s, { align: 'center', after: 240, keepNext: true }));
      const none = NONE;
      const noBorders = NO_BORDERS;
      const selfIdx = b.parties.findIndex((p) => p.self);
      const stampAt = selfIdx >= 0 ? selfIdx : b.parties.length === 1 ? 0 : -1;
      const seal = imageOf(brand?.seal);
      const box = layout === 'contract' ? borders(s, true) : noBorders;
      const partyCells = b.parties.map((p, i) => {
        const signRuns: (TextRun | ImageRun)[] = [
          ...runs([{ text: `${L.signLabel}  ` }, ...(L.seal ? [{ text: L.seal, placeholder: true }] : [{ text: '______________________' }])], s),
        ];
        if (seal && i === stampAt) signRuns.push(imageRun(seal, 18, 18));
        return new TableCell({
          borders: box,
          margins: layout === 'contract' ? { top: 160, bottom: 160, left: 200, right: 200 } : undefined,
          children: [
            para([{ text: p.title }], s, { bold: true, after: 80 }),
            ...p.lines.map((l) => para([{ text: `${l.label}  ` }, ...l.value], s, { after: 40 })),
            new Paragraph({ spacing: { line: 300 }, children: signRuns }),
          ],
        });
      });
      out.push(
        new Table({
          width: { size: CONTENT_TWIP, type: WidthType.DXA },
          columnWidths: gridOf(b.parties.map(() => 1)),
          layout: TableLayoutType.FIXED,
          borders: { ...noBorders, insideHorizontal: none, insideVertical: none },
          rows: [new TableRow({ cantSplit: true, children: partyCells })],
        })
      );
      return out;
    }
    default:
      return [];
  }
}

export function renderDocx(src: DocModel, opts: DocxOptions = {}): Document {
  const L = localePack(src.locale);
  const base = fxStyle(resolveStyle(opts.style), refined(src));
  const s: RS = { sk: skinOf(base), ...base, font: fontFor(base.font, L), k: lookOf(base, src.layout ?? 'standard'), fx: refined(src) };
  const fit = fitDoc(src, s);
  const doc = fit.doc;
  s.k = fit.look;
  // 표 바로 앞 문단(조항 머리말 등)은 표와 같은 쪽에 붙인다
  const draw = (b: Block, i: number) => {
    const near = { prev: doc.blocks[i - 1], next: doc.blocks[i + 1] };
    const next = near.next?.type;
    return block(b, s, next === 'table' || next === 'kv' || next === 'callout', L, doc.layout ?? 'standard', doc.brand, !!near.prev && 'join' in near.prev && !!near.prev.join, near);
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
    size: { width: convertMillimetersToTwip(210), height: convertMillimetersToTwip(297) },
    margin: {
      top: convertMillimetersToTwip(25.4),
      bottom: convertMillimetersToTwip(25.4),
      left: convertMillimetersToTwip(22),
      right: convertMillimetersToTwip(22),
    },
  };
  const pn = { font: s.font, size: 16, color: '808080' };
  const total = fronts.length ? PageNumber.TOTAL_PAGES_IN_SECTION : PageNumber.TOTAL_PAGES;
  const footer = new Footer({
    children: [new Paragraph({ alignment: AlignmentType.CENTER, children: fit.single ? [] : [new TextRun({ ...pn, children: [PageNumber.CURRENT, ' / ', total] })] })],
  });
  const blank = new Footer({ children: [new Paragraph({ children: [] })] });
  return new Document({
    creator: 'SuperWord',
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
