'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** 용지 크기와 위아래 여백(mm). 엔진이 .page에 data-paper로 적어 준다(A4 또는 레터) */
const paperOf = (el: Element | null | undefined): [number, number, number] => {
  const [w, h, my] = (el?.getAttribute('data-paper') ?? '').split('x').map(Number);
  return w && h ? [w, h, my || 25.4] : [210, 297, 25.4];
};

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** 문서에서 고를 수 있는 단위. 순서(번호)로 가리켜서 다시 그려도 같은 곳을 찾는다 */
const UNITS = 'td, th, li, .title, .heading, .para, .sm-label, .st, .party-title, .party-line, .sig-date, .mh-to, .mh-line, .iss-name, .iss-rep, .iss-info, .sig-to, .cv-t, .cv-s, .cv-o, .tc-l';

export interface DocPick {
  text: string;
  blocks: string[];
  fields: string[];
  /** 표시용: UNITS 순서 번호 */
  units: number[];
}

interface DocSheetProps {
  /** 있으면 누르거나 드래그해서 부분을 고를 수 있다. 빈 곳을 누르면 null */
  onPick?: (pick: DocPick | null) => void;
  picked?: number[] | null;
  /** renderHtmlParts의 css (root 선택자는 .sw-root). Emotion이 css 이름을 가로채서 styles로 받는다 */
  styles: string;
  /** renderHtmlParts의 html (.page 하나) */
  html: string;
  /** full: 회색 바탕 위 용지, 폭에 맞춰 축소 / thumb: 바탕 없이 폭에 맞춘 축소판 */
  variant?: 'full' | 'thumb';
  className?: string;
  /** 폭에 맞춘 크기의 몇 배로 그릴지(크게 보기의 확대) */
  scale?: number;
  /** 쪽 수를 알려 준다(썸네일도 보이지 않는 곳에서 쪽을 나눠 세어 본다) */
  onPages?: (n: number) => void;
}

// 축소판은 쪽을 나누지 않으므로 표지 아래를 비워 본문이 비치지 않게 한다
const THUMB_CSS = `.cover{margin-bottom:60mm}.sw-root{padding:0!important;background:transparent!important;display:block!important}.page{box-shadow:none!important}.sw-measure{position:absolute!important;left:-99999px;top:0;visibility:hidden;pointer-events:none}.sw-measure .page.paged{height:var(--ph,297mm);overflow:hidden}.sw-measure .page.paged.grow{height:auto}`;
const FULL_CSS = `.sw-root{padding:24px 24px 64px!important;background:#E3E6E6!important;min-height:100%;flex-direction:column;align-items:center;gap:24px}.page{box-shadow:0 0 0 1px rgba(15,17,17,.10),0 4px 12px rgba(15,17,17,.12)!important}.page.paged{height:var(--ph,297mm);overflow:hidden;background-image:none!important}.page.paged.grow{height:auto}.page .pn{position:absolute;left:0;right:0;bottom:10mm;text-align:center;font-size:8pt;line-height:1;color:#9AA0A6;letter-spacing:.04em}`;

/* ── 쪽 나누기 ─────────────────────────────────────
 * 한 장짜리 .page를 용지 높이마다 여러 장으로 나눈다. 블록 단위로 옮기고,
 * 쪽을 넘는 표는 행 단위로, 목록은 항목 단위로 쪼갠다(표 머리는 다음 쪽에 다시 붙인다).
 * 측정은 쪽 높이에 대한 비율로 해서 화면 축소(zoom)와 상관없이 맞는다. DOCX의 실제 쪽 나눔과
 * 줄 단위까지 같지는 않지만, 같은 여백 기준이라 거의 같은 자리에서 나뉜다. */

function bottomLimit(page: HTMLElement) {
  const r = page.getBoundingClientRect();
  const [, h, my] = paperOf(page);
  return r.bottom - r.height * (my / h);
}

function fits(page: HTMLElement, el: Element) {
  return el.getBoundingClientRect().bottom <= bottomLimit(page) + 0.5;
}

/** 세로로 합친 칸이 있는 표를 행 단위로 나눈다. 걸쳐 있는 칸은 양쪽에 나눠 주고 뒤쪽은 비운다(워드와 같다) */
function splitSpanned(table: HTMLTableElement, page: HTMLElement): HTMLElement | null {
  const body = table.tBodies[0];
  if (!body) return null;
  const rows = Array.from(body.rows);
  // 다음 쪽으로 넘어가는 첫 행. 소제목 띠는 다음 행과 함께 보낸다
  let k = rows.findIndex((r) => !fits(page, r));
  if (k < 0) return null;
  const long = rows[k];
  const parts = Array.from(long.querySelectorAll<HTMLElement>(':scope > td > .cp'));
  const cut = parts.findIndex((p) => !fits(page, p));
  // 문단이 많은 칸은 문단 사이에서 나눈다
  const inner = parts.length > 4 && cut > 1;
  if (!inner) while (k > 0 && rows[k - 1].querySelector('.bar')) k--;
  if (k === 0 && !inner) return null;
  const rest = table.cloneNode(false) as HTMLTableElement;
  const cg = table.querySelector('colgroup');
  if (cg) rest.appendChild(cg.cloneNode(true));
  if (table.tHead) rest.appendChild(table.tHead.cloneNode(true));
  const restBody = document.createElement('tbody');
  rest.appendChild(restBody);
  const blankOf = (c: HTMLTableCellElement) => {
    const n = c.cloneNode(false) as HTMLTableCellElement;
    n.removeAttribute('rowspan');
    return n;
  };
  const first = inner ? (long.cloneNode(false) as HTMLTableRowElement) : rows[k];
  const at = inner ? k + 1 : k;
  if (inner) {
    for (const c of Array.from(long.cells)) {
      const n = blankOf(c);
      if (c.rowSpan > 1) {
        n.rowSpan = c.rowSpan;
        c.rowSpan = 1;
      }
      if (c.contains(parts[cut])) {
        n.append(...parts.slice(cut));
        n.style.height = '';
        c.style.height = '';
      }
      first.appendChild(n);
    }
  }
  // 앞쪽 행에서 내려온 칸을 자른다. 이 표들은 걸친 칸이 늘 왼쪽부터 오므로 앞에 차례로 넣는다
  const carry: HTMLTableCellElement[] = [];
  rows.slice(0, k).forEach((r, i) => {
    for (const c of Array.from(r.cells)) {
      if (i + c.rowSpan <= k) continue;
      const n = blankOf(c);
      const left = i + c.rowSpan - k;
      if (left > 1) n.rowSpan = left;
      c.rowSpan = k - i + (inner ? 1 : 0);
      carry.push(n);
    }
  });
  first.prepend(...carry);
  restBody.append(first, ...rows.slice(at));
  if (table.tFoot) rest.appendChild(table.tFoot);
  return rest;
}

/** 넘치는 표나 목록의 뒷부분을 떼어 새 요소로 돌려준다. 쪼갤 수 없으면 null */
function splitOverflow(el: HTMLElement, page: HTMLElement): HTMLElement | null {
  // 짧은 표는 나누지 않고 통째로 넘긴다
  if (el.classList.contains('whole') && page.children.length > 1) return null;
  const table = el.tagName === 'TABLE' ? (el as HTMLTableElement) : null;
  if (table && (table.classList.contains('form') || table.classList.contains('grid') && table.querySelector('tbody [rowspan]'))) return splitSpanned(table, page);
  if (table && table.classList.contains('grid')) {
    const body = table.tBodies[0];
    if (!body || body.rows.length < 2) return null;
    const rest = table.cloneNode(false) as HTMLTableElement;
    const cg = table.querySelector('colgroup');
    if (cg) rest.appendChild(cg.cloneNode(true));
    if (table.tHead) rest.appendChild(table.tHead.cloneNode(true));
    const restBody = document.createElement('tbody');
    rest.appendChild(restBody);
    while (body.rows.length > 1 && !fits(page, table)) restBody.insertBefore(body.rows[body.rows.length - 1], restBody.firstChild);
    if (!fits(page, table)) {
      // 머리와 한 행도 못 들어가면 통째로 넘긴다
      while (restBody.rows.length) body.appendChild(restBody.rows[0]);
      return null;
    }
    // 합계 줄만 다음 쪽에 남지 않게 앞의 두 줄을 함께 넘긴다(워드와 같은 규칙)
    const totals = Array.from(restBody.rows).filter((r) => r.classList.contains('foot')).length + Array.from(body.rows).filter((r) => r.classList.contains('foot')).length;
    while (totals && restBody.rows.length && restBody.rows.length < totals + 2 && body.rows.length > 1) restBody.insertBefore(body.rows[body.rows.length - 1], restBody.firstChild);
    return restBody.rows.length ? rest : null;
  }
  if (el.tagName === 'OL' || el.tagName === 'UL') {
    const items = () => Array.from(el.children) as HTMLElement[];
    if (items().length < 2) return null;
    const rest = el.cloneNode(false) as HTMLElement;
    while (items().length > 1 && !fits(page, el)) rest.insertBefore(items()[items().length - 1], rest.firstChild);
    if (!fits(page, el)) {
      while (rest.firstChild) el.appendChild(rest.firstChild);
      return null;
    }
    if (el.tagName === 'OL') (rest as HTMLOListElement).start = ((el as HTMLOListElement).start || 1) + items().length;
    return rest.children.length ? rest : null;
  }
  return null;
}

const PICK_CSS = `.sw-root.pick :is(${UNITS}){cursor:pointer}@media(hover:hover){.sw-root.pick :is(${UNITS}):hover{outline:1px dashed #6F9FA8;outline-offset:1px}}.sw-root :is(${UNITS}).picked{background:#E3F4F7!important;outline:2px solid #007185!important;outline-offset:1px}`;

/** 그림자 DOM 안에서 드래그한 범위(브라우저마다 얻는 방법이 다르다) */
function dragRange(shadow: ShadowRoot): Range | null {
  const own = (shadow as ShadowRoot & { getSelection?: () => Selection | null }).getSelection?.();
  const s = own ?? window.getSelection();
  if (!s) return null;
  const composed = (s as Selection & { getComposedRanges?: (o: { shadowRoots: ShadowRoot[] }) => StaticRange[] }).getComposedRanges;
  const src = !own && composed ? composed.call(s, { shadowRoots: [shadow] })[0] : s.rangeCount ? s.getRangeAt(0) : null;
  if (!src || !shadow.contains(src.startContainer) || !shadow.contains(src.endContainer)) return null;
  const r = document.createRange();
  r.setStart(src.startContainer, src.startOffset);
  r.setEnd(src.endContainer, src.endOffset);
  return r.collapsed ? null : r;
}

const clean = (s: string) => s.replace(/\u00a0/g, ' ').replace(/^\s*[•①-⑳]\s*/, '').trim();

function readPick(root: HTMLElement, target: Element | null, range: Range | null): DocPick | null {
  const all = Array.from(root.querySelectorAll<HTMLElement>(UNITS));
  const dragged = range ? clean(range.toString()) : '';
  let units: HTMLElement[];
  if (range && dragged) {
    units = all.filter((el) => {
      if (!range.intersectsNode(el)) return false;
      // 경계만 닿은 요소는 뺀다
      const r = document.createRange();
      r.selectNodeContents(el);
      if (range.compareBoundaryPoints(Range.START_TO_START, r) > 0) r.setStart(range.startContainer, range.startOffset);
      if (range.compareBoundaryPoints(Range.END_TO_END, r) < 0) r.setEnd(range.endContainer, range.endOffset);
      return !!clean(r.toString());
    });
  } else {
    const el = target?.closest<HTMLElement>(UNITS);
    units = el ? [el] : [];
  }
  if (!units.length) return null;
  const blocks = new Set<string>();
  const fields = new Set<string>();
  for (const el of units) {
    const b = el.closest<HTMLElement>('[data-block]');
    if (b?.dataset.block) blocks.add(b.dataset.block);
    let marked = Array.from(el.querySelectorAll<HTMLElement>('[data-field]'));
    if (range && dragged) marked = marked.filter((m) => range.intersectsNode(m));
    marked.forEach((m) => m.dataset.field && fields.add(m.dataset.field));
  }
  // 고른 칸에 연결된 입력이 없으면(빈 표 칸, 합계) 그 블록의 입력 칸을 쓴다
  if (!fields.size) {
    for (const el of units) el.closest('[data-block]')?.querySelectorAll<HTMLElement>('[data-field]').forEach((m) => m.dataset.field && fields.add(m.dataset.field));
  }
  const text = dragged || clean(units[0].textContent ?? '');
  // 빈 칸은 이름으로라도 가리킨다
  const label = text || clean(units[0].closest('tr')?.querySelector('th')?.textContent ?? '');
  return label ? { text: label, blocks: [...blocks], fields: [...fields], units: units.map((u) => all.indexOf(u)) } : null;
}

const isHeading = (el: Element | null) => !!el && /^H[1-6]$/.test(el.tagName);
/** 다음 블록과 같은 쪽에 있어야 하는지: 절 제목, 그리고 서명란이나 표 바로 앞 문장 */
const sticksTo = (el: Element | null, next: Element) =>
  isHeading(el) || !!el?.classList.contains('j-bot') || (!!el && (next.classList.contains('signature') || (next.tagName === 'TABLE' && !!el.parentElement?.classList.contains('fx'))) && el.classList.contains('para') && !el.classList.contains('note'));

function paginate(root: HTMLElement): number {
  const src = root.querySelector(':scope > .page') as HTMLElement | null;
  if (!src) return 0;
  const queue = Array.from(src.children) as HTMLElement[];
  const proto = src.cloneNode(false) as HTMLElement;
  proto.style.setProperty('--ph', `${paperOf(src)[1]}mm`);
  src.remove();
  const pages: HTMLElement[] = [];
  const newPage = () => {
    const p = proto.cloneNode(false) as HTMLElement;
    p.classList.add('paged');
    root.appendChild(p);
    pages.push(p);
    return p;
  };
  let page = newPage();
  let guard = 0;
  while (queue.length && guard++ < 5000) {
    const el = queue.shift()!;
    // 표지와 목차는 혼자 한 쪽을 쓰고 쪽 번호를 세지 않는다
    if (el.matches('.cover, .toc')) {
      if (page.children.length) page = newPage();
      page.appendChild(el);
      page.classList.add('front');
      if (queue.length) page = newPage();
      continue;
    }
    if (el.matches('.pb')) {
      if (page.children.length) page = newPage();
      continue;
    }
    page.appendChild(el);
    if (fits(page, el)) continue;
    const rest = splitOverflow(el, page);
    if (rest) {
      page = newPage();
      queue.unshift(rest);
      continue;
    }
    if (page.children.length === 1) {
      // 혼자서도 한 쪽을 넘는 블록: 그 쪽만 늘린다
      page.classList.add('grow');
      if (queue.length) page = newPage();
      continue;
    }
    // 쪽 끝에 제목만 남지 않게 제목도 함께 넘긴다
    const moved: HTMLElement[] = [el];
    el.remove();
    while (page.children.length > 1 && sticksTo(page.lastElementChild, moved[0])) {
      const h = page.lastElementChild as HTMLElement;
      h.remove();
      moved.unshift(h);
    }
    page = newPage();
    queue.unshift(...moved);
  }
  const body = pages.filter((p) => !p.classList.contains('front'));
  if (body.length > 1) {
    // 쪽 번호 모양은 나라마다 다르다(locale.ts의 pageNo)
    const [before, mid, after] = (body[0].dataset.pn ?? '| / |').split('|');
    body.forEach((p, i) => {
      const pn = document.createElement('div');
      pn.className = 'pn';
      pn.textContent = `${before}${i + 1}${mid}${body.length}${after}`;
      p.appendChild(pn);
    });
  }
  return pages.length;
}

/**
 * 화면과 워드는 같은 글꼴을 쓰지만, 휴대폰처럼 그 글꼴이 없는 기기가 있다. 그때 쓸 웹 글꼴(locale.ts의 webFonts)을 받쳐 둔다.
 * 글꼴 파일은 기기에 글꼴이 없을 때만 브라우저가 내려받는다.
 */
function loadWebFont(name: string) {
  const href = `https://fonts.googleapis.com/css2?family=${name.replace(/ /g, '+')}:wght@400;700&display=swap`;
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

/**
 * 엔진 문서를 그림자 DOM에 그린다. iframe과 달리 입력할 때마다 다시 불러오지 않아
 * 깜박임이 없고 스크롤 위치가 그대로다. 페이지 스타일이 앱으로 새지 않는다.
 */
export default function DocSheet({ styles, html, variant = 'full', className, scale = 1, onPages, onPick, picked }: DocSheetProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const styleRef = useRef<HTMLStyleElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  // 웹 글꼴이 늦게 도착하면 글자 폭이 달라져 쪽을 다시 나눈다
  const [fontTick, setFontTick] = useState(0);
  const webFont = /data-webfont="([^"]+)"/.exec(html)?.[1];
  useEffect(() => {
    if (!webFont) return;
    loadWebFont(webFont);
    const again = () => setFontTick((n) => n + 1);
    document.fonts.addEventListener('loadingdone', again);
    return () => document.fonts.removeEventListener('loadingdone', again);
  }, [webFont]);

  useIsoLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (!host.shadowRoot) {
      const shadow = host.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      const root = document.createElement('div');
      root.className = 'sw-root';
      shadow.append(style, root);
      styleRef.current = style;
      rootRef.current = root;
    } else if (!rootRef.current) {
      styleRef.current = host.shadowRoot.querySelector('style');
      rootRef.current = host.shadowRoot.querySelector('.sw-root');
    }
  }, []);

  useIsoLayoutEffect(() => {
    if (styleRef.current) styleRef.current.textContent = styles + (variant === 'thumb' ? THUMB_CSS : FULL_CSS) + PICK_CSS;
  }, [styles, variant]);

  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.innerHTML = html;
    if (variant === 'full') {
      const n = paginate(root);
      onPages?.(n);
    } else if (onPages) {
      // 썸네일은 첫 쪽만 보이니 화면 밖 사본으로 쪽을 나눠 세기만 한다
      const measure = document.createElement('div');
      measure.className = 'sw-root sw-measure';
      measure.innerHTML = html;
      root.parentNode?.appendChild(measure);
      const n = paginate(measure);
      measure.remove();
      onPages(n);
    }
  }, [html, styles, variant, fontTick]);

  const pickable = !!onPick;
  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.classList.toggle('pick', pickable);
    const on = new Set(picked ?? []);
    root.querySelectorAll(UNITS).forEach((el, i) => el.classList.toggle('picked', on.has(i)));
  }, [html, styles, variant, picked, pickable, fontTick]);

  const pickRef = useRef(onPick);
  useEffect(() => {
    pickRef.current = onPick;
  });
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !pickable) return;
    const onUp = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const target = e.target as Element | null;
      // 브라우저가 이전 드래그를 푼 다음에 읽는다
      window.setTimeout(() => {
        const range = dragRange(root.getRootNode() as ShadowRoot);
        pickRef.current?.(readPick(root, target, range));
      }, 0);
    };
    root.addEventListener('mouseup', onUp);
    return () => root.removeEventListener('mouseup', onUp);
  }, [pickable]);

  // 폭에 맞춰 축소하고, 확대 배율(scale)이 있으면 그만큼 키운다
  useIsoLayoutEffect(() => {
    const host = hostRef.current;
    const root = rootRef.current;
    if (!host || !root) return;
    const fit = () => {
      const pad = variant === 'thumb' ? 0 : 48;
      const avail = host.clientWidth - pad;
      const z = Math.min(1, Math.max(0.1, avail / ((paperOf(root.querySelector('.page'))[0] / 25.4) * 96)));
      root.style.zoom = String(z * scale);
      // 바탕도 같이 넓혀야 가운데 놓인 종이의 왼쪽이 잘리지 않는다
      root.style.boxSizing = 'border-box';
      root.style.width = scale > 1 ? `${scale * 100}%` : '';
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(host);
    return () => ro.disconnect();
  }, [variant, html, scale]);

  return <div ref={hostRef} className={className} />;
}
