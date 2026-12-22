import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import type { Align, Block, DocModel, Inline, KvRow } from './types';
import { resolveStyle, type DocStyle, type StyleArg } from './style';
import { fontFor, localePack, type LocalePack } from './locale';
import { circledNum } from './render-html';

/** 문서 모델 → DOCX. 미리보기(render-html)와 같은 모델에서 나오므로 내용이 일치한다. */

export interface DocxOptions {
  style?: StyleArg;
}

const half = (pt: number) => Math.round(pt * 2);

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

function runs(list: Inline[], s: DocStyle, extra: { bold?: boolean; size?: number; color?: string } = {}): TextRun[] {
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

function para(list: Inline[], s: DocStyle, opts: { align?: Align; bold?: boolean; size?: number; after?: number; color?: string; keepNext?: boolean } = {}) {
  return new Paragraph({
    keepNext: opts.keepNext,
    alignment: opts.align ? ALIGN[opts.align] : undefined,
    spacing: { after: opts.after ?? 0, line: 300 },
    children: runs(list, s, { bold: opts.bold, size: opts.size, color: opts.color }),
  });
}

function borders(s: DocStyle) {
  const b = { style: BorderStyle.SINGLE, size: 4, color: s.borderColor };
  return { top: b, bottom: b, left: b, right: b };
}

function cell(children: Paragraph[], s: DocStyle, opts: { header?: boolean; widthPct?: number; span?: number } = {}) {
  return new TableCell({
    children,
    borders: borders(s),
    columnSpan: opts.span,
    verticalAlign: VerticalAlign.CENTER,
    shading: opts.header ? { type: ShadingType.SOLID, color: s.headerBgColor, fill: s.headerBgColor } : undefined,
    width: opts.widthPct ? { size: twipOf(opts.widthPct), type: WidthType.DXA } : undefined,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
  });
}

const spacer = (after = 160) => new Paragraph({ spacing: { after }, children: [] });

function kvTable(rows: KvRow[], cols: 1 | 2, s: DocStyle): Table {
  const per = cols === 2 ? 2 : 1;
  const widths = per === 2 ? [16, 34, 16, 34] : [24, 76];
  const trs: TableRow[] = [];
  for (let i = 0; i < rows.length; i += per) {
    const chunk = rows.slice(i, i + per);
    const cells: TableCell[] = [];
    chunk.forEach((r, j) => {
      cells.push(cell([para([{ text: r.label }], s, { align: 'center', bold: true })], s, { header: true, widthPct: widths[j * 2] }));
      cells.push(cell([para(r.value, s)], s, { widthPct: widths[j * 2 + 1] }));
    });
    while (cells.length < per * 2) {
      cells.push(cell([para([{ text: '' }], s)], s, { header: cells.length % 2 === 0 }));
    }
    trs.push(new TableRow({ children: cells }));
  }
  return new Table({ width: { size: CONTENT_TWIP, type: WidthType.DXA }, columnWidths: gridOf(widths), layout: TableLayoutType.FIXED, rows: trs });
}

function block(b: Block, s: DocStyle, keepNext = false, L: LocalePack = localePack('ko')): (Paragraph | Table)[] {
  switch (b.type) {
    case 'title':
      return [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 400 },
          children: [
            // 글자 사이를 공백 대신 자간으로 벌린다(이미 띄어 쓴 제목도 그대로 둔다)
            new TextRun({ text: b.text, font: s.font, size: half(s.titlePt), bold: true, color: s.titleColor, characterSpacing: 60 }),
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
                cell([para([{ text: b.label }], s, { align: 'center', bold: true })], s, { header: true, widthPct: 24 }),
                cell([para(b.value, s, { bold: true, size: s.bodyPt + 1 })], s, { widthPct: 76 }),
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
        children: b.head.map((h, i) => cell([para([{ text: h }], s, { align: 'center', bold: true })], s, { header: true, widthPct: pct[i] })),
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
    case 'approval': {
      const head = new TableRow({
        children: [
          new TableCell({
            children: [para([{ text: L.approvalSide }], s, { align: 'center', bold: true })],
            rowSpan: 2,
            borders: borders(s),
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.SOLID, color: s.headerBgColor, fill: s.headerBgColor },
            margins: { top: 40, bottom: 40, left: 40, right: 40 },
          }),
          ...b.roles.map((r) => cell([para([{ text: r }], s, { align: 'center', bold: true })], s, { header: true })),
        ],
      });
      const sign = new TableRow({
        height: { value: convertMillimetersToTwip(16), rule: 'atLeast' as const },
        children: b.roles.map(() => cell([para([{ text: '' }], s)], s)),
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
      const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
      const noBorders = { top: none, bottom: none, left: none, right: none };
      const partyCells = b.parties.map(
        (p) =>
          new TableCell({
            borders: noBorders,
            children: [
              para([{ text: p.title }], s, { bold: true, after: 80 }),
              ...p.lines.map((l) => para([{ text: `${l.label}  ` }, ...l.value], s, { after: 40 })),
              para([{ text: `${L.signLabel}  ` }, ...(L.seal ? [{ text: L.seal, placeholder: true }] : [{ text: '______________________' }])], s),
            ],
          })
      );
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
  }
}

export function renderDocx(doc: DocModel, opts: DocxOptions = {}): Document {
  const L = localePack(doc.locale);
  const base = resolveStyle(opts.style);
  const s = { ...base, font: fontFor(base.font, L) };
  // 표 바로 앞 문단(조항 머리말 등)은 표와 같은 쪽에 붙인다
  const children = doc.blocks.flatMap((b, i) => {
    const next = doc.blocks[i + 1]?.type;
    return block(b, s, next === 'table' || next === 'kv' || next === 'callout', L);
  });
  return new Document({
    creator: 'SuperWord',
    title: doc.title,
    sections: [
      {
        properties: {
          page: {
            size: { width: convertMillimetersToTwip(210), height: convertMillimetersToTwip(297) },
            margin: {
              top: convertMillimetersToTwip(25.4),
              bottom: convertMillimetersToTwip(25.4),
              left: convertMillimetersToTwip(22),
              right: convertMillimetersToTwip(22),
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ children: ['- ', PageNumber.CURRENT, ' -'], font: s.font, size: 16, color: '808080' }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
}

export async function renderDocxBuffer(doc: DocModel, opts: DocxOptions = {}): Promise<Buffer> {
  return Packer.toBuffer(renderDocx(doc, opts));
}
