import type { Align, Block, DocModel, Inline, KvRow } from './types';
import { resolveStyle, type DocStyle, type StyleArg } from './style';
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

function block(b: Block, L: LocalePack): string {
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
    case 'approval': {
      const head = `<tr><th rowspan="2" class="ap-side">${esc(L.approvalSide).replace(/\n/g, '<br>')}</th>${b.roles.map((r) => `<th>${esc(r)}</th>`).join('')}</tr>`;
      const sign = `<tr>${b.roles.map(() => '<td class="ap-sign"></td>').join('')}</tr>`;
      return `<table class="approval"${id}>${head}${sign}</table>`;
    }
    case 'signature': {
      const date = b.date ? `<p class="sig-date">${inlines(b.date)}</p>` : '';
      const parties = b.parties
        .map(
          (p) =>
            `<div class="party"><div class="party-title">${esc(p.title)}</div>${p.lines
              .map((l) => `<div class="party-line"><span class="pl">${esc(l.label)}</span><span class="pv">${inlines(l.value)}</span></div>`)
              .join('')}<div class="party-line"><span class="pl">${esc(L.signLabel)}</span><span class="pv seal">${L.seal ? esc(L.seal) : ''}</span></div></div>`
        )
        .join('');
      return `<div class="signature"${id}>${date}<div class="parties">${parties}</div></div>`;
    }
  }
}

function css(s: DocStyle, watermark: string | undefined, root: string, guides: boolean, L: LocalePack = localePack('ko')): string {
  const wm = watermark
    ? `.page::after{content:"";position:absolute;inset:0;pointer-events:none;background-image:url("data:image/svg+xml;utf8,${encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='220'><text x='50%' y='50%' text-anchor='middle' dominant-baseline='middle' transform='rotate(-30 160 110)' font-family='sans-serif' font-size='22' fill='rgba(0,0,0,0.10)'>${watermark.replace(/[<>&'"]/g, '')}</text></svg>`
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
.seal{color:#888}
.ph{color:#8a8f94}
${guides ? `.page{background-image:repeating-linear-gradient(to bottom,transparent 0,transparent calc(297mm - 1px),#c9cdcd calc(297mm - 1px),#c9cdcd 297mm)}` : ''}
${wm}`;
}

/** 화면에 바로 꽂는 조각(그림자 DOM용). root 선택자 아래에 .page 하나가 들어간다 */
export function renderHtmlParts(doc: DocModel, opts: HtmlOptions & { root?: string } = {}): { css: string; html: string } {
  const L = localePack(doc.locale);
  const base = resolveStyle(opts.style);
  const s = { ...base, font: fontFor(base.font, L) };
  const body = doc.blocks.map((b) => block(b, L)).join('\n');
  return {
    css: css(s, opts.watermark, opts.root ?? '.sw-root', !!opts.pageGuides, L),
    html: `<div class="page" data-template="${esc(doc.templateId)}">\n${body}\n</div>`,
  };
}

export function renderHtml(doc: DocModel, opts: HtmlOptions = {}): string {
  const L = localePack(doc.locale);
  const base = resolveStyle(opts.style);
  const s = { ...base, font: fontFor(base.font, L) };
  const body = doc.blocks.map((b) => block(b, L)).join('\n');
  const styles = css(s, opts.watermark, 'body', !!opts.pageGuides, L);
  return `<!DOCTYPE html>
<html lang="${L.lang}">
<head>
<meta charset="utf-8">
<title>${esc(doc.title)}</title>
<style>${styles}</style>
</head>
<body>
<div class="page" data-template="${esc(doc.templateId)}">
${body}
</div>
</body>
</html>`;
}
