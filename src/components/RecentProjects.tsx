'use client';

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Icon from '@/components/ui/Icon';
import DocSheet from '@/components/doc/DocSheet';
import type { ProjectSummary } from '@/lib/reports';
import { REPORT_TYPES } from '@/types';
import { getTemplate, tplText } from '@/engine/templates';
import { useI18n } from '@/i18n/I18nProvider';
import { MESSAGES, type Lang, type Messages } from '@/i18n/messages';
import { buildDoc } from '@/engine/build';
import { renderHtmlParts } from '@/engine/render-html';
import type { StyleArg } from '@/engine/style';
import type { Values } from '@/engine/types';

const c = theme.colors;

export function projectLabel(reportType: string | null, title?: string | null, lang: Lang = 'ko'): string {
  const tpl = getTemplate(reportType);
  if (tpl) return tplText(tpl, lang).name;
  return REPORT_TYPES.find((r) => r.id === reportType)?.label ?? title ?? MESSAGES[lang].recent.fallback;
}

/** 방금, N분 전, N시간 전, 어제, N일 전, 그보다 오래되면 날짜(12.15) */
function relativeTime(iso: string, now: number, r: Messages['recent']): string {
  const d = new Date(iso);
  const t = d.getTime();
  if (Number.isNaN(t)) return '';
  const min = Math.floor((now - t) / 60_000);
  if (min < 1) return r.now;
  if (min < 60) return r.min(min);
  const n = new Date(now);
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(n) - startOf(d)) / 86_400_000);
  if (days <= 0) return r.hour(Math.floor(min / 60));
  if (days === 1) return r.yesterday;
  if (days < 7) return r.days(days);
  if (d.getFullYear() !== n.getFullYear()) return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
  return `${d.getMonth() + 1}.${d.getDate()}`;
}

/** 1분마다 다시 그려 "N분 전"이 흘러가게 한다 */
function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

interface Props {
  projects: ProjectSummary[];
  loading: boolean;
  activeSessionId: string | null;
  onOpen: (sessionId: string) => void;
  onNewProject: () => void;
}

/* ── 작업 바 안쪽 ───────────────────────────────── */

const Wrap = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
`;

const Label = styled.span`
  flex: none;
  font-size: 12px;
  color: ${c.textSecondary};
  @media (max-width: 1100px) {
    display: none;
  }
`;

const Chips = styled.div`
  display: flex;
  gap: 2px;
  min-width: 0;
  overflow: hidden;
  @media (max-width: 1100px) {
    display: none;
  }
`;

/* 파일 목록처럼: 작은 실제 페이지 축소판 + 이름, 시간 두 줄 */
const Chip = styled.button<{ $active: boolean }>`
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 200px;
  height: 44px;
  padding: 0 10px 0 6px;
  background: ${({ $active }) => ($active ? '#EDF8FF' : 'transparent')};
  border: 1px solid ${({ $active }) => ($active ? '#BFE3F8' : 'transparent')};
  border-radius: 8px;
  text-align: left;
  color: ${c.textPrimary};
  cursor: pointer;
  transition: background-color ${theme.transitions.fast};
  .page {
    flex: none;
    display: block;
    width: 24px;
    height: 30px;
    color: ${c.textSecondary};
    pointer-events: none;
  }
  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
    line-height: 17px;
  }
  .date {
    color: ${c.textSecondary};
    font-size: 12px;
    line-height: 16px;
    font-variant-numeric: tabular-nums;
  }
  &:hover {
    background: ${({ $active }) => ($active ? '#EDF8FF' : '#F3F5F5')};
  }
  &:hover .name {
    color: ${c.textLinkHover};
  }
  &:focus-visible {
    outline: 2px solid #888c8c;
    outline-offset: 2px;
  }
`;

const PlainBtn = styled.button<{ $on?: boolean }>`
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  background: ${({ $on }) => ($on ? '#EDF8FF' : c.white)};
  border: 1px solid ${({ $on }) => ($on ? c.accent : c.buttonBorder)};
  border-radius: 100px;
  font-size: 13px;
  color: ${c.textPrimary};
  cursor: pointer;
  white-space: nowrap;
  &:hover {
    background: ${({ $on }) => ($on ? '#EDF8FF' : '#F7FAFA')};
  }
  &:focus-visible {
    outline: 2px solid #888c8c;
    outline-offset: 2px;
  }
  @media (max-width: ${theme.breakpoints.mobile}) {
    padding: 0 8px;
    .txt {
      display: none;
    }
  }
  svg.chev {
    transition: transform ${theme.transitions.fast};
    transform: rotate(${({ $on }) => ($on ? '180deg' : '0deg')});
  }
`;

/* ── 펼침 패널: 작업 바 전체 폭으로 내려온다 ──────────── */

const Panel = styled.div`
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  background: ${c.white};
  border-bottom: 1px solid ${c.borderGray};
  box-shadow: 0 8px 16px rgba(15, 17, 17, 0.12);
  animation: rp-in 140ms ease-out;
  @keyframes rp-in {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
`;

const PanelInner = styled.div`
  max-width: 1500px;
  margin: 0 auto;
  padding: 16px 18px 20px;
`;

const PanelHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
  h2 {
    margin: 0;
    font-size: 16px;
    line-height: 24px;
    font-weight: 700;
  }
  span.count {
    margin-left: 8px;
    font-size: 13px;
    font-weight: 400;
    color: ${c.textSecondary};
  }
`;

/** 99개가 넘으면 99+ */
const countLabel = (n: number) => (n > 99 ? '99+' : String(n));

const RowWrap = styled.div`
  position: relative;
`;

const Row = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 16px;
  overflow-x: auto;
  scroll-behavior: smooth;
  scroll-snap-type: x proximity;
  padding: 2px 2px 8px;
  scrollbar-width: thin;
`;

const Card = styled.button<{ $active: boolean }>`
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: flex-start;
  width: 164px;
  padding: 0;
  background: none;
  border: none;
  text-align: left;
  cursor: pointer;
  scroll-snap-align: start;
  &:focus-visible {
    outline: 2px solid #888c8c;
    outline-offset: 2px;
    border-radius: 8px;
  }
  &:hover .thumb {
    border-color: ${c.buttonBorder};
  }
  &:hover .name {
    color: ${c.textLinkHover};
    text-decoration: underline;
  }
  .thumb {
    position: relative;
    height: 212px;
    padding: 12px 12px 0;
    background: #f7f7f7;
    border: 1px solid ${({ $active }) => ($active ? c.accent : c.borderGray)};
    box-shadow: ${({ $active }) => ($active ? `inset 0 0 0 1px ${c.accent}` : 'none')};
    border-radius: 8px;
    overflow: hidden;
    transition: border-color ${theme.transitions.fast};
  }
  .sheet {
    height: 100%;
    background: #fff;
    box-shadow: 0 0 0 1px rgba(15, 17, 17, 0.08), 0 2px 6px rgba(15, 17, 17, 0.08);
    overflow: hidden;
  }
  .badge {
    position: absolute;
    top: 8px;
    left: 8px;
    padding: 0 6px;
    height: 20px;
    line-height: 20px;
    border-radius: 4px;
    background: ${c.accent};
    color: #fff;
    font-size: 11px;
    font-weight: 700;
  }
  .name {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    margin-top: 8px;
    font-size: 14px;
    line-height: 20px;
    color: ${c.textPrimary};
  }
  .meta {
    margin-top: 2px;
    font-size: 12px;
    line-height: 16px;
    color: ${c.textSecondary};
    font-variant-numeric: tabular-nums;
  }
`;

const NewCard = styled.button`
  flex: none;
  scroll-snap-align: start;
  width: 164px;
  height: 212px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: ${c.white};
  border: 1px dashed ${c.buttonBorder};
  border-radius: 8px;
  font-size: 14px;
  color: ${c.textPrimary};
  cursor: pointer;
  &:hover {
    background: #f7fafa;
  }
  &:focus-visible {
    outline: 2px solid #888c8c;
    outline-offset: 2px;
  }
`;

const Arrow = styled.button<{ $side: 'left' | 'right' }>`
  position: absolute;
  top: 78px;
  ${({ $side }) => ($side === 'left' ? 'left: -10px;' : 'right: -10px;')}
  width: 36px;
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${c.white};
  border: 1px solid ${c.borderGray};
  border-radius: 8px;
  box-shadow: 0 2px 5px rgba(15, 17, 17, 0.15);
  cursor: pointer;
  z-index: 1;
  &:hover {
    background: #f7fafa;
  }
`;

const Empty = styled.p`
  margin: 0;
  font-size: 14px;
  color: ${c.textSecondary};
`;

/** 작업 바 칩용 문서 아이콘. 26px 축소판은 내용이 뭉개져서 깔끔한 문서 모양으로 대신한다 */
function FileGlyph() {
  return (
    <svg className="page" viewBox="0 0 24 30" aria-hidden>
      <path d="M2.5 1.5h13l6 6v20a1 1 0 0 1-1 1h-18a1 1 0 0 1-1-1v-25a1 1 0 0 1 1-1z" fill="#fff" stroke="#A2A6A6" />
      <path d="M15.5 1.5v6h6" fill="#F0F2F2" stroke="#A2A6A6" strokeLinejoin="round" />
      <path d="M6 13h12M6 17h12M6 21h8" stroke="#C3C7C7" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** 엔진 문서는 실제 내용으로 축소판을 그리고, 예전 AI 문서는 빈 페이지 모양으로 대신한다 */
const Thumb = memo(function Thumb({ preview }: { preview: ProjectSummary['preview'] }) {
  const parts = useMemo(() => {
    if (!preview) return null;
    const tpl = getTemplate(preview.templateId);
    if (!tpl) return null;
    try {
      return renderHtmlParts(buildDoc(tpl, (preview.values ?? {}) as Values), { style: preview.style as StyleArg });
    } catch {
      return null;
    }
  }, [preview]);

  if (parts) return <DocSheet styles={parts.css} html={parts.html} variant="thumb" />;
  return (
    <div aria-hidden style={{ padding: '18px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ height: 6, width: '50%', margin: '0 auto 8px', background: '#C8CDD0', borderRadius: 1 }} />
      {[92, 80, 86, 70, 88, 60, 84, 76].map((w, i) => (
        <span key={i} style={{ height: 3, width: `${w}%`, background: '#E3E6E6', borderRadius: 1 }} />
      ))}
    </div>
  );
});

/**
 * 축소판은 문서를 통째로 조판해서 무겁다. 가로 줄에서 보일 때가 된 것만, 한 프레임에 하나씩 그린다.
 * 한 번 그린 것은 패널이 열려 있는 동안 그대로 둔다.
 */
const drawQueue: (() => void)[] = [];
let drawing = false;
function drawNext() {
  const job = drawQueue.shift();
  if (!job) {
    drawing = false;
    return;
  }
  job();
  requestAnimationFrame(() => setTimeout(drawNext, 0));
}
function enqueueDraw(job: () => void): () => void {
  drawQueue.push(job);
  if (!drawing) {
    drawing = true;
    requestAnimationFrame(() => setTimeout(drawNext, 0));
  }
  return () => {
    const i = drawQueue.indexOf(job);
    if (i >= 0) drawQueue.splice(i, 1);
  };
}

function LazyThumb({ preview }: { preview: ProjectSummary['preview'] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancel: (() => void) | undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        cancel?.();
        cancel = undefined;
        if (!entry.isIntersecting) return;
        cancel = enqueueDraw(() => {
          io.disconnect();
          setShow(true);
        });
      },
      { root: el.closest('[data-recent-row]'), rootMargin: '0px 360px' }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancel?.();
    };
  }, []);
  return (
    <div ref={ref} style={{ height: '100%' }}>
      {show && <Thumb preview={preview} />}
    </div>
  );
}

/** 작업 바 오른쪽: 최근 작업 칩 + 펼치면 축소판이 줄지어 나오는 패널. 모든 단계에서 보인다 */
export default function RecentProjects({ projects, loading, activeSessionId, onOpen, onNewProject }: Props) {
  const { t, lang } = useI18n();
  const label = (p: ProjectSummary) => projectLabel(p.reportType, p.title, lang);
  const when = (iso: string) => relativeTime(iso, now, t.recent);
  const [open, setOpen] = useState(false);
  const now = useNow();
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (wrapRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // 좌우 화살표는 넘칠 때만
  useEffect(() => {
    const row = rowRef.current;
    if (!open || !row) return;
    const update = () =>
      setEdge({ left: row.scrollLeft > 4, right: row.scrollLeft + row.clientWidth < row.scrollWidth - 4 });
    // 세로 휠을 가로 스크롤로 바꾼다(가로로 넘칠 때만)
    const onWheel = (e: WheelEvent) => {
      if (row.scrollWidth <= row.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      row.scrollBy({ left: e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY, behavior: 'instant' });
    };
    const ro = new ResizeObserver(update);
    ro.observe(row);
    row.addEventListener('scroll', update, { passive: true });
    row.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      row.removeEventListener('scroll', update);
      row.removeEventListener('wheel', onWheel);
      ro.disconnect();
    };
  }, [open, projects.length]);

  const scrollBy = (dir: 1 | -1) => {
    const row = rowRef.current;
    if (row) row.scrollLeft += dir * Math.max(row.clientWidth - 180, 180);
  };

  const top = projects.slice(0, 3);
  const pick = (id: string) => {
    setOpen(false);
    onOpen(id);
  };

  return (
    <>
      <Wrap ref={wrapRef} aria-label={t.recent.label}>
        {projects.length > 0 && <Label>{t.recent.label}</Label>}
        <Chips>
          {top.map((p) => (
            <Chip key={p.sessionId} type="button" $active={p.sessionId === activeSessionId} onClick={() => pick(p.sessionId)} title={t.catalog.open(label(p))}>
              <FileGlyph />
              <span className="text">
                <span className="name">{label(p)}</span>
                <span className="date">{when(p.updatedAt)}</span>
              </span>
            </Chip>
          ))}
        </Chips>
        {projects.length > 0 && (
          <PlainBtn type="button" $on={open} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="recent-panel" aria-label={t.recent.all(countLabel(projects.length))}>
            <Icon name="history" size={14} />
            <span className="txt">{t.recent.all(countLabel(projects.length))}</span>
            <Icon name="chevronDown" size={14} className="chev" />
          </PlainBtn>
        )}
        <PlainBtn type="button" onClick={onNewProject} aria-label={t.recent.newDoc}>
          <Icon name="plus" size={14} />
          <span className="txt">{t.recent.newDoc}</span>
        </PlainBtn>
      </Wrap>

      {open && (
        <Panel id="recent-panel" ref={panelRef} role="region" aria-label={t.recent.panel}>
          <PanelInner>
            <PanelHead>
              <h2>
                {t.recent.panel}<span className="count">{t.recent.count(countLabel(projects.length))}</span><span className="count">{t.recent.keep}</span>
              </h2>
              <PlainBtn type="button" onClick={() => setOpen(false)}>
                <Icon name="close" size={14} />
                {t.common.close}
              </PlainBtn>
            </PanelHead>
            {loading && projects.length === 0 ? (
              <Empty>{t.recent.loading}</Empty>
            ) : (
              <RowWrap>
                {edge.left && (
                  <Arrow type="button" $side="left" onClick={() => scrollBy(-1)} aria-label={t.recent.prev}>
                    <Icon name="chevronLeft" size={18} />
                  </Arrow>
                )}
                <Row ref={rowRef} data-recent-row>
                  <NewCard
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onNewProject();
                    }}
                  >
                    <Icon name="plus" size={20} />
                    {t.recent.newStart}
                  </NewCard>
                  {projects.map((p) => {
                    const active = p.sessionId === activeSessionId;
                    return (
                      <Card key={p.sessionId} type="button" $active={active} onClick={() => pick(p.sessionId)}>
                        <div className="thumb">
                          <div className="sheet">
                            <LazyThumb preview={p.preview ?? null} />
                          </div>
                          {active && <span className="badge">{t.recent.working}</span>}
                        </div>
                        <div className="name">{label(p)}</div>
                        <div className="meta">
                          {t.recent.versions(p.versionCount, when(p.updatedAt))}
                        </div>
                      </Card>
                    );
                  })}
                </Row>
                {edge.right && (
                  <Arrow type="button" $side="right" onClick={() => scrollBy(1)} aria-label={t.recent.next}>
                    <Icon name="chevronRight" size={18} />
                  </Arrow>
                )}
              </RowWrap>
            )}
          </PanelInner>
        </Panel>
      )}
    </>
  );
}
