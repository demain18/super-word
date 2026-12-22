'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';

/** A4 너비(210mm)를 CSS px로 */
export const A4_PX = (210 / 25.4) * 96;

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** 문서에서 고를 수 있는 단위. 순서(번호)로 가리켜서 다시 그려도 같은 곳을 찾는다 */
const UNITS = 'td, th, li, .title, .heading, .para, .sm-label, .st, .party-title, .party-line, .sig-date';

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
  /** full: 회색 바탕 위 A4, 폭에 맞춰 축소 / thumb: 바탕 없이 폭에 맞춘 축소판 */
  variant?: 'full' | 'thumb';
  className?: string;
  /** 쪽 수를 알려 준다(썸네일도 보이지 않는 곳에서 쪽을 나눠 세어 본다) */
  onPages?: (n: number) => void;
}

const THUMB_CSS = `.sw-root{padding:0!important;background:transparent!important;display:block!important}.page{box-shadow:none!important}.sw-measure{position:absolute!important;left:-99999px;top:0;visibility:hidden;pointer-events:none}.sw-measure .page.paged{height:297mm;overflow:hidden}.sw-measure .page.paged.grow{height:auto}`;
const FULL_CSS = `.sw-root{padding:24px 24px 64px!important;background:#E3E6E6!important;min-height:100%;flex-direction:column;align-items:center;gap:24px}.page{box-shadow:0 0 0 1px rgba(15,17,17,.10),0 4px 12px rgba(15,17,17,.12)!important}.page.paged{height:297mm;overflow:hidden;background-image:none!important}.page.paged.grow{height:auto}.page .pn{position:absolute;left:0;right:0;bottom:10mm;text-align:center;font-size:8pt;line-height:1;color:#9AA0A6;letter-spacing:.04em}`;

/* ── 쪽 나누기 ─────────────────────────────────────
 * 한 장짜리 .page를 A4 높이(297mm)마다 여러 장으로 나눈다. 블록 단위로 옮기고,
 * 쪽을 넘는 표는 행 단위로, 목록은 항목 단위로 쪼갠다(표 머리는 다음 쪽에 다시 붙인다).
 * 측정은 쪽 높이에 대한 비율로 해서 화면 축소(zoom)와 상관없이 맞는다. DOCX의 실제 쪽 나눔과
 * 줄 단위까지 같지는 않지만, 같은 여백(위아래 25.4mm) 기준이라 거의 같은 자리에서 나뉜다. */
const PAD_RATIO = 25.4 / 297;

function bottomLimit(page: HTMLElement) {
  const r = page.getBoundingClientRect();
  return r.bottom - r.height * PAD_RATIO;
}

function fits(page: HTMLElement, el: Element) {
  return el.getBoundingClientRect().bottom <= bottomLimit(page) + 0.5;
}

/** 넘치는 표나 목록의 뒷부분을 떼어 새 요소로 돌려준다. 쪼갤 수 없으면 null */
function splitOverflow(el: HTMLElement, page: HTMLElement): HTMLElement | null {
  const table = el.tagName === 'TABLE' ? (el as HTMLTableElement) : null;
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

function paginate(root: HTMLElement): number {
  const src = root.querySelector(':scope > .page') as HTMLElement | null;
  if (!src) return 0;
  const queue = Array.from(src.children) as HTMLElement[];
  const proto = src.cloneNode(false) as HTMLElement;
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
    while (page.children.length > 1 && isHeading(page.lastElementChild)) {
      const h = page.lastElementChild as HTMLElement;
      h.remove();
      moved.unshift(h);
    }
    page = newPage();
    queue.unshift(...moved);
  }
  if (pages.length > 1) {
    pages.forEach((p, i) => {
      const pn = document.createElement('div');
      pn.className = 'pn';
      pn.textContent = `${i + 1} / ${pages.length}`;
      p.appendChild(pn);
    });
  }
  return pages.length;
}

/**
 * 엔진 문서를 그림자 DOM에 그린다. iframe과 달리 입력할 때마다 다시 불러오지 않아
 * 깜박임이 없고 스크롤 위치가 그대로다. 페이지 스타일이 앱으로 새지 않는다.
 */
export default function DocSheet({ styles, html, variant = 'full', className, onPages, onPick, picked }: DocSheetProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const styleRef = useRef<HTMLStyleElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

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
  }, [html, styles, variant]);

  const pickable = !!onPick;
  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.classList.toggle('pick', pickable);
    const on = new Set(picked ?? []);
    root.querySelectorAll(UNITS).forEach((el, i) => el.classList.toggle('picked', on.has(i)));
  }, [html, styles, variant, picked, pickable]);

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

  // 폭에 맞춰 축소(확대는 하지 않음)
  useEffect(() => {
    const host = hostRef.current;
    const root = rootRef.current;
    if (!host || !root) return;
    const fit = () => {
      const pad = variant === 'thumb' ? 0 : 48;
      const avail = host.clientWidth - pad;
      const z = Math.min(1, Math.max(0.1, avail / A4_PX));
      root.style.zoom = String(z);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(host);
    return () => ro.disconnect();
  }, [variant]);

  return <div ref={hostRef} className={className} />;
}
