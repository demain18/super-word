import type { Align, Block, DocBrand, DocLayout, DocModel, FormCell, FormGroup, GridCell, Inline, KvRow } from './types';
import { refined, rowSpans, signGroups, signLines } from './compose';
import { fxStyle, isDark, lookOf, resolveStyle, skinOf, type DocStyle, type Look, type StyleArg, type Tone } from './style';
import { fontFor, localePack, type LocalePack } from './locale';
import {
  APPROVAL, BLOCK_GAP, CALLOUT_W, CELL_GAP, LINE, MAST_COLS, MAST_LEFT, PAGE_MM, PARA_GAP, SIGN, TITLE_GAP,
  coverMm, fitDoc, formWidths, markMm, padY, proseOf, rowMm, keepsWhole, headRoom, spreadOf, titleOf, titlePtOf,
} from './fit';

/**
 * 문서 모델 → A4 미리보기 HTML(완결된 문서 문자열). 브라우저에서 바로 돌린다.
 * 블록마다 data-block 속성을 달아 편집기와 AI 부분 수정이 위치를 찾을 수 있게 한다.
 */

export interface HtmlOptions {
  style?: StyleArg;
  /** 결제 전 표시. 값이 있으면 대각선 반복 문구를 깐다 */
  watermark?: string;
  /** 화면 미리보기용: A4 297mm마다 쪽 경계선을 그린다 */
  pageGuides?: boolean;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const pt = (n: number) => `${n}pt`;

/** 거의 검정인 색인지(그러면 강조 바탕으로 쓰지 않는다) */
export const dark = isDark;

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
      if (r.placeholder) return `<span class="ph" data-field="${esc(r.field ?? '')}">${html}</span>`;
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

function kvTable(rows: KvRow[], cols: 1 | 2, cls = 'kv'): string {
  const per = cols === 2 ? 2 : 1;
  const trs: string[] = [];
  for (let i = 0; i < rows.length; i += per) {
    const chunk = rows.slice(i, i + per);
    const tds = chunk
      .map((r) => `<th>${esc(r.label)}</th><td>${inlines(r.value)}</td>`)
      .join('');
    const pad = per - chunk.length > 0 ? '<th></th><td></td>' : '';
    trs.push(`<tr>${tds}${pad}</tr>`);
  }
  const colgroup =
    per === 2
      ? '<colgroup><col style="width:16%"><col style="width:34%"><col style="width:16%"><col style="width:34%"></colgroup>'
      : '<colgroup><col style="width:24%"><col></colgroup>';
  return `<table class="${cls}">${colgroup}${trs.join('')}</table>`;
}

/** 서식의 칸 이름. 줄바꿈을 살리고 짧은 이름은 벌려 쓴다. room은 칸 폭(mm) */
const labelHtml = (label: string, s: DocStyle, room = 0) => {
  const gap = spreadOf(label, s, skinOf(s).fit, room);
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

function gridCellHtml(c: GridCell): string {
  const edge = c.edge ?? (c.kind && c.kind !== 'none' ? 'trbl' : '');
  const cls = ['g', c.kind ?? 'none', ...(c.small ? ['sm'] : []), ...[...edge].map((e) => `e-${e}`)].join(' ');
  const attr = `${c.span && c.span > 1 ? ` colspan="${c.span}"` : ''}${c.rows && c.rows > 1 ? ` rowspan="${c.rows}"` : ''}`;
  const runs = c.runs ?? [];
  return `<td class="${cls}"${attr}${alignAttr(c.align)}>${runs.length ? inlines(runs) : ''}</td>`;
}

/** 새 모양에서만 다르게 그리는 블록. 해당 없으면 null */
function fxBlock(b: Block, s: DocStyle, L: LocalePack, brand: DocBrand | undefined, layout: DocLayout): string | null {
  const id = ` data-block="${esc(b.id)}"`;
  switch (b.type) {
    case 'title': {
      const h = `<h1 class="title"${id} style="font-size:${pt(titlePtOf(b, s, layout))}">${esc(titleOf(b.text, lookOf(s, 'form')))}${b.sub ? `<span class="sub">${esc(b.sub)}</span>` : ''}</h1>`;
      return b.roles ? `<div class="headline">${h}${approvalHtml(b.roles.id, b.roles.names, L)}</div>` : h;
    }
    case 'list':
      if (b.circled) return null;
      return `<ul class="list mk"${id}>${b.items.map((it, i) => `<li${markAttr(b.ordered ? `${i + 1}.` : '-')}>${inlines(it)}</li>`).join('')}</ul>`;
    case 'form':
      return formHtml(b.groups, s, L, brand, `class="form${keepsWhole(b, s, lookOf(s, 'form')) ? ' whole' : ''}"${id}`);
    case 'signature': {
      if (b.issuer) return null;
      const [g1, g2, g3 = 10] = b.gaps ?? [9, 8, 10];
      const date = b.date ? `<p class="sig-date" style="margin-top:${mm(g1)}">${inlines(b.date)}</p>` : '';
      const to = b.to ? `<div class="sig-to" style="margin-top:${mm(g3)}">${inlines(b.to)}</div>` : '';
      const body =
        b.parties.length === 1
          ? `<div class="sig-one" style="margin-top:${mm(g2)}">${signLines(b.parties[0])
              .map((l) => `<div class="party-line"><span class="pl">${labelHtml(l.label, s, SIGN.label)}</span><span class="pv">${cellHtml(l, L, brand)}</span></div>`)
              .join('')}</div>`
          : `<div style="margin-top:${mm(g2)}">${formHtml(signGroups(b.parties), s, L, brand, 'class="form"')}</div>`;
      return `<div class="signature fx-sign"${id}>${date}${body}${to}</div>`;
    }
    case 'cover': {
      const m = coverMm(b, s);
      return `<div class="cover"${id}><div class="cv-t" style="margin-top:${mm(m.top)};font-size:${pt(m.pt)}">${esc(b.title)}</div>${b.sub ? `<div class="cv-s">${inlines(b.sub)}</div>` : ''}<table class="cv-m" style="margin-top:${mm(m.gap1 + (b.sub ? 0 : 10))}">${b.lines
        .map((l) => `<tr><th>${labelHtml(l.label, s)}</th><td>${inlines(l.value)}</td></tr>`)
        .join('')}</table><div class="cv-o" style="margin-top:${mm(m.gap2)}">${inlines(b.org)}</div></div>`;
    }
    case 'toc':
      return `<div class="toc"${id}><div class="tc-h">목&nbsp;&nbsp;&nbsp;&nbsp;차</div>${(b.items ?? [])
        .map((it) => `<div class="tc-l"><span>${esc(it.text)}</span><i></i>${it.range ? `<span class="tc-r">${esc(it.range)}</span>` : ''}</div>`)
        .join('')}</div>`;
    case 'grid':
      return `<table class="plan${b.frame ? ' frame' : ''}"${id}>${colgroup(b.cols)}${b.rows.map((r) => `<tr${r.mm ? ` style="height:${mm(r.mm)}"` : ''} class="${r.mm ? 'fixed' : ''}">${r.cells.map(gridCellHtml).join('')}</tr>`).join('')}</table>`;
    default:
      return null;
  }
}

function block(b: Block, s: DocStyle, L: LocalePack, brand?: DocBrand, layout: DocLayout = 'standard', joined = false, fx = false): string {
  const own = fx || b.type === 'form' || b.type === 'grid' || b.type === 'cover' || b.type === 'toc' ? fxBlock(b, s, L, brand, layout) : null;
  if (own !== null) return own;
  const id = ` data-block="${esc(b.id)}"`;
  const jc = `${joined ? ' j-top' : ''}${'join' in b && b.join ? ' j-bot' : ''}`;
  switch (b.type) {
    case 'title':
      return `<h1 class="title"${id}>${esc(b.text)}${b.sub ? `<span class="sub">${esc(b.sub)}</span>` : ''}</h1>`;
    case 'heading': {
      const lv = b.level ?? 2;
      return `<h${lv + 1} class="heading h${lv}"${id}>${esc(b.text)}</h${lv + 1}>`;
    }
    case 'paragraph':
      return `<p class="para${b.note ? ' note' : ''}"${id}${alignAttr(b.align)}>${inlines(b.runs)}</p>`;
    case 'list': {
      if (b.circled) {
        const start = b.start ?? 1;
        return `<ol class="list circ"${id}>${b.items
          .map((it, i) => `<li><span class="mk">${circledNum(start + i)}</span>${inlines(it)}</li>`)
          .join('')}</ol>`;
      }
      const tag = b.ordered ? 'ol' : 'ul';
      return `<${tag} class="list"${id}>${b.items.map((it) => `<li>${inlines(it)}</li>`).join('')}</${tag}>`;
    }
    case 'kv':
      return `<div class="blk"${id}>${kvTable(b.rows, b.cols)}</div>`;
    case 'callout':
      return `<table class="callout${jc}"${id}><tr><th>${esc(b.label)}</th><td>${inlines(b.value)}</td></tr></table>`;
    case 'table': {
      const total = (b.widths ?? b.head.map(() => 1)).reduce((a, x) => a + x, 0);
      const cols = (b.widths ?? b.head.map(() => 1))
        .map((w) => `<col style="width:${((w / total) * 100).toFixed(1)}%">`)
        .join('');
      const head = `<tr>${b.head.map((h, i) => `<th${fx && skinOf(s).headAlign === 'col' ? ` style="text-align:${b.align?.[i] ?? 'left'}"` : ''}>${fx ? labelHtml(h, s, headRoom((100 * (b.widths?.[i] ?? 1)) / total, s)) : esc(h)}</th>`).join('')}</tr>`;
      const spans = rowSpans(b.rows, b.merge);
      const rows = b.rows
        .map(
          (r, n) =>
            `<tr>${r
              .map((c, i) => (spans[n][i] ? `<td${spans[n][i] > 1 ? ` rowspan="${spans[n][i]}"` : ''}${alignAttr(b.align?.[i])}>${inlines(c)}</td>` : ''))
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
      return `<table class="grid${jc}${fx && keepsWhole(b, s, lookOf(s, 'form')) ? ' whole' : ''}"${id}>${b.cap ? `<caption>${esc(b.cap)}</caption>` : ''}<colgroup>${cols}</colgroup><thead>${head}</thead><tbody>${rows}${foot}</tbody></table>`;
    }
    case 'masthead':
      return `<div class="mast"${id}><div class="mh-l"><div class="mh-to">${inlines(b.to)}</div>${b.lines
        .map((l) => `<div class="mh-line">${inlines(l)}</div>`)
        .join('')}</div><table class="form">${colgroup(MAST_COLS)}${groupRows(b.party, s, MAST_COLS.map((w) => (w * (100 - MAST_LEFT) * PAGE_MM.w) / 10000), L, brand)}</table></div>`;
    case 'summary':
      return `<div class="summary"${id}><div class="sm-label">${esc(b.label)}</div><ul>${b.items.map((it) => `<li>${inlines(it)}</li>`).join('')}</ul></div>`;
    case 'stats':
      return `<div class="stats"${id}>${b.items
        .map(
          (it) =>
            `<div class="st${it.accent ? ' accent' : ''}"><div class="st-l">${esc(it.label)}</div><div class="st-v">${inlines(it.value)}</div>${it.sub ? `<div class="st-s">${esc(it.sub)}</div>` : ''}</div>`
        )
        .join('')}</div>`;
    case 'approval':
      return approvalHtml(b.id, b.roles, L);
    case 'signature': {
      if (b.issuer) {
        const [g1, g2] = b.gaps ?? [10, 10];
        return `<div class="signature issuer"${id}>${b.date ? `<p class="sig-date" style="margin-top:${g1.toFixed(1)}mm">${inlines(b.date)}</p>` : ''}<div class="iss-name" style="margin-top:${g2.toFixed(1)}mm">${inlines(b.issuer.name)}</div><div class="iss-rep">${inlines(b.issuer.rep)} ${sealHtml(L, brand, !b.issuer.plain)}</div>${b.issuer.info ? `<div class="iss-info">${inlines(b.issuer.info)}</div>` : ''}${b.to ? `<div class="sig-to" style="margin-top:${mm(b.gaps?.[2] ?? 10)}">${inlines(b.to)}</div>` : ''}</div>`;
      }
      const date = b.date ? `<p class="sig-date">${inlines(b.date)}</p>` : '';
      // 우리 회사 쪽(self)이 따로 없으면 당사자가 하나일 때 그쪽에 직인을 찍는다
      const selfIdx = b.parties.findIndex((p) => p.self);
      const stampAt = selfIdx >= 0 ? selfIdx : b.parties.length === 1 ? 0 : -1;
      const parties = b.parties
        .map((p, i) => {
          const stamp = brand?.seal && i === stampAt ? `<img class="stamp" src="${brand.seal}" alt="">` : '';
          return `<div class="party"><div class="party-title">${esc(p.title)}</div>${p.lines
            .map((l) => `<div class="party-line"><span class="pl">${esc(l.label)}</span><span class="pv">${inlines(l.value)}</span></div>`)
            .join('')}<div class="party-line"><span class="pl">${esc(L.signLabel)}</span><span class="pv seal">${L.seal ? esc(L.seal) : ''}${stamp}</span></div></div>`;
        })
        .join('');
      return `<div class="signature"${id}>${date}<div class="parties">${parties}</div></div>`;
    }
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

function css(s: DocStyle, watermark: string | undefined, root: string, guides: boolean, L: LocalePack = localePack('ko'), layout: DocLayout = 'standard', k: Look = lookOf(s, layout), fx = layout === 'form'): string {
  const accent = dark(s.titleColor) ? '333333' : s.titleColor;
  const titleSize = s.titlePt + (k.titleAlign === 'left' ? 4 : 2);
  const rule =
    k.titleRule === 'double' ? 'border-bottom:3px double #333;padding-bottom:3mm'
    : k.titleRule === 'bar' ? `border-bottom:3px solid #${accent};padding-bottom:3mm`
    : k.titleRule === 'frame' ? `border-top:3px solid #${accent};border-bottom:1px solid #${accent};padding:2mm 0`
    : k.titleRule === 'line' ? `border-bottom:1px solid #${s.borderColor};padding-bottom:2.5mm`
    : '';
  const hMark =
    k.headingMark === 'bar' ? `padding-left:3mm;border-left:3px solid #${s.headingColor};line-height:1.35`
    : k.headingMark === 'band' ? `padding:1.2mm 3mm;background:#${s.headerBgColor};border-left:3px solid #${s.headingColor}`
    : k.headingMark === 'underline' ? `padding-bottom:1.5mm;border-bottom:1px solid #${s.borderColor}`
    : '';
  const pad = k.density === 'compact' ? '1.1mm 2mm' : k.density === 'airy' ? '2.4mm 3mm' : '1.6mm 2.4mm';
  const lh = k.density === 'airy' ? 1.75 : k.density === 'compact' ? 1.5 : 1.6;
  const look = `
.page .title{text-align:${k.titleAlign};font-size:${pt(titleSize)};letter-spacing:${k.titleAlign === 'left' ? '.06em' : '.3em'};${rule};margin-bottom:${k.density === 'airy' ? '10mm' : '7mm'}}
.page .heading.h2{${hMark}}
.page{line-height:${lh}}
.page .grid th,.page .grid td,.page .kv th,.page .kv td{padding:${pad}}
.page .kv th{text-align:${k.labelAlign}}
${k.tableHead === 'dark' ? `.page .grid thead th{background:#${dark(s.headingColor) ? '333333' : s.headingColor};color:#fff;border-color:#${dark(s.headingColor) ? '333333' : s.headingColor}}` : ''}
${k.tableHead === 'line' ? `.page .grid thead th{background:transparent;border-top:1.5px solid #555;border-bottom:1px solid #999;color:#333;font-weight:700}.page .kv th,.page .callout th{background:transparent;color:#555;font-weight:400}` : ''}
${k.grid === 'open' ? `.page th,.page td{border-left:none;border-right:none}.page .callout{border-left:none!important;border-right:none!important}.page .approval th,.page .approval td{border-left:1px solid #${s.borderColor};border-right:1px solid #${s.borderColor}}` : ''}
${layout === 'trade' && k.tableHead !== 'line' ? `.page .kv th{background:transparent;color:#555;font-weight:400}` : ''}`;
  const sk = skinOf(s);
  const outer = sk.outer.color;
  const inner = sk.inner.color;
  const side = k.grid === 'open' ? 'border-left:none;border-right:none' : k.grid === 'sides' ? 'border-left-style:hidden;border-right-style:hidden' : '';
  // 1px보다 굵은 테두리는 double로 준다(아래 설명)
  const box = `border:${sk.outer.sz > 6 ? '2px double' : '1px solid'} #${outer}`;
  const tone = (t: Tone) => `background:${t.fill ? `#${t.fill}` : 'none'};color:#${t.color};font-weight:${t.bold ? 700 : 400}`;
  const prose = proseOf(layout);
  // 새 표 모양: 바깥 테두리는 진하게, 안쪽 선은 옅게. 행 높이는 fit.ts의 어림과 같은 값을 쓴다.
  // 화면을 줄이면 두 선이 모두 1px이 되는데, 그때도 표 테두리가 칸 선을 이기도록 double로 준다(3px 아래에서는 한 줄로 그려진다)
  const form = !fx
    ? ''
    : `
.page.fx,.page.fx *{line-height:${LINE}}
.page.fx .para,.page.fx .para *,.page.fx .list li,.page.fx .list li *{line-height:${prose}}
.page.fx .para{margin:0 0 ${PARA_GAP}mm}
.page.fx .para.note{margin:0 0 ${PARA_GAP}mm}
.page.fx .title{margin-bottom:${TITLE_GAP}mm;letter-spacing:${k.titleAlign === 'left' ? '0' : '.2em'}}
.headline{display:flex;align-items:center;gap:6mm;margin-bottom:6mm}
.page.fx .headline .title{flex:1;min-width:0;margin:0;border:none;padding:0;white-space:nowrap}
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
.page.fx .list{margin:0 0 3mm;list-style:none}
.page.fx .list li{margin:0 0 1mm;position:relative}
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
.mh-line{margin-bottom:.8mm}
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
.page.fx .plan .e-t{border-top:1px solid #${outer}}
.page.fx .plan .e-r{border-right:1px solid #${outer}}
.page.fx .plan .e-b{border-bottom:1px solid #${outer}}
.page.fx .plan .e-l{border-left:1px solid #${outer}}
.page.fx .plan.frame{${box};${side}}
.page.fx .plan.frame .head{background:${sk.head.fill ? `#${sk.head.fill}` : 'none'};color:#${sk.head.color}}
.page.fx .plan.frame .head strong{font-weight:${sk.head.bold ? 700 : 400}}
.page.fx .plan.frame td{border-color:#${inner}}
.page.fx .signature:not(.issuer)+.note{margin-top:7mm}
.page.fx .cover,.page.fx .cover *{line-height:${LINE}}
.cv-t{font-weight:700;color:#${s.titleColor};text-align:${k.titleAlign};letter-spacing:.1em;padding:8mm 0;border-top:2px solid #${outer};border-bottom:2px solid #${outer};word-break:keep-all}
.cv-s{font-size:${pt(s.bodyPt + 4)};text-align:${k.titleAlign};margin-top:3mm;height:7mm;color:#333}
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
${root}{background:#e9ebee;display:flex;justify-content:center;padding:16px}
.page{position:relative;flex:none;width:210mm;min-height:297mm;background:#fff;padding:25.4mm 22mm;box-shadow:0 1px 10px rgba(0,0,0,.14);font-family:'${s.font}',${L.fontFallback};font-size:${pt(s.bodyPt)};line-height:1.6;color:#111;text-align:left;word-break:${L.wordBreak};overflow-wrap:anywhere}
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
.grid thead th{white-space:nowrap}
.grid .foot th{text-align:right}
.callout th{width:24%}
.callout td{font-weight:700;font-size:${pt(s.bodyPt + 1)}}
.approval{width:auto;margin:0 0 6mm auto}
.approval th{width:20mm;padding:1mm}
.approval .ap-side{width:7mm;line-height:1.3}
.approval .ap-sign{height:16mm}
.signature{margin-top:10mm}
.sig-date{text-align:center;margin-bottom:8mm}
.parties{display:flex;gap:10mm;justify-content:space-between}
.party{flex:1}
.party-title{font-weight:700;border-bottom:1px solid #${s.borderColor};padding-bottom:1mm;margin-bottom:2mm}
.party-line{display:flex;gap:3mm;margin-bottom:1.2mm}
.pl{width:22mm;color:#444;flex:none}
.seal{color:#888;position:relative}
.seal .stamp{position:absolute;left:-3mm;top:50%;width:20mm;height:20mm;margin-top:-10mm;object-fit:contain;mix-blend-mode:multiply;opacity:.92;pointer-events:none}
.brandbar{display:flex;align-items:center;justify-content:space-between;gap:6mm;margin:-12mm 0 8mm;padding-bottom:3mm;border-bottom:1px solid #e2e4e6;font-size:${pt(s.bodyPt - 1)};color:#555}
.brandbar img{max-height:12mm;max-width:60mm;object-fit:contain}
.brandbar .co{font-weight:700;color:#333}
.summary{margin:0 0 6mm;padding:3.5mm 5mm;background:#f4f5f6;border-left:3px solid #${s.headingColor}}
.summary .sm-label{font-weight:700;color:#${s.headingColor};margin-bottom:1.5mm}
.summary ul{margin:0 0 0 5mm}
.summary li{margin:0 0 .8mm}
.stats{display:flex;gap:3mm;margin:0 0 6mm}
.stats .st{flex:1;border:1px solid #${s.borderColor};padding:2.5mm 3.5mm}
.stats .st-l{font-size:${pt(s.bodyPt - 1.5)};color:#666}
.stats .st-v{font-size:${pt(s.bodyPt + 6)};font-weight:700;line-height:1.25;color:#111;font-variant-numeric:tabular-nums}
.stats .accent .st-v{color:#${dark(s.titleColor) ? 'C45500' : s.titleColor}}
.stats .st-s{font-size:${pt(s.bodyPt - 2)};color:#888}
/* 계약서: 서명 상자 */
.l-contract .heading.h3{margin-top:5mm}
.l-contract .parties{gap:6mm}
.l-contract .party{border:1px solid #${s.borderColor};padding:4mm 5mm}
.l-contract .party-title{border-bottom:none;letter-spacing:.15em;font-size:${pt(s.bodyPt + 1)}}
.l-contract .sig-date{font-size:${pt(s.bodyPt + 1)};letter-spacing:.05em}
/* 거래 서류: 굵은 합계 상자, 줄무늬 품목표 */
.l-trade .kv td{font-weight:700}
${dark(s.titleColor)
    ? `.l-trade .callout{border:2px solid #333}
.l-trade .callout th{background:#${s.headerBgColor};color:#111}`
    : `.l-trade .callout{border:2px solid #${s.titleColor}}
.l-trade .callout th{background:#${s.titleColor};color:#fff;border-color:#${s.titleColor}}`}
.l-trade .callout td{font-size:${pt(s.bodyPt + 3)};padding:3mm 4mm}
.l-trade .grid tbody tr:nth-child(even):not(.foot) td{background:#fafafa}
.l-trade .grid .foot th,.l-trade .grid .foot td{background:#f3f4f5}
.l-trade .grid .foot:last-child td{font-size:${pt(s.bodyPt + 1)}}

.ph{color:#8a8f94}
${guides ? `.page{background-image:repeating-linear-gradient(to bottom,transparent 0,transparent calc(297mm - 1px),#c9cdcd calc(297mm - 1px),#c9cdcd 297mm)}` : ''}
${look}
${form}
${wm}`;
}

/** 로고가 있으면 맨 위 머리말(로고와 회사 이름) */
function brandBar(brand: DocBrand | undefined): string {
  if (!brand?.logo) return '';
  return `<div class="brandbar" data-block="brand"><img src="${brand.logo}" alt="">${brand.company ? `<span class="co">${esc(brand.company)}</span>` : ''}</div>`;
}

function pageHtml(doc: DocModel, s: DocStyle, L: LocalePack): string {
  const fx = refined(doc);
  const body = doc.blocks
    .map((b, i) => {
      const prev = doc.blocks[i - 1];
      return block(b, s, L, doc.brand, doc.layout, !!prev && 'join' in prev && !!prev.join, fx);
    })
    .join('\n');
  return `<div class="page l-${doc.layout ?? 'standard'}${fx ? ' fx' : ''}" data-template="${esc(doc.templateId)}">\n${brandBar(doc.brand)}${body}\n</div>`;
}

/** 화면에 바로 꽂는 조각(그림자 DOM용). root 선택자 아래에 .page 하나가 들어간다 */
export function renderHtmlParts(doc: DocModel, opts: HtmlOptions & { root?: string } = {}): { css: string; html: string } {
  const L = localePack(doc.locale);
  const base = fxStyle(resolveStyle(opts.style), refined(doc));
  const s = { ...base, font: fontFor(base.font, L) };
  const fit = fitDoc(doc, s);
  return {
    css: css(s, opts.watermark, opts.root ?? '.sw-root', !!opts.pageGuides, L, doc.layout, fit.look, refined(doc)),
    html: pageHtml(fit.doc, s, L),
  };
}

export function renderHtml(doc: DocModel, opts: HtmlOptions = {}): string {
  const L = localePack(doc.locale);
  const base = fxStyle(resolveStyle(opts.style), refined(doc));
  const s = { ...base, font: fontFor(base.font, L) };
  const fit = fitDoc(doc, s);
  const styles = css(s, opts.watermark, 'body', !!opts.pageGuides, L, doc.layout, fit.look, refined(doc));
  return `<!DOCTYPE html>
<html lang="${L.lang}">
<head>
<meta charset="utf-8">
<title>${esc(doc.title)}</title>
<style>${styles}</style>
</head>
<body>
${pageHtml(fit.doc, s, L)}
</body>
</html>`;
}
