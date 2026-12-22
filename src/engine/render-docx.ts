import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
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
import type { Align, Block, DocBrand, DocLayout, DocModel, Inline, KvRow } from './types';
import { lookOf, resolveStyle, type DocStyle, type Look, type StyleArg } from './style';
import { fontFor, localePack, type LocalePack } from './locale';
import { circledNum, dark } from './render-html';

/** 문서 모델 → DOCX. 미리보기(render-html)와 같은 모델에서 나오므로 내용이 일치한다. */

export interface DocxOptions {
  style?: StyleArg;
}

const half = (pt: number) => Math.round(pt * 2);

/** 렌더 중 스타일: 색, 크기에 배치 변주(look)까지 */
type RS = DocStyle & { k: Look };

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

const spacer = (after = 160) => new Paragraph({ spacing: { after }, children: [] });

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

function block(
  b: Block,
  s: RS,
  keepNext = false,
  L: LocalePack = localePack('ko'),
  layout: DocLayout = 'standard',
  brand?: DocBrand
): (Paragraph | Table)[] {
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
  }
}

export function renderDocx(doc: DocModel, opts: DocxOptions = {}): Document {
  const L = localePack(doc.locale);
  const base = resolveStyle(opts.style);
  const s: RS = { ...base, font: fontFor(base.font, L), k: lookOf(base, doc.layout ?? 'standard') };
  // 표 바로 앞 문단(조항 머리말 등)은 표와 같은 쪽에 붙인다
  const children = doc.blocks.flatMap((b, i) => {
    const next = doc.blocks[i + 1]?.type;
    return block(b, s, next === 'table' || next === 'kv' || next === 'callout', L, doc.layout ?? 'standard', doc.brand);
  });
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
        headers: header ? { default: header } : undefined,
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
