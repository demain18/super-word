'use client';

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Button from '@/components/common/Button';
import Icon from '@/components/ui/Icon';
import { Breadcrumb, Divider, TextLink } from '@/components/ui/amz';
import { TextArea } from '@/components/ui/form';
import DocSheet from '@/components/doc/DocSheet';
import CookieSettingsLink from '@/components/CookieSettingsLink';
import { STICKY_TOP } from '@/components/layout/WorkBar';
import Intro from './Intro';
import TemplateRequest from './TemplateRequest';
import { CATEGORIES, categoryLabel, searchTemplates, templatesOf, tplText } from '@/engine/templates';
import { useI18n } from '@/i18n/I18nProvider';
import { COUNTRIES, countryName, type Country } from '@/engine/regions';
import { buildDoc } from '@/engine/build';
import { renderHtmlParts } from '@/engine/render-html';
import type { CategoryId, TemplateDef } from '@/engine/types';

const c = theme.colors;

interface CatalogProps {
  query: string;
  category: CategoryId | 'all';
  onCategory: (cat: CategoryId | 'all') => void;
  onClearQuery: () => void;
  /** 휴대폰에서 목록 위에 나오는 검색창. 넓은 화면은 상단 바의 검색창을 쓴다 */
  onQuery: (query: string) => void;
  onOpen: (templateId: string) => void;
  /** 다른 나라 양식: 나라를 바꾸고 연다 */
  onOpenForeign: (templateId: string) => void;
  onCustomGenerate: (prompt: string) => Promise<boolean>;
  busy: boolean;
  /** 상단 바에서 고른 문서 기준 국가 */
  country: Country;
}

/* 페이지 전체가 스크롤되고, 필터만 옆에 붙어 따라온다 */
const Root = styled.div`
  display: flex;
  flex-direction: column;
`;

/* ── 휴대폰: 위 메뉴와 겹치는 것은 빼고 검색과 양식 목록을 먼저 보인다 ── */

const WideOnly = styled.div`
  @media (max-width: ${theme.breakpoints.tablet}) {
    display: none;
  }
`;

const PhoneSearch = styled.label`
  display: none;
  @media (max-width: ${theme.breakpoints.tablet}) {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 44px;
    margin-bottom: 12px;
    padding: 0 12px;
    border: 1px solid ${c.inputBorder};
    border-radius: 8px;
    background: ${c.white};
    color: ${c.textSecondary};
    &:focus-within {
      border-color: ${c.accent};
      box-shadow: ${theme.shadows.focus};
    }
    input {
      flex: 1;
      min-width: 0;
      border: 0;
      background: none;
      color: ${c.textPrimary};
    }
  }
`;

const Wrap = styled.div`
  display: grid;
  grid-template-columns: 232px minmax(0, 1fr);
  gap: 24px;
  @media (max-width: ${theme.breakpoints.tablet}) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const ListArea = styled.section`
  min-width: 0;
  padding-bottom: 80px;
  @media (max-width: ${theme.breakpoints.tablet}) {
    padding-bottom: 0;
  }
`;

const Legal = styled.nav`
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-top: 20px;
  padding-top: 12px;
  border-top: 1px solid ${c.borderGray};
  font-size: 12px;
  line-height: 16px;
  color: ${c.textSecondary};
  a {
    color: ${c.textSecondary};
    text-decoration: none;
  }
  a:hover {
    color: ${c.textLinkAlt};
    text-decoration: underline;
  }
`;

/* ── 왼쪽 필터 ─────────────────────────────────── */

const Side = styled.aside`
  align-self: start;
  position: sticky;
  top: ${STICKY_TOP + 12}px;
  padding: 0 4px 24px 0;
  @media (max-width: ${theme.breakpoints.tablet}) {
    position: static;
    /* 양식 목록 아래로 내린다 */
    order: 1;
    padding: 0 0 32px;
  }
  /* 낮은 화면에서는 따라오지 않고 페이지와 함께 넘어간다 */
  @media (max-height: 700px) {
    position: static;
  }
  font-size: 14px;
  line-height: 20px;
`;

const SideTitle = styled.h3`
  font-size: 14px;
  line-height: 20px;
  font-weight: 700;
  margin: 0 0 4px;
`;

const FilterList = styled.ul`
  list-style: none;
  margin: 0 0 16px;
  padding: 0;
`;

const FilterItem = styled.button<{ $active: boolean }>`
  display: flex;
  justify-content: space-between;
  width: 100%;
  padding: 3px 0;
  background: none;
  border: none;
  text-align: left;
  font-size: 14px;
  line-height: 20px;
  color: ${c.textPrimary};
  font-weight: ${({ $active }) => ($active ? 700 : 400)};
  cursor: pointer;
  &:hover span:first-of-type {
    color: ${c.textLinkAlt};
    text-decoration: underline;
  }
  span:last-of-type {
    color: ${c.textSecondary};
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }
  &:focus-visible {
    outline: 2px solid #888C8C;
    outline-offset: 2px;
  }
`;

const SideNote = styled.p`
  font-size: 12px;
  line-height: 16px;
  color: ${c.textSecondary};
  margin: 6px 0 10px;
`;

/* ── 결과 ─────────────────────────────────────── */

const ResultBar = styled.div<{ $plain: boolean }>`
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 0 0 10px;
  margin-bottom: 16px;
  border-bottom: 1px solid ${c.borderGray};
  font-size: 14px;
  line-height: 20px;
  color: ${c.textPrimary};
  b {
    color: #C45500;
    font-weight: 700;
  }
  /* 검색하지 않을 때는 메뉴와 같은 말이라 휴대폰에서 뺀다 */
  @media (max-width: ${theme.breakpoints.tablet}) {
    ${({ $plain }) => $plain && 'display: none;'}
    margin-bottom: 12px;
  }
`;

const ResultsTitle = styled.h2`
  font-size: 20px;
  line-height: 28px;
  font-weight: 700;
  margin: 0;
  scroll-margin-top: ${STICKY_TOP + 12}px;
  @media (max-width: ${theme.breakpoints.tablet}) {
    display: none;
  }
`;

const ResultsSub = styled.p`
  font-size: 14px;
  line-height: 20px;
  color: ${c.textSecondary};
  margin: 0 0 12px;
`;

/** 분야마다 은은한 바탕색과 표시 색 */
const CAT_TONE: Record<CategoryId, { bg: string; dot: string }> = {
  hr: { bg: '#EDF1F6', dot: '#4A6B8A' },
  org: { bg: '#F1EFF6', dot: '#6B5E8E' },
  ops: { bg: '#EDF4F0', dot: '#4F7A64' },
  biz: { bg: '#F6F1E9', dot: '#A0703A' },
  trade: { bg: '#EBF3F4', dot: '#2F7480' },
  report: { bg: '#F6EEEE', dot: '#9A5454' },
  work: { bg: '#F2F2EA', dot: '#76763F' },
};

const Section = styled.section`
  & + & {
    margin-top: 40px;
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    & + & {
      margin-top: 28px;
    }
  }
`;

const SectionHead = styled.div`
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 12px;
  padding-top: 16px;
  margin-bottom: 16px;
  border-top: 1px solid ${c.borderGray};
  h3 {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: 18px;
    line-height: 24px;
    font-weight: 700;
    color: ${c.textPrimary};
  }
  .n {
    font-size: 14px;
    font-weight: 400;
    color: ${c.textSecondary};
    font-variant-numeric: tabular-nums;
  }
  p {
    flex: 1;
    min-width: 200px;
    margin: 0;
    font-size: 14px;
    line-height: 20px;
    color: ${c.textSecondary};
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    justify-content: space-between;
    padding-top: 12px;
    margin-bottom: 12px;
    p {
      display: none;
    }
  }
`;

const Dot = styled.span<{ $c: string; $size?: number }>`
  flex: none;
  display: inline-block;
  width: ${({ $size }) => $size ?? 10}px;
  height: ${({ $size }) => $size ?? 10}px;
  border-radius: 3px;
  background: ${({ $c }) => $c};
`;

const Grid = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 32px 20px;
  @media (max-width: ${theme.breakpoints.tablet}) {
    grid-template-columns: repeat(auto-fill, minmax(136px, 1fr));
    gap: 20px 12px;
  }
`;

const Card = styled.li`
  display: flex;
  flex-direction: column;
  min-width: 0;
  &:hover .thumb-page {
    box-shadow: 0 0 0 1px rgba(15, 17, 17, 0.12), 0 6px 16px rgba(15, 17, 17, 0.16);
  }
`;

const ThumbButton = styled.button<{ $bg: string }>`
  position: relative;
  display: block;
  width: 100%;
  height: 260px;
  padding: 20px 32px 0;
  background: ${({ $bg }) => $bg};
  border: none;
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  &:focus-visible {
    outline: 2px solid #888c8c;
    outline-offset: 2px;
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    height: 168px;
    padding: 14px 16px 0;
  }
`;

const ThumbPage = styled.div`
  height: 100%;
  background: #ffffff;
  overflow: hidden;
  box-shadow: 0 0 0 1px rgba(15, 17, 17, 0.08), 0 2px 6px rgba(15, 17, 17, 0.1);
  transition: box-shadow ${theme.transitions.fast};
  pointer-events: none;
`;

/** 쪽수: 썸네일 오른쪽 아래에 작게 */
const PageCount = styled.span`
  position: absolute;
  right: 10px;
  bottom: 10px;
  height: 22px;
  padding: 0 8px;
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid ${c.borderGray};
  border-radius: 100px;
  font-size: 12px;
  line-height: 20px;
  color: ${c.textSecondary};
  font-variant-numeric: tabular-nums;
`;

const Tag = styled.span`
  position: absolute;
  top: 10px;
  right: 10px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  background: ${c.white};
  border: 1px solid ${c.borderGray};
  border-radius: 100px;
  font-size: 12px;
  line-height: 24px;
  font-weight: 700;
  color: ${c.textPrimary};
  box-shadow: 0 1px 2px rgba(15, 17, 17, 0.08);
  svg {
    color: ${c.textLink};
  }
  /* 좁은 카드에서는 저울 표시만. 뜻은 열었을 때 글로 다시 나온다 */
  @media (max-width: ${theme.breakpoints.tablet}) {
    top: 6px;
    right: 6px;
    padding: 0 6px;
    .txt {
      display: none;
    }
  }
`;

const CardBody = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 10px 2px 0;
  @media (max-width: ${theme.breakpoints.tablet}) {
    padding-top: 6px;
  }
`;

const CardTitle = styled.button`
  margin-top: 2px;
  padding: 0;
  background: none;
  border: none;
  text-align: left;
  font-size: 16px;
  line-height: 22px;
  font-weight: 700;
  color: ${c.textPrimary};
  cursor: pointer;
  &:hover {
    color: ${c.textLinkAlt};
    text-decoration: underline;
  }
  &:focus-visible {
    outline: 2px solid #888c8c;
    outline-offset: 2px;
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    font-size: 14px;
    line-height: 20px;
  }
`;

const Summary = styled.p`
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 20px;
  color: ${c.textSecondary};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  @media (max-width: ${theme.breakpoints.tablet}) {
    display: none;
  }
`;

const CardAction = styled.div`
  margin-top: auto;
  padding-top: 12px;
  > button {
    width: 100%;
  }
  /* 휴대폰에서는 카드 그림이나 이름을 누르면 열린다 */
  @media (max-width: ${theme.breakpoints.tablet}) {
    display: none;
  }
`;

/* 다른 나라 양식: 카드 대신 가벼운 줄 목록 */
const Foreign = styled.section`
  margin-top: 40px;
  padding-top: 16px;
  border-top: 1px solid ${c.borderGray};
  h3 {
    margin: 0;
    font-size: 18px;
    line-height: 24px;
    font-weight: 700;
    color: ${c.textPrimary};
  }
  > p {
    margin: 4px 0 12px;
    font-size: 14px;
    line-height: 20px;
    color: ${c.textSecondary};
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid ${c.borderGray};
    border-radius: 8px;
    overflow: hidden;
  }
  li + li {
    border-top: 1px solid ${c.borderGray};
  }
`;

const ForeignRow = styled.button`
  width: 100%;
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr) auto;
  align-items: center;
  gap: 16px;
  @media (max-width: ${theme.breakpoints.tablet}) {
    grid-template-columns: 48px minmax(0, 1fr);
    gap: 12px;
    .go {
      display: none;
    }
  }
  padding: 12px 16px;
  background: ${c.white};
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease-out;
  &:hover {
    background: #F7FAFA;
  }
  &:focus-visible {
    outline: 2px solid ${c.accent};
    outline-offset: -2px;
  }
  .country {
    font-size: 13px;
    line-height: 18px;
    color: ${c.textSecondary};
  }
  .name {
    display: block;
    font-size: 15px;
    line-height: 22px;
    font-weight: 700;
    color: ${c.textPrimary};
  }
  .sum {
    display: block;
    font-size: 13px;
    line-height: 18px;
    color: ${c.textSecondary};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .go {
    font-size: 13px;
    color: ${c.textLink};
    white-space: nowrap;
  }
`;

const Empty = styled.div`
  padding: 40px 0;
  text-align: center;
  color: ${c.textSecondary};
`;

/* ── 썸네일 ───────────────────────────────────── */

/** 카탈로그에는 빈 양식을 보인다. 채울 자리의 [이름]도 감춰 이미 쓴 문서처럼 보이지 않게 한다 */
const BLANK_CSS = '.ph{color:transparent}';

/** 빈 양식 기준 쪽 수. 카탈로그를 다시 열 때 또 세지 않게 모아 둔다 */
const PAGE_CACHE = new Map<string, number>();

const Thumb = memo(function Thumb({ tpl, onPages }: { tpl: TemplateDef; onPages: (id: string, n: number) => void }) {
  const parts = useMemo(() => renderHtmlParts(buildDoc(tpl, {})), [tpl]);
  const cached = PAGE_CACHE.has(tpl.id);
  return (
    <DocSheet
      styles={parts.css + BLANK_CSS}
      html={parts.html}
      variant="thumb"
      onPages={
        cached
          ? undefined
          : (n) => {
              PAGE_CACHE.set(tpl.id, n);
              onPages(tpl.id, n);
            }
      }
    />
  );
});

/** 왼쪽 분야 목록만 쉼표 대신 가운뎃점으로 묶는다(인사·노무) */
const dotted = (label: string) => label.replace(/, /g, '·').replace(/、/g, '・');

const SCROLL_STORE = 'sw_catalog_scroll';

/**
 * 목록과 작성 화면이 한 페이지라 브라우저가 목록의 스크롤 위치를 기억하지 못한다.
 * 같은 나라, 분야, 검색어로 돌아오면 마지막 위치로 되돌린다(세션 동안).
 */
function usePageScroll(key: string) {
  useLayoutEffect(() => {
    let target = 0;
    try {
      const saved = JSON.parse(sessionStorage.getItem(SCROLL_STORE) ?? 'null') as { key: string; top: number } | null;
      if (saved?.key === key) target = saved.top;
    } catch {
      /* 저장소를 못 쓰면 맨 위 */
    }
    window.scrollTo(0, target);
    if (!target) return;
    // 축소판이 늦게 그려져 높이가 모자라면 몇 프레임 더 시도한다
    let tries = 0;
    let raf = 0;
    const again = () => {
      if (window.scrollY >= target - 1 || tries++ > 30) return;
      window.scrollTo(0, target);
      raf = requestAnimationFrame(again);
    };
    raf = requestAnimationFrame(again);
    return () => cancelAnimationFrame(raf);
  }, [key]);
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        try {
          sessionStorage.setItem(SCROLL_STORE, JSON.stringify({ key, top: window.scrollY }));
        } catch {
          /* 무시 */
        }
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [key]);
}

export default function Catalog({ query: rawQuery, category, onCategory, onClearQuery, onQuery, onOpen, onOpenForeign, onCustomGenerate, busy, country }: CatalogProps) {
  const query = rawQuery.trim();
  const resultsRef = useRef<HTMLHeadingElement>(null);
  usePageScroll(`${country}|${category}|${query}`);
  const { t, lang } = useI18n();
  const [prompt, setPrompt] = useState('');
  const [pages, setPages] = useState<Record<string, number>>(() => Object.fromEntries(PAGE_CACHE));
  const handlePages = useCallback((id: string, n: number) => setPages((prev) => (prev[id] === n ? prev : { ...prev, [id]: n })), []);
  const all = useMemo(() => templatesOf(country), [country]);
  // 그 나라에 양식이 있는 분야만 보여 준다
  const cats = useMemo(() => CATEGORIES.filter((cat) => all.some((t) => t.category === cat.id)), [all]);
  const results = useMemo(() => searchTemplates(query, category, country, lang), [query, category, country, lang]);
  // 결과가 적으면 다른 나라 양식도 보여 준다(재직증명서를 미국에서 찾는 경우 등)
  const foreign = useMemo(() => {
    if (!query || results.length >= 4) return [];
    return COUNTRIES.filter((x) => x.ready && x.id !== country).flatMap((x) => searchTemplates(query, 'all', x.id, lang).map((tp) => ({ tp, country: x.id })));
  }, [query, results.length, country, lang]);
  // 전체 양식에서는 분야별로 묶어 보여 준다(분야 순서는 사이드바와 같다)
  const grouped = useMemo(() => {
    if (category !== 'all') return null;
    const out = CATEGORIES.map((cat) => [cat.id, results.filter((tp) => tp.category === cat.id)] as const).filter(([, list]) => list.length > 0);
    return out.length > 1 ? out : null;
  }, [category, results]);

  const renderCard = (tp: TemplateDef) => {
          const x = tplText(tp, lang);
          return (
            <Card key={tp.id}>
              <ThumbButton type="button" $bg={CAT_TONE[tp.category].bg} onClick={() => onOpen(tp.id)} aria-label={t.catalog.open(x.name)} tabIndex={-1}>
                <ThumbPage className="thumb-page">
                  <Thumb tpl={tp} onPages={handlePages} />
                </ThumbPage>
                {tp.risk === 'high' && (
                  <Tag title={t.catalog.review}>
                    <Icon name="scale" size={14} />
                    <span className="txt">{t.catalog.review}</span>
                  </Tag>
                )}
                {pages[tp.id] ? <PageCount title={t.catalog.pagesTitle}>{pages[tp.id]}p</PageCount> : null}
              </ThumbButton>
              <CardBody>
                <CardTitle type="button" onClick={() => onOpen(tp.id)}>
                  {x.name}
                </CardTitle>
                <Summary title={x.summary}>{x.summary}</Summary>
                <CardAction>
                  <Button variant="primary" size="sm" onClick={() => onOpen(tp.id)}>
                    {t.catalog.start}
                  </Button>
                </CardAction>
              </CardBody>
            </Card>
          );
  };
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of searchTemplates(query, 'all', country, lang)) m.set(x.category, (m.get(x.category) ?? 0) + 1);
    return m;
  }, [query, country, lang]);
  const totalForQuery = useMemo(() => searchTemplates(query, 'all', country, lang).length, [query, country, lang]);

  const heading = category === 'all' ? t.nav.allTemplates : categoryLabel(category, lang);

  const submitCustom = async () => {
    if (!prompt.trim() || busy) return;
    const ok = await onCustomGenerate(prompt.trim());
    if (ok) setPrompt('');
  };

  return (
    <Root>
      <PhoneSearch>
        <Icon name="search" size={18} />
        <input
          type="search"
          value={rawQuery}
          onChange={(e) => onQuery(e.target.value)}
          placeholder={t.nav.searchPlaceholder}
          aria-label={t.nav.searchLabel}
          enterKeyHint="search"
        />
      </PhoneSearch>
      <WideOnly style={{ marginBottom: 12, flex: 'none' }}>
        <Breadcrumb
          items={[
            { label: t.nav.allTemplates, onClick: category === 'all' && !query ? undefined : () => { onClearQuery(); onCategory('all'); } },
            ...(category !== 'all' ? [{ label: categoryLabel(category, lang), onClick: query ? onClearQuery : undefined }] : []),
            ...(query ? [{ label: `"${query}"` }] : []),
          ]}
        />
      </WideOnly>
      <ResultBar $plain={!query}>
        <span>
          {t.catalog.results(results.length)}
          {query ? (
            <>
              {' '}
              {t.catalog.searchPre}
              <b>&quot;{query}&quot;</b>
              {t.catalog.searchPost}
            </>
          ) : (
            <> {heading}</>
          )}
        </span>
        {query && (
          <TextLink type="button" onClick={onClearQuery}>
            {t.catalog.clearSearch}
          </TextLink>
        )}
      </ResultBar>
      <Wrap>
        <Side aria-label={t.catalog.filters}>
          <WideOnly>
          <SideTitle>{t.catalog.field}</SideTitle>
          <FilterList>
            <li>
              <FilterItem type="button" $active={category === 'all'} onClick={() => onCategory('all')}>
                <span>{t.nav.allTemplates}</span>
                <span>{totalForQuery}</span>
              </FilterItem>
            </li>
            {cats.map((cat) => (
              <li key={cat.id}>
                <FilterItem type="button" $active={category === cat.id} onClick={() => onCategory(cat.id)}>
                  <span>{dotted(categoryLabel(cat.id, lang))}</span>
                  <span>{counts.get(cat.id) ?? 0}</span>
                </FilterItem>
              </li>
            ))}
          </FilterList>
          </WideOnly>
          <Divider />
          <SideTitle>{t.catalog.customTitle}</SideTitle>
          <SideNote>{t.catalog.customNote}</SideNote>
          <TextArea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={t.catalog.customPlaceholder}
            aria-label={t.catalog.customLabel}
            disabled={busy}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submitCustom();
              }
            }}
          />
          <div style={{ margin: '8px 0 16px' }}>
            <Button variant="normal" size="sm" fullWidth onClick={submitCustom} disabled={!prompt.trim() || busy}>
              <Icon name="sparkle" size={14} />
              {t.catalog.customButton}
            </Button>
          </div>
          <Divider />
          <TemplateRequest country={country} />
          <Legal aria-label={t.catalog.legal}>
            <Link href="/templates">{t.catalog.allPages}</Link>
            <a href="/terms">{t.nav.terms}</a>
            <a href="/legal-notice">{t.nav.legalNotice}</a>
            <a href="/privacy">{t.nav.privacy}</a>
            <a href="/refund">{t.nav.refund}</a>
            <CookieSettingsLink label={t.cookie.settings} />
            <span>© 2026 SuperWord</span>
          </Legal>
        </Side>

        <ListArea aria-label={t.catalog.list}>
          {category === 'all' && !query && (
            <Intro
              country={country}
              count={all.length}
              onBrowse={() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            />
          )}
          <ResultsTitle ref={resultsRef}>{t.catalog.resultsTitle}</ResultsTitle>
          <ResultsSub>{t.catalog.resultsSub}</ResultsSub>
          {results.length === 0 ? (
            <Empty>
              <p>{t.catalog.empty}</p>
              <p style={{ marginTop: 8 }}>
                <TextLink type="button" onClick={() => { onClearQuery(); onCategory('all'); }}>
                  {t.catalog.showAll(all.length)}
                </TextLink>
              </p>
            </Empty>
          ) : (
            grouped ? (
              grouped.map(([cat, list]) => (
                <Section key={cat} aria-labelledby={`cat-${cat}`}>
                  <SectionHead>
                    <h3 id={`cat-${cat}`}>
                      <Dot $c={CAT_TONE[cat].dot} />
                      {categoryLabel(cat, lang)}
                      <span className="n">{list.length}</span>
                    </h3>
                    <p>{t.catalog.catDesc[cat]}</p>
                    <TextLink type="button" onClick={() => onCategory(cat)}>
                      {t.catalog.catAll}
                    </TextLink>
                  </SectionHead>
                  <Grid>{list.map(renderCard)}</Grid>
                </Section>
              ))
            ) : (
              <Grid>{results.map(renderCard)}</Grid>
            )
          )}
          {foreign.length > 0 && (
            <Foreign aria-labelledby="foreign-h">
              <h3 id="foreign-h">{t.catalog.foreignTitle}</h3>
              <p>{t.catalog.foreignNote}</p>
              <ul>
                {foreign.slice(0, 8).map(({ tp, country: cc }) => {
                  const x = tplText(tp, lang);
                  return (
                    <li key={tp.id}>
                      <ForeignRow type="button" onClick={() => onOpenForeign(tp.id)}>
                        <span className="country">{countryName(cc, lang)}</span>
                        <span>
                          <span className="name">{x.name}</span>
                          <span className="sum">{x.summary}</span>
                        </span>
                        <span className="go">{t.catalog.foreignGo(countryName(cc, lang))}</span>
                      </ForeignRow>
                    </li>
                  );
                })}
              </ul>
            </Foreign>
          )}
        </ListArea>
      </Wrap>
    </Root>
  );
}

