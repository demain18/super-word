'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Icon from '@/components/ui/Icon';
import { useI18n } from '@/i18n/I18nProvider';

const c = theme.colors;
const MIN = 1;
const MAX = 5;
const STEP = 1.4;
/** 휴대폰에서는 폭에 맞추면 글자를 읽을 수 없어 처음부터 키워 연다 */
const PHONE_START = 1.8;

const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  height: min(86vh, 1200px);
  min-height: 0;
  @media (max-width: ${theme.breakpoints.tablet}) {
    height: calc(100dvh - 82px);
  }
`;

const Scroller = styled.div`
  flex: 1;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  background: #E3E6E6;
  /* 한 손가락은 밀기, 두 손가락 확대는 아래에서 직접 처리한다 */
  touch-action: pan-x pan-y;
`;

const Tools = styled.div`
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid ${c.borderGray};
  background: ${c.white};
  output {
    min-width: 52px;
    text-align: center;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 40px;
    height: 36px;
    padding: 0 12px;
    border: 1px solid ${c.buttonBorder};
    border-radius: 8px;
    background: ${c.white};
    font-size: 13px;
    color: ${c.textPrimary};
  }
  button:hover:not(:disabled) {
    background: #F7FAFA;
  }
  button:disabled {
    opacity: 0.4;
    cursor: default;
  }
  button:focus-visible {
    outline: 2px solid #888c8c;
    outline-offset: 1px;
  }
`;

const clamp = (z: number) => Math.min(MAX, Math.max(MIN, z));
const gap = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

/** 문서 크게 보기: 두 손가락, Ctrl+휠, 버튼으로 확대하고 밀어서 본다. 1이면 폭에 맞춘 크기 */
export default function ZoomView({ children }: { children: (scale: number) => ReactNode }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(() => (window.matchMedia(`(max-width: ${theme.breakpoints.mobile})`).matches ? PHONE_START : 1));
  const scaleRef = useRef(scale);
  /** 확대해도 제자리에 있어야 할 점: 화면 안 위치와 그때의 스크롤, 배율 */
  const anchor = useRef<{ x: number; y: number; left: number; top: number; from: number } | null>(null);

  const zoomTo = useCallback((next: number, x?: number, y?: number) => {
    const el = ref.current;
    const z = clamp(next);
    if (!el || z === scaleRef.current) return;
    anchor.current = { x: x ?? el.clientWidth / 2, y: y ?? el.clientHeight / 2, left: el.scrollLeft, top: el.scrollTop, from: scaleRef.current };
    scaleRef.current = z;
    setScale(z);
  }, []);

  // 문서(자식)가 새 배율로 그려진 뒤, 보던 곳이 그대로 있게 스크롤을 옮긴다
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const a = anchor.current;
    anchor.current = null;
    if (!a) {
      // 처음 열 때: 종이 가운데를 맞춘다
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
      return;
    }
    const k = scale / a.from;
    el.scrollLeft = (a.left + a.x) * k - a.x;
    el.scrollTop = (a.top + a.y) * k - a.y;
  }, [scale]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let start: { d: number; z: number } | null = null;
    let raf = 0;
    const at = (x: number, y: number) => {
      const r = el.getBoundingClientRect();
      return [x - r.left, y - r.top] as const;
    };
    const onStart = (e: TouchEvent) => {
      start = e.touches.length === 2 ? { d: gap(e.touches), z: scaleRef.current } : null;
    };
    const onMove = (e: TouchEvent) => {
      if (!start || e.touches.length !== 2) return;
      e.preventDefault();
      const z = (start.z * gap(e.touches)) / start.d;
      const [x, y] = at((e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => zoomTo(z, x, y));
    };
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) start = null;
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomTo(scaleRef.current * Math.exp(-e.deltaY / 300), ...at(e.clientX, e.clientY));
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
      el.removeEventListener('wheel', onWheel);
    };
  }, [zoomTo]);

  return (
    <Wrap>
      <Scroller ref={ref} tabIndex={0}>
        {children(scale)}
      </Scroller>
      <Tools>
        <button type="button" onClick={() => zoomTo(scale / STEP)} disabled={scale <= MIN} aria-label={t.detail.zoomOut}>
          <Icon name="minus" size={16} />
        </button>
        <output aria-live="polite">{Math.round(scale * 100)}%</output>
        <button type="button" onClick={() => zoomTo(scale * STEP)} disabled={scale >= MAX} aria-label={t.detail.zoomIn}>
          <Icon name="plus" size={16} />
        </button>
        <button type="button" onClick={() => zoomTo(1)} disabled={scale === 1}>
          {t.detail.zoomFit}
        </button>
      </Tools>
    </Wrap>
  );
}
