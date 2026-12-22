import type { Align, Block, DocBrand, DocLayout, DocModel, Inline, KvRow } from './types';
import { lookOf, resolveStyle, type DocStyle, type StyleArg } from './style';
import { fontFor, localePack, type LocalePack } from './locale';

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
export function dark(hex: string): boolean {
  const n = parseInt(hex.replace('#', ''), 16);
  if (!Number.isFinite(n)) return true;
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 60;
}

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

function block(b: Block, L: LocalePack, brand?: DocBrand): string {
  const id = ` data-block="${esc(b.id)}"`;
  switch (b.type) {
    case 'title':
      return `<h1 class="title"${id}>${esc(b.text)}</h1>`;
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
      return `<table class="callout"${id}><tr><th>${esc(b.label)}</th><td>${inlines(b.value)}</td></tr></table>`;
    case 'table': {
      const total = (b.widths ?? b.head.map(() => 1)).reduce((a, x) => a + x, 0);
      const cols = (b.widths ?? b.head.map(() => 1))
        .map((w) => `<col style="width:${((w / total) * 100).toFixed(1)}%">`)
        .join('');
      const head = `<tr>${b.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>`;
      const rows = b.rows
        .map(
          (r) =>
            `<tr>${r
              .map((c, i) => `<td${alignAttr(b.align?.[i])}>${inlines(c)}</td>`)
              .join('')}</tr>`
        )
        .join('');
      const foot = (b.foot ?? [])
        .map(
          (f) =>
            `<tr class="foot"><th colspan="${Math.max(1, b.head.length - 1)}">${esc(f.label)}</th><td style="text-align:right">${inlines(f.value)}</td></tr>`
        )
        .join('');
      return `<table class="grid"${id}><colgroup>${cols}</colgroup><thead>${head}</thead><tbody>${rows}${foot}</tbody></table>`;
    }
    case 'summary':
      return `<div class="summary"${id}><div class="sm-label">${esc(b.label)}</div><ul>${b.items.map((it) => `<li>${inlines(it)}</li>`).join('')}</ul></div>`;
    case 'stats':
      return `<div class="stats"${id}>${b.items
        .map(
          (it) =>
            `<div class="st${it.accent ? ' accent' : ''}"><div class="st-l">${esc(it.label)}</div><div class="st-v">${inlines(it.value)}</div>${it.sub ? `<div class="st-s">${esc(it.sub)}</div>` : ''}</div>`
        )
        .join('')}</div>`;
    case 'approval': {
      const head = `<tr><th rowspan="2" class="ap-side">${esc(L.approvalSide).replace(/\n/g, '<br>')}</th>${b.roles.map((r) => `<th>${esc(r)}</th>`).join('')}</tr>`;
      const sign = `<tr>${b.roles.map(() => '<td class="ap-sign"></td>').join('')}</tr>`;
      return `<table class="approval"${id}>${head}${sign}</table>`;
    }
    case 'signature': {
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
  }
}

/** 워터마크 한 장: 대문자로 자간을 넓힌 작은 글자를 엇갈려 두 번 찍어, 바둑판처럼 반복되지 않게 */
function wmSvg(text: string): string {
  const t = text.replace(/[<>&'"]/g, '').toUpperCase();
  const font = `font-family='Segoe UI,Helvetica Neue,Arial,sans-serif' font-size='13' font-weight='600' letter-spacing='4' fill='rgba(15,17,17,0.075)'`;
  return `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='260'><g transform='rotate(-24 180 130)' text-anchor='middle' ${font}><text x='90' y='70'>${t}</text><text x='270' y='200'>${t}</text></g></svg>`;
}

function css(s: DocStyle, watermark: string | undefined, root: string, guides: boolean, L: LocalePack = localePack('ko'), layout: DocLayout = 'standard'): string {
  const k = lookOf(s, layout);
  const accent = dark(s.titleColor) ? '333333' : s.titleColor;
  const titleSize = s.titlePt + (k.titleAlign === 'left' ? 4 : 2);
  const rule =
    k.titleRule === 'double' ? 'border-bottom:3px double #333;padding-bottom:3mm'
    : k.titleRule === 'bar' ? `border-bottom:3px solid #${accent};padding-bottom:3mm`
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
${wm}`;
}

/** 로고가 있으면 맨 위 머리말(로고와 회사 이름) */
function brandBar(brand: DocBrand | undefined): string {
  if (!brand?.logo) return '';
  return `<div class="brandbar" data-block="brand"><img src="${brand.logo}" alt="">${brand.company ? `<span class="co">${esc(brand.company)}</span>` : ''}</div>`;
}

function pageHtml(doc: DocModel, L: LocalePack): string {
  const body = doc.blocks.map((b) => block(b, L, doc.brand)).join('\n');
  return `<div class="page l-${doc.layout ?? 'standard'}" data-template="${esc(doc.templateId)}">\n${brandBar(doc.brand)}${body}\n</div>`;
}

/** 화면에 바로 꽂는 조각(그림자 DOM용). root 선택자 아래에 .page 하나가 들어간다 */
export function renderHtmlParts(doc: DocModel, opts: HtmlOptions & { root?: string } = {}): { css: string; html: string } {
  const L = localePack(doc.locale);
  const base = resolveStyle(opts.style);
  const s = { ...base, font: fontFor(base.font, L) };
  return {
    css: css(s, opts.watermark, opts.root ?? '.sw-root', !!opts.pageGuides, L, doc.layout),
    html: pageHtml(doc, L),
  };
}

export function renderHtml(doc: DocModel, opts: HtmlOptions = {}): string {
  const L = localePack(doc.locale);
  const base = resolveStyle(opts.style);
  const s = { ...base, font: fontFor(base.font, L) };
  const styles = css(s, opts.watermark, 'body', !!opts.pageGuides, L, doc.layout);
  return `<!DOCTYPE html>
<html lang="${L.lang}">
<head>
<meta charset="utf-8">
<title>${esc(doc.title)}</title>
<style>${styles}</style>
</head>
<body>
${pageHtml(doc, L)}
</body>
</html>`;
}
