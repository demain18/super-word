import type { Align, Block, DocBrand, DocLayout, DocModel, FormCell, FormGroup, GridCell, GridRow, Inline } from './types';
import { rowSpans } from './compose';
import { docStyle, lookOf, skinOf, type DocStyle, type Look, type StyleArg, type Tone } from './style';
import { localePack, type LocalePack } from './locale';
import {
  APPROVAL, BLOCK_GAP, BOX_GAP, BOX_PAD, CALLOUT_W, itemGap, listEnd, CELL_GAP, MAST_COLS, MAST_LEFT, MAST_TEXT, PAGE_MM, PARA_GAP, SIGN, TITLE_GAP,
  coverMm, fitDoc, formWidths, lineOf, markMm, padY, proseOf, rowMm, keepsWhole, headRoom, smallPt, spreadOf, titleOf, titlePtOf,
} from './fit';

/**
 * 문서 모델 → A4 미리보기 HTML(완결된 문서 문자열). 브라우저에서 바로 돌린다.
 * 블록마다 data-block 속성을 달아 편집기와 AI 부분 수정이 위치를 찾을 수 있게 한다.
 */

export interface HtmlOptions {
  style?: StyleArg;
  /** 결제 전 표시. 값이 있으면 대각선 반복 문구를 깐다 */
  watermark?: string;
  /** 화면 미리보기용: 용지 높이마다 쪽 경계선을 그린다 */
  pageGuides?: boolean;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const pt = (n: number) => `${n}pt`;

function inlines(runs: Inline[]): string {
  const out = inlinesRaw(runs);
  // 빈 칸도 한 줄 높이를 유지해 양식 모양이 무너지지 않게 한다
  return out === '' ? '&nbsp;' : out;
}

function inlinesRaw(runs: Inline[]): string {
  return runs
    .map((r) => {
      let html = esc(r.text).replace(/\n/g, '<br>');
      if (r.bold) html = `<strong>${html}</strong>`;
      if (r.pt) html = `<span style="font-size:${pt(r.pt)}">${html}</span>`;
      if (r.placeholder) return `<span class="ph" data-field="${esc(r.field ?? '')}" style="--blank:${r.blank === 'date' ? 9 : (r.blank ?? 6)}em">${html}</span>`;
      if (r.field) return `<span class="fv" data-field="${esc(r.field)}">${html}</span>`;
      return html;
    })
    .join('');
}

/** 1 → ①, 21 이상은 (21) */
export function circledNum(n: number): string {
  if (n >= 1 && n <= 20) return String.fromCodePoint(0x2460 + n - 1);
  return `(${n})`;
}

function alignAttr(a?: Align) {
  return a && a !== 'left' ? ` style="text-align:${a}"` : '';
}

/** 서식의 칸 이름. 줄바꿈을 살리고 짧은 이름은 벌려 쓴다. room은 칸 폭(mm) */
const labelHtml = (label: string, s: DocStyle, room = 0, fit = skinOf(s).fit) => {
  const gap = spreadOf(label, s, fit, room);
  return gap ? `<span style="letter-spacing:${gap.toFixed(2)}em">${esc(label.slice(0, -1))}</span>${esc(label.slice(-1))}` : esc(label).replace(/\n/g, '<br>');
};

const sealHtml = (L: LocalePack, brand?: DocBrand, stamp = true) =>
  `<span class="seal">${L.seal ? esc(L.seal) : ''}${stamp && brand?.seal ? `<img class="stamp" src="${brand.seal}" alt="">` : ''}</span>`;

const colgroup = (ws: number[]) => `<colgroup>${ws.map((w) => `<col style="width:${w.toFixed(2)}%">`).join('')}</colgroup>`;

const mm = (n: number) => `${n.toFixed(1)}mm`;
/** 번호는 글자가 아니라 표시로만 넣어, 고른 글에 섞이지 않게 한다 */
const markAttr = (mark?: string) => (mark ? ` data-m="${esc(mark)}" style="padding-left:${mm(markMm(mark))}"` : '');

const cellHtml = (c: FormCell, L: LocalePack, brand?: DocBrand) =>
  c.paras
    ? c.paras.map((p) => `<div class="cp"${markAttr(p.mark)}>${inlines(p.runs)}</div>`).join('')
    : `${inlines(c.value)}${c.seal ? ` ${sealHtml(L, brand, c.seal === true)}` : ''}`;

/** 묶음 표의 행들. 다른 묶음에만 이름이 있으면 그 폭까지 칸 이름이 차지한다 */
/** ws는 [묶음, 이름, 값, 이름, 값] 폭(mm) */
function groupRows(g: FormGroup, s: DocStyle, ws: number[], L: LocalePack, brand?: DocBrand, sided = true): string {
  const room = (j: number) => (j ? ws[3] : g.label ? ws[1] : ws[0] + ws[1]);
  const all = sided ? 5 : 4;
  return g.rows
    .map((r, i) => {
      const side = g.label && i === 0 ? `<th class="grp" rowspan="${g.rows.length}">${labelHtml(g.label, s)}</th>` : '';
      const span = g.label || !sided ? '' : ' colspan="2"';
      const td = (c: FormCell, attr = '') => {
        const st = c.tall ? ` class="tall" style="height:${mm(c.tall)}"` : '';
        return `<td${attr}${st}>${cellHtml(c, L, brand)}</td>`;
      };
      const wide = g.label ? 4 : all;
      const cells =
        r.length === 1
          ? r[0].bar
            ? `<th class="bar" colspan="${wide}">${inlines(r[0].value)}</th>`
            : r[0].label
              ? `<th${span}>${labelHtml(r[0].label, s, room(0))}</th>${td(r[0], ' colspan="3"')}`
              : td(r[0], ` colspan="${wide}"`)
          : r.map((c, j) => `<th${j ? '' : span}>${labelHtml(c.label, s, room(j))}</th>${td(c)}`).join('');
      return `<tr>${side}${cells}</tr>`;
    })
    .join('');
}

function formHtml(groups: FormGroup[], s: DocStyle, L: LocalePack, brand: DocBrand | undefined, attrs: string): string {
  const ws = formWidths(groups, s);
  const sided = ws[0] > 0;
  return `<table ${attrs}>${colgroup(sided ? ws : ws.slice(1))}${groups.map((g) => groupRows(g, s, ws.map((w) => (w * PAGE_MM.w) / 100), L, brand, sided)).join('')}</table>`;
}

function approvalHtml(id: string, roles: string[], L: LocalePack): string {
  const head = `<tr><th rowspan="2" class="ap-side">${esc(L.approvalSide).replace(/\n/g, '<br>')}</th>${roles.map((r) => `<th>${esc(r)}</th>`).join('')}</tr>`;
  const sign = `<tr>${roles.map(() => '<td class="ap-sign"></td>').join('')}</tr>`;
  return `<table class="approval" data-block="${esc(id)}">${head}${sign}</table>`;
}

function gridCellHtml(c: GridCell, brand?: DocBrand): string {
  const edge = c.edge ?? (c.kind && c.kind !== 'none' ? 'trbl' : '');
  const cls = ['g', c.kind ?? 'none', ...(c.small ? ['sm'] : []), ...[...edge].map((e) => `e-${e}`)].join(' ');
  const attr = `${c.span && c.span > 1 ? ` colspan="${c.span}"` : ''}${c.rows && c.rows > 1 ? ` rowspan="${c.rows}"` : ''}`;
  const runs = c.runs ?? [];
  return `<td class="${cls}"${attr}${alignAttr(c.align)}>${runs.length ? inlines(runs) : ''}${c.seal && brand?.seal ? `<span class="seal"><img class="stamp" src="${brand.seal}" alt=""></span>` : ''}</td>`;
}

const gridHtml = (cols: number[], rows: GridRow[], attrs: string, brand?: DocBrand) =>
  `<table ${attrs}>${colgroup(cols)}${rows.map((r) => `<tr${r.mm ? ` style="height:${mm(r.mm)}"` : ''} class="${r.mm ? 'fixed' : ''}">${r.cells.map((c) => gridCellHtml(c, brand)).join('')}</tr>`).join('')}</table>`;

/** 선 없는 서명란(한국 계약서) */
function plainHtml(d: { cols: number[]; rows: GridRow[] }, s: DocStyle, L: LocalePack, brand?: DocBrand): string {
  const fit = skinOf(s).fit === 'none' ? 'none' : 'spread';
  const rows = d.rows.map((r) => {
    let at = 0;
    const cells = r.cells.map((c) => {
      const w = d.cols.slice(at, (at += c.span ?? 1)).reduce((a, x) => a + x, 0);
      const cls = [c.name ? 'nm' : '', c.edge ? 'e-b' : ''].filter(Boolean).join(' ');
      const name = c.name ? labelHtml(c.name, s, (PAGE_MM.w * w) / 100, fit) : '';
      const body = c.runs?.length ? inlines(c.runs) : '';
      return `<td${cls ? ` class="${cls}"` : ''}${c.span ? ` colspan="${c.span}"` : ''}${alignAttr(c.align)}>${name}${body}${c.mark ? sealHtml({ ...L, seal: c.mark }, brand, !!c.seal) : ''}</td>`;
    });
    return `<tr style="height:${mm(r.mm ?? 7)}">${cells.join('')}</tr>`;
  });
  return `<table class="sign-plain">${colgroup(d.cols)}${rows.join('')}</table>`;
}

/** 서명란. 모양은 compose.ts가 언어에 맞춰 짠다 */
function signHtml(b: Extract<Block, { type: 'signature' }>, s: DocStyle, L: LocalePack, brand?: DocBrand): string {
  const d = b.drawn;
  if (!d) return '';
  if ('cols' in d && d.plain) return plainHtml(d, s, L, brand);
  if ('cols' in d) return gridHtml(d.cols, d.rows, 'class="plan rules"', brand);
  if ('groups' in d) return formHtml(d.groups, s, L, brand, 'class="form"');
  return d.lines.map((l) => `<div class="party-line"><span class="pl">${labelHtml(l.label, s, SIGN.label)}</span><span class="pv">${cellHtml(l, L, brand)}</span></div>`).join('');
}

function block(b: Block, s: DocStyle, L: LocalePack, brand?: DocBrand, layout: DocLayout = 'standard', joined = false): string {
  const id = ` data-block="${esc(b.id)}"`;
  const jc = `${joined ? ' j-top' : ''}${'join' in b && b.join ? ' j-bot' : ''}`;
  switch (b.type) {
    case 'title': {
      const size = titlePtOf(b, s, layout);
      const box = lookOf(s).titleRule === 'box' && !b.sub;
      const h = `<h1 class="title${box ? ' boxed' : ''}"${id} style="font-size:${pt(size)}">${esc(titleOf(b.text, lookOf(s)))}${b.sub ? `<span class="sub">${esc(b.sub)}</span>` : ''}</h1>`;
      return b.roles ? `<div class="headline">${h}${approvalHtml(b.roles.id, b.roles.names, L)}</div>` : h;
    }
    case 'heading': {
      const lv = b.level ?? 2;
      return `<h${lv + 1} class="heading h${lv}"${id}>${esc(b.text)}</h${lv + 1}>`;
    }
    case 'paragraph':
      return `<p class="para${b.note ? ' note' : ''}"${id}${alignAttr(b.align)}>${inlines(b.runs)}</p>`;
    case 'list':
      if (b.circled)
        return `<ol class="list circ"${id}>${b.items.map((it, i) => `<li><span class="mk">${circledNum((b.start ?? 1) + i)}</span>${inlines(it)}</li>`).join('')}</ol>`;
      return `<ul class="list mk"${id}>${b.items.map((it, i) => `<li${markAttr(b.ordered ? `${i + 1}.` : L.bullet)}>${inlines(it)}</li>`).join('')}</ul>`;
    case 'form':
      return formHtml(b.groups, s, L, brand, `class="form${keepsWhole(b, s, lookOf(s)) ? ' whole' : ''}"${id}`);
    case 'signature': {
      if (b.issuer) {
        const [g1, g2] = b.gaps ?? [10, 10];
        return `<div class="signature issuer"${id}>${b.date ? `<p class="sig-date" style="margin-top:${g1.toFixed(1)}mm">${inlines(b.date)}</p>` : ''}<div class="iss-name" style="margin-top:${g2.toFixed(1)}mm">${inlines(b.issuer.name)}</div><div class="iss-rep">${inlines(b.issuer.rep)} ${sealHtml(L, brand, !b.issuer.plain)}</div>${b.issuer.info ? `<div class="iss-info">${inlines(b.issuer.info)}</div>` : ''}${b.to ? `<div class="sig-to" style="margin-top:${mm(b.gaps?.[2] ?? 10)}">${inlines(b.to)}</div>` : ''}</div>`;
      }
      const [g1, g2, g3 = 10] = b.gaps ?? [9, 8, 10];
      const date = b.date ? `<p class="sig-date" style="margin-top:${mm(g1)}">${inlines(b.date)}</p>` : '';
      const to = b.to ? `<div class="sig-to" style="margin-top:${mm(g3)}">${inlines(b.to)}</div>` : '';
      return `<div class="signature fx-sign"${id}>${date}<div${b.drawn && 'lines' in b.drawn ? ' class="sig-one"' : ''} style="margin-top:${mm(g2)}">${signHtml(b, s, L, brand)}</div>${to}</div>`;
    }
    case 'break':
      return `<div class="pb"${id}></div>`;
    case 'cover': {
      const m = coverMm(b, s, L.id);
      return `<div class="cover"${id}><div class="cv-t" style="margin-top:${mm(m.top)};font-size:${pt(m.pt)}">${esc(b.title)}</div>${b.sub ? `<div class="cv-s">${inlines(b.sub)}</div>` : ''}<table class="cv-m" style="margin-top:${mm(m.gap1 + (b.sub ? 0 : 10))}">${b.lines
        .map((l) => `<tr><th>${labelHtml(l.label, s)}</th><td>${inlines(l.value)}</td></tr>`)
        .join('')}</table><div class="cv-o" style="margin-top:${mm(m.gap2)}">${inlines(b.org)}</div></div>`;
    }
    case 'toc':
      return `<div class="toc"${id}><div class="tc-h">${esc(L.toc).replace(/ /g, '&nbsp;')}</div>${(b.items ?? [])
        .map((it) => `<div class="tc-l"><span>${esc(it.text)}</span><i></i>${it.range ? `<span class="tc-r">${esc(it.range)}</span>` : ''}</div>`)
        .join('')}</div>`;
    case 'grid':
      return gridHtml(b.cols, b.rows, `class="plan${b.frame ? ' frame' : ''}${b.dense ? ' dense' : ''}"${id}`);
    case 'callout':
      return `<table class="callout${jc}"${id}><tr><th>${esc(b.label)}</th><td>${inlines(b.value)}</td></tr></table>`;
    case 'table': {
      const total = (b.widths ?? b.head.map(() => 1)).reduce((a, x) => a + x, 0);
      const cols = (b.widths ?? b.head.map(() => 1))
        .map((w) => `<col style="width:${((w / total) * 100).toFixed(1)}%">`)
        .join('');
      const head = `<tr>${b.head.map((h, i) => `<th${skinOf(s).headAlign === 'col' ? ` style="text-align:${b.align?.[i] ?? 'left'}"` : ''}>${labelHtml(h, s, headRoom((100 * (b.widths?.[i] ?? 1)) / total, s))}</th>`).join('')}</tr>`;
      const spans = rowSpans(b.rows, b.merge);
      const rows = b.rows
        .map(
          (r, n) =>
            `<tr>${r
              .map((c, i) => (spans[n][i] ? `<td${spans[n][i] > 1 ? ` rowspan="${spans[n][i]}"` : ''}${b.top ? ' class="top"' : ''}${alignAttr(b.align?.[i])}>${inlines(c)}</td>` : ''))
              .join('')}</tr>`
        )
        .join('');
      const foot = (b.foot ?? [])
        .map(
          (f) => {
            const last = b.head.length - 1;
            const at = Math.min(last, Math.max(1, f.at ?? last));
            return `<tr class="foot"><th colspan="${at}">${esc(f.label)}</th><td style="text-align:${b.align?.[at] === 'center' && f.at ? 'center' : 'right'}">${inlines(f.value)}</td>${at < last ? `<td colspan="${last - at}"></td>` : ''}</tr>`;
          }
        )
        .join('');
      return `<table class="grid${jc}${keepsWhole(b, s, lookOf(s)) ? ' whole' : ''}"${id}>${b.cap ? `<caption>${esc(b.cap)}</caption>` : ''}<colgroup>${cols}</colgroup><thead>${head}</thead><tbody>${rows}${foot}</tbody></table>`;
    }
    case 'masthead':
      return `<div class="mast"${id}><div class="mh-l"><div class="mh-to">${inlines(b.to)}</div>${b.lines
        .map((l) => `<div class="mh-line">${inlines(l)}</div>`)
        .join('')}</div>${b.from ? `<div class="mh-r">${b.from.map((l, i) => `<div class="mh-line">${inlines(l)}${i === b.from!.findIndex((x) => x[0]?.bold) && brand?.seal ? `<span class="seal"><img class="stamp" src="${brand.seal}" alt=""></span>` : ''}</div>`).join('')}</div></div>` : `<table class="form">${colgroup(MAST_COLS)}${groupRows(b.party, s, MAST_COLS.map((w) => (w * (100 - MAST_LEFT) * PAGE_MM.w) / 10000), L, brand)}</table></div>`}`;
    case 'approval':
      return approvalHtml(b.id, b.roles, L);
    default:
      return '';
  }
}

/** 워터마크 한 장: 대문자로 자간을 넓힌 작은 글자를 엇갈려 두 번 찍어, 바둑판처럼 반복되지 않게 */
function wmSvg(text: string): string {
  const t = text.replace(/[<>&'"]/g, '').toUpperCase();
  const font = `font-family='Segoe UI,Helvetica Neue,Arial,sans-serif' font-size='13' font-weight='600' letter-spacing='4' fill='rgba(15,17,17,0.075)'`;
  return `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='260'><g transform='rotate(-24 180 130)' text-anchor='middle' ${font}><text x='90' y='70'>${t}</text><text x='270' y='200'>${t}</text></g></svg>`;
}

function css(s: DocStyle, watermark: string | undefined, root: string, guides: boolean, L: LocalePack, layout: DocLayout, k: Look): string {
  const sk = skinOf(s);
  const outer = sk.outer.color;
  const rule =
    k.titleRule === 'double' ? 'border-bottom:3px double #333;padding-bottom:3mm'
    : k.titleRule === 'frame' ? `border-top:3px solid #${s.titleColor};border-bottom:1px solid #${s.titleColor};padding:2mm 0`
    : '';
  const inner = sk.inner.color;
  const side = k.grid === 'open' ? 'border-left:none;border-right:none' : k.grid === 'sides' ? 'border-left-style:hidden;border-right-style:hidden' : '';
  // 1px보다 굵은 테두리는 double로 준다(아래 설명)
  const box = `border:${sk.outer.sz > 6 ? '2px double' : '1px solid'} #${outer}`;
  const tone = (t: Tone) => `background:${t.fill ? `#${t.fill}` : 'none'};color:#${t.color};font-weight:${t.bold ? 700 : 400}`;
  const prose = proseOf(s, layout);
  const korean = L.id !== 'ko' ? '' : `
${s.justify ? '.page.fx .para:not(.note),.page.fx .list li{text-align:justify}.page.fx .para:has(.ph),.page.fx .list li:has(.ph){text-align:left}' : ''}
${s.tableGap ? `.page.fx .para:not(.note):has(+table),.page.fx .para:not(.note):has(+.callout){margin-bottom:${s.tableGap}mm}` : ''}
${s.headFont ? `.page.fx .title,.page.fx .heading,.page.fx .cv-t,.page.fx .cv-o,.page.fx .tc-h{font-family:'${s.headFont}',${L.fontFallback}}` : ''}
${s.ink ? '.page.fx .seal,.page.fx .para.note,.page.fx .iss-info{color:#000}' : ''}
.page.fx .title.boxed{border:1.5px solid #000;padding:${BOX_PAD}mm 0}
.page.fx .sign-plain{border:none;margin-bottom:0;table-layout:fixed}
.page.fx .sign-plain td{border:none;height:auto;padding:.6mm 0;vertical-align:top}
.page.fx .sign-plain strong{color:#${s.titleColor}}
.page.fx .sign-plain .nm{color:#${sk.label.color}}
.page.fx .sign-plain .e-b{border-bottom:1px solid #${outer}}`;
  const banded = k.titleRule === 'box' ? `\n.page.fx .cv-t{border:1.5px solid #000}` : '';
  // 새 표 모양: 바깥 테두리는 진하게, 안쪽 선은 옅게. 행 높이는 fit.ts의 어림과 같은 값을 쓴다.
  // 화면을 줄이면 두 선이 모두 1px이 되는데, 그때도 표 테두리가 칸 선을 이기도록 double로 준다(3px 아래에서는 한 줄로 그려진다)
  const form = `
.page.fx,.page.fx *{line-height:${lineOf(s)}}
.page.fx .para,.page.fx .para *,.page.fx .list li,.page.fx .list li *{line-height:${prose}}
.page.fx .para{margin:0 0 ${PARA_GAP}mm}
.page.fx .para.note{margin:0 0 ${PARA_GAP}mm}
.page.fx .title{margin-bottom:${TITLE_GAP}mm;text-align:${k.titleAlign};letter-spacing:${k.titleAlign === 'left' ? 0 : (s.titleGap ?? 0.2)}em;${rule}}
${k.headingMark === 'bar' ? `.page .heading.h2{padding-left:3mm;border-left:3px solid #${s.headingColor};line-height:1.35}` : ''}
${k.grid === 'open' ? '.page th,.page td{border-left:none;border-right:none}' : ''}
.headline{display:flex;align-items:center;gap:6mm;margin-bottom:6mm}
.page.fx .headline .title{flex:1;min-width:0;margin:0;border:none;padding:0;white-space:nowrap}
.page.fx .headline .title.boxed{align-self:stretch;display:flex;align-items:center;justify-content:center;margin-right:-${6 - BOX_GAP}mm;border:1.5px solid #000}
.page.fx .headline .title .sub{white-space:normal}
.page.fx .approval{width:auto;flex:none;margin:0 0 0 auto}
.page.fx>.approval{margin-bottom:6mm}
.page.fx .approval th{width:${APPROVAL.role}mm;height:${APPROVAL.head}mm;padding:0 .5mm;text-align:center}
.page.fx .approval .ap-side{width:${APPROVAL.side}mm}
.page.fx .approval .ap-sign{height:${APPROVAL.sign}mm;padding:0}
.page.fx .heading{margin:6mm 0 2.4mm}
.page.fx .heading.h1{margin:11mm 0 4mm;padding:0;border:none;font-size:${pt(s.headingPt + 2)};letter-spacing:.15em}
.page.fx .heading.h3{margin:4.2mm 0 1mm}
.page.fx .title+.heading,.page.fx .headline+.heading{margin-top:0}
.page.fx .list{margin:0 0 ${listEnd(s)}mm;list-style:none}
.page.fx .list:has(+.list){margin-bottom:${listEnd(s, true)}mm}
.page.fx .list li{margin:0 0 ${itemGap(s)}mm;position:relative}
.page.fx .list li:last-child{margin-bottom:0}
${korean}
.page.fx .list.circ li{padding-left:6mm}
.page.fx .list.circ+.list.mk{margin-left:6mm}
[data-m]{position:relative}
[data-m]::before{content:attr(data-m);position:absolute;left:0;top:0}
.cp+.cp{margin-top:${CELL_GAP}mm}
.page.fx table{margin-bottom:${BLOCK_GAP}mm;${box};${side}}
.page.fx .approval{${box}}
.page.fx .approval th,.page.fx .approval td{border:1px solid #${inner}}
.page.fx th,.page.fx td{height:${rowMm(s, k)}mm;padding:${padY(k)}mm 2.2mm;border-color:#${inner}}
.page.fx th{${tone(sk.label)};text-align:${k.labelAlign};padding-left:${k.labelAlign === 'left' ? 2.2 : 1.2}mm;padding-right:1.2mm}
.page.fx .grid thead th,.page.fx th.bar{${tone(sk.head)}${sk.headRule ? `;border-top:none;border-bottom:${Math.max(1, Math.round(sk.headRule.sz / 6))}px solid #${sk.headRule.color}` : ''}}
.page.fx .form .grp{${tone(sk.group)}}
.page.fx .callout th{${tone(sk.total)}}
.page.fx .grid thead th[style]{padding-left:2.2mm;padding-right:2.2mm}
.page.fx td.tall{vertical-align:top;padding-top:${padY(k) + 0.8}mm}
.page.fx td.top{vertical-align:top}
.page.fx th.bar{text-align:center}
.page.fx .grid th{text-align:center}
.page.fx .grid caption{caption-side:top;text-align:right;font-size:${pt(s.bodyPt - 1)};color:#444;padding-bottom:.6mm}
.page.fx .grid .foot th{text-align:right;padding-right:2.2mm}
.page.fx .grid .foot:last-child th{font-weight:700${sk.label.fill ? '' : ';color:#222'}}
.page.fx .grid .foot td{font-weight:400}
.page.fx .grid .foot:last-child td{font-size:${pt(s.bodyPt + 1)};font-weight:700}
.page.fx .form .grp{text-align:center}
.page.fx .callout th{width:${CALLOUT_W}%}
.page.fx .callout td{height:${(rowMm(s, k) + 3).toFixed(1)}mm;font-size:${pt(s.bodyPt + 2)}}
.page.fx .j-bot{margin-bottom:0;border-bottom:none}
.page.fx .j-top{border-top:none}
.page.fx .j-bot tr:last-child>*{border-bottom:none}
.title .sub{display:block;font-size:${pt(s.bodyPt + 1)};font-weight:400;letter-spacing:.08em;color:#444}
.mast{display:flex;gap:4mm;align-items:flex-start;margin-bottom:${BLOCK_GAP + 1}mm}
.mh-l{flex:1;min-width:0}
.page.fx .mast .form{width:${100 - MAST_LEFT}%;flex:none;margin:0}
.page.fx .mast .form th,.page.fx .grid .foot td{white-space:nowrap}
.mh-to{font-size:${pt(s.bodyPt + 4)};font-weight:700;border-bottom:1px solid #${outer};padding-bottom:1mm;margin-bottom:2mm}
.mh-line{margin-bottom:.8mm;position:relative}
.mh-r{width:${100 - MAST_TEXT}%;flex:none;margin-left:-4mm}
.page.fx .mh-r .stamp{left:1mm;margin-left:0}
.page.fx .signature{margin-top:0}
.signature.issuer{text-align:center}
.page.fx .sig-date{margin-bottom:0;font-size:${pt(s.bodyPt + 1)}}
.sig-one{margin-left:${SIGN.left}%}
.page.fx .sig-one .pl{width:${SIGN.label}mm;color:#${sk.label.fill ? '222' : sk.label.color};font-weight:${sk.label.bold ? 700 : 400}}
.page.fx .party-line{margin-bottom:1mm;gap:2mm}
.sig-to{text-align:center;font-size:${pt(s.bodyPt + 5)};font-weight:700;letter-spacing:.06em}
.iss-name{font-size:${pt(s.titlePt)};font-weight:700;letter-spacing:.08em}
.iss-rep{font-size:${pt(s.bodyPt + 4)};font-weight:700;margin-top:1mm}
.iss-info{font-size:${pt(s.bodyPt - 1)};color:#555;margin-top:5mm}
.page.fx .seal .stamp{left:50%;margin-left:-9mm;width:18mm;height:18mm;margin-top:-9mm;max-width:none}
.page.fx .issuer .seal .stamp{width:20mm;height:20mm;margin:-10mm 0 0 -8mm}
.page.fx .issuer+.note{margin-top:4mm;text-align:center}
.page.fx .plan{border:none}
.page.fx .plan td{border:none;padding:.6mm 1mm;height:auto}
.page.fx .plan tr:not(.fixed) td{height:${rowMm(s, k)}mm}
.page.fx .plan .head{background:#${s.headerBgColor}}
.page.fx .plan .bar{background:#${sk.bar}}
.page.fx .plan .sm{font-size:${pt(s.bodyPt - 1.5)};padding:0}
.page.fx .plan.dense .sm{font-size:${pt(smallPt(s, true))}}
.page.fx .plan.dense td{padding-top:.15mm;padding-bottom:.15mm}
.pb{height:0;break-after:page}
.page.fx .plan .e-t{border-top:1px solid #${outer}}
.page.fx .plan .e-r{border-right:1px solid #${outer}}
.page.fx .plan .e-b{border-bottom:1px solid #${outer}}
.page.fx .plan .e-l{border-left:1px solid #${outer}}
.page.fx .plan.rules{table-layout:fixed;margin:0}
.page.fx .plan.rules td{vertical-align:bottom;padding:.4mm 0}
.page.fx .plan.rules .stamp{left:2mm;bottom:0;top:auto;margin:0;width:auto;height:11mm;max-width:40mm}
.page.fx .plan.rules td{position:relative}
.page.fx .plan.rules .seal{position:static}
.page.fx .plan.rules .sm{font-size:${pt(s.bodyPt - 1)};color:#555}
.page.fx .plan.frame{${box};${side}}
.page.fx .plan.frame .head{background:${sk.head.fill ? `#${sk.head.fill}` : 'none'};color:#${sk.head.color}}
.page.fx .plan.frame .head strong{font-weight:${sk.head.bold ? 700 : 400}}
.page.fx .plan.frame td{border-color:#${inner}}
.page.fx .signature:not(.issuer)+.note{margin-top:7mm}
.page.fx .cover,.page.fx .cover *{line-height:${lineOf(s)}}
.cv-t{font-weight:700;color:#${s.titleColor};text-align:${k.titleAlign};letter-spacing:.1em;padding:8mm 0;border-top:2px solid #${outer};border-bottom:2px solid #${outer};word-break:keep-all}
.cv-s{font-size:${pt(s.bodyPt + 4)};text-align:${k.titleAlign};margin-top:3mm;height:7mm;color:#333}${banded}
.page.fx .cv-m{width:62%;margin-left:${k.titleAlign === 'left' ? '0' : 'auto'};margin-right:auto;margin-bottom:0;border:none}
.page.fx .cv-m th,.page.fx .cv-m td{height:9mm;border:none;border-bottom:1px solid #${inner};background:none;font-size:${pt(s.bodyPt + 1)}}
.page.fx .cv-m th{width:34%;text-align:left}
.cv-o{text-align:${k.titleAlign};font-size:${pt(s.bodyPt + 8)};font-weight:700;letter-spacing:.12em}
.tc-h{text-align:center;font-size:${pt(s.titlePt + 2)};font-weight:700;color:#${s.titleColor};margin:4mm 0 12mm}
.tc-l{display:flex;align-items:baseline;gap:2mm;font-size:${pt(s.bodyPt + 1)};margin-bottom:4.5mm}
.tc-l i{flex:1;border-bottom:1px dotted #888}
.tc-r{color:#444;font-size:${pt(s.bodyPt)}}`;
  const wm = watermark
    ? `.page::after{content:"";position:absolute;inset:0;pointer-events:none;background-image:url("data:image/svg+xml;utf8,${encodeURIComponent(
        wmSvg(watermark)
      )}");background-repeat:repeat;}`
    : '';
  return `
:where(${root} *){margin:0;padding:0;box-sizing:border-box}
${root}{-webkit-text-size-adjust:100%;text-size-adjust:100%;background:#e9ebee;display:flex;justify-content:center;padding:16px}
.page{position:relative;flex:none;width:${L.paper.w}mm;min-height:${L.paper.h}mm;background:#fff;padding:${L.paper.my}mm ${L.paper.mx}mm;box-shadow:0 1px 10px rgba(0,0,0,.14);font-family:'${s.font}',${s.font === L.fonts.serif ? L.serifFallback : L.fontFallback};font-size:${pt(s.bodyPt)};line-height:1.6;color:#111;text-align:left;word-break:${L.wordBreak};overflow-wrap:anywhere}
.title{text-align:center;font-size:${pt(s.titlePt)};color:#${s.titleColor};font-weight:700;letter-spacing:.2em;margin:0 0 8mm}
.heading{font-size:${pt(s.headingPt)};color:#${s.headingColor};font-weight:700;margin:7mm 0 3mm;break-after:avoid}
.heading.h1{text-align:center;font-size:${pt(s.headingPt + 1)};letter-spacing:.08em;margin:10mm 0 4mm;padding-bottom:2mm;border-bottom:1px solid #${s.borderColor}}
.heading.h3{font-size:${pt(s.bodyPt + 0.5)};color:#${s.headingColor};margin:4.5mm 0 1.5mm}
.h1+.h3{margin-top:2mm}
.title+.heading,.title+.para{margin-top:0}
.para{margin:0 0 2.5mm;white-space:pre-wrap}
.para.note{font-size:${pt(s.bodyPt - 1)};color:#555;margin:-1mm 0 4mm}
.list{margin:0 0 3mm 6mm}
.list li{margin:0 0 1.2mm;padding-left:.5mm}
.list.circ{list-style:none;margin-left:0}
.list.circ li{position:relative;padding-left:6mm}
.list.circ .mk{position:absolute;left:0;top:0}
.list.circ+.list:not(.circ){margin-left:12mm}
table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0 0 4mm}
th,td{border:1px solid #${s.borderColor};padding:1.6mm 2.4mm;vertical-align:middle;text-align:left}
th{background:#${s.headerBgColor};font-weight:700;text-align:center}
.grid thead th{white-space:${L.id === 'en' ? 'normal' : 'nowrap'}}
.grid .foot th{text-align:right}
.signature{margin-top:10mm}
.sig-date{text-align:center;margin-bottom:8mm}
.party-line{display:flex;gap:3mm;margin-bottom:1.2mm}
.pl{width:22mm;color:#444;flex:none}
.seal{color:#888;position:relative}
.seal .stamp{position:absolute;left:-3mm;top:50%;width:20mm;height:20mm;margin-top:-10mm;object-fit:contain;mix-blend-mode:multiply;opacity:.92;pointer-events:none}
.brandbar{display:flex;align-items:center;justify-content:space-between;gap:6mm;margin:-12mm 0 8mm;padding-bottom:3mm;border-bottom:1px solid #e2e4e6;font-size:${pt(s.bodyPt - 1)};color:#555}
.brandbar img{max-height:12mm;max-width:60mm;object-fit:contain}
.brandbar .co{font-weight:700;color:#333}
.ph{color:#8a8f94}
/* 워드 파일에 그을 밑줄보다 안내가 짧으면 그 길이만큼 벌려 줄 바꿈을 맞춘다 */
.page.fx .para .ph,.page.fx .list .ph{display:inline-block;min-width:var(--blank);max-width:100%;text-indent:0;line-height:1.2;border-bottom:1px solid #111}
${guides ? `.page{background-image:repeating-linear-gradient(to bottom,transparent 0,transparent calc(${L.paper.h}mm - 1px),#c9cdcd calc(${L.paper.h}mm - 1px),#c9cdcd ${L.paper.h}mm)}` : ''}
${form}
${wm}`;
}

/** 로고가 있으면 맨 위 머리말(로고와 회사 이름) */
function brandBar(brand: DocBrand | undefined): string {
  if (!brand?.logo) return '';
  return `<div class="brandbar" data-block="brand"><img src="${brand.logo}" alt="">${brand.company ? `<span class="co">${esc(brand.company)}</span>` : ''}</div>`;
}

function pageHtml(doc: DocModel, s: DocStyle, L: LocalePack): string {
  const body = doc.blocks
    .map((b, i) => {
      const prev = doc.blocks[i - 1];
      return block(b, s, L, doc.brand, doc.layout, !!prev && 'join' in prev && !!prev.join);
    })
    .join('\n');
  return `<div class="page l-${doc.layout ?? 'standard'} fx" lang="${L.lang}" data-webfont="${s.font === L.fonts.serif ? L.webFonts.serif : L.webFonts.sans}" data-pn="${L.pageNo.join('|')}" data-template="${esc(doc.templateId)}" data-paper="${L.paper.w}x${L.paper.h}x${L.paper.my}">\n${brandBar(doc.brand)}${body}\n</div>`;
}

/** 화면에 바로 꽂는 조각(그림자 DOM용). root 선택자 아래에 .page 하나가 들어간다 */
export function renderHtmlParts(doc: DocModel, opts: HtmlOptions & { root?: string } = {}): { css: string; html: string } {
  const L = localePack(doc.locale);
  const s = docStyle(opts.style, L, doc.layout);
  const fit = fitDoc(doc, s);
  return { css: css(s, opts.watermark, opts.root ?? '.sw-root', !!opts.pageGuides, L, doc.layout ?? 'standard', fit.look), html: pageHtml(fit.doc, s, L) };
}

export function renderHtml(doc: DocModel, opts: HtmlOptions = {}): string {
  const { css: styles, html } = renderHtmlParts(doc, { ...opts, root: 'body' });
  return `<!DOCTYPE html>
<html lang="${localePack(doc.locale).lang}">
<head>
<meta charset="utf-8">
<title>${esc(doc.title)}</title>
<style>${styles}</style>
</head>
<body>
${html}
</body>
</html>`;
}
