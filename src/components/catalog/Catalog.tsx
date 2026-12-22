'use client';

import { memo, useMemo, useState } from 'react';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Button from '@/components/common/Button';
import Icon from '@/components/ui/Icon';
import { Breadcrumb, Divider, TextLink } from '@/components/ui/amz';
import { TextArea } from '@/components/ui/form';
import DocSheet from '@/components/doc/DocSheet';
import { CATEGORIES, TEMPLATES, categoryLabel, searchTemplates } from '@/engine/templates';
import { buildDoc } from '@/engine/build';
import { renderHtmlParts } from '@/engine/render-html';
import type { CategoryId, TemplateDef } from '@/engine/types';
import { SAMPLE_VALUES } from '@/engine/samples';

const c = theme.colors;

interface CatalogProps {
  query: string;
  category: CategoryId | 'all';
  onCategory: (cat: CategoryId | 'all') => void;
  onClearQuery: () => void;
  onOpen: (templateId: string) => void;
  onCustomGenerate: (prompt: string) => Promise<boolean>;
  busy: boolean;
}

/* 화면 높이를 채우고, 필터와 목록이 각자 안에서 스크롤한다 */
const Root = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
`;

const Wrap = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 232px minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  gap: 24px;
  @media (max-width: ${theme.breakpoints.tablet}) {
    grid-template-columns: 1fr;
  }
`;

const ListArea = styled.section`
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0 6px 32px 0;
  scrollbar-gutter: stable;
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
  min-height: 0;
  overflow-y: auto;
  padding-bottom: 24px;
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

const ResultBar = styled.div`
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
`;

const ResultsTitle = styled.h2`
  font-size: 20px;
  line-height: 28px;
  font-weight: 700;
  margin: 0;
`;

const ResultsSub = styled.p`
  font-size: 14px;
  line-height: 20px;
  color: ${c.textSecondary};
  margin: 0 0 12px;
`;

const Grid = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 32px 20px;
`;

const Card = styled.li`
  display: flex;
  flex-direction: column;
  min-width: 0;
  &:hover .thumb-page {
    box-shadow: 0 0 0 1px rgba(15, 17, 17, 0.12), 0 6px 16px rgba(15, 17, 17, 0.16);
  }
`;

const ThumbButton = styled.button`
  position: relative;
  display: block;
  width: 100%;
  height: 260px;
  padding: 20px 32px 0;
  background: #f3f4f4;
  border: none;
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  &:focus-visible {
    outline: 2px solid #888c8c;
    outline-offset: 2px;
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
`;

const CardBody = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 10px 2px 0;
`;

const Meta = styled.div`
  font-size: 12px;
  line-height: 16px;
  color: ${c.textSecondary};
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
`;

const Summary = styled.p`
  margin: 6px 0 0;
  min-height: 40px;
  font-size: 13px;
  line-height: 20px;
  color: ${c.textSecondary};
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const CardAction = styled.div`
  margin-top: auto;
  padding-top: 12px;
  > button {
    width: 100%;
  }
`;

const Empty = styled.div`
  padding: 40px 0;
  text-align: center;
  color: ${c.textSecondary};
`;

/* ── 썸네일 ───────────────────────────────────── */

const Thumb = memo(function Thumb({ tpl }: { tpl: TemplateDef }) {
  const parts = useMemo(() => renderHtmlParts(buildDoc(tpl, SAMPLE_VALUES[tpl.id] ?? {})), [tpl]);
  return <DocSheet styles={parts.css} html={parts.html} variant="thumb" />;
});

export default function Catalog({ query, category, onCategory, onClearQuery, onOpen, onCustomGenerate, busy }: CatalogProps) {
  const [prompt, setPrompt] = useState('');
  const results = useMemo(() => searchTemplates(query, category), [query, category]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of searchTemplates(query, 'all')) m.set(t.category, (m.get(t.category) ?? 0) + 1);
    return m;
  }, [query]);
  const totalForQuery = useMemo(() => searchTemplates(query, 'all').length, [query]);

  const heading = category === 'all' ? '전체 양식' : categoryLabel(category);

  const submitCustom = async () => {
    if (!prompt.trim() || busy) return;
    const ok = await onCustomGenerate(prompt.trim());
    if (ok) setPrompt('');
  };

  return (
    <Root>
      <div style={{ marginBottom: 12, flex: 'none' }}>
        <Breadcrumb
          items={[
            { label: '전체 양식', onClick: category === 'all' && !query ? undefined : () => { onClearQuery(); onCategory('all'); } },
            ...(category !== 'all' ? [{ label: categoryLabel(category), onClick: query ? onClearQuery : undefined }] : []),
            ...(query ? [{ label: `"${query}"` }] : []),
          ]}
        />
      </div>
      <ResultBar>
        <span>
          {results.length}개 양식
          {query ? (
            <>
              {' '}
              <b>&quot;{query}&quot;</b> 검색 결과
            </>
          ) : (
            <> {heading}</>
          )}
        </span>
        {query && (
          <TextLink type="button" onClick={onClearQuery}>
            검색어 지우기
          </TextLink>
        )}
      </ResultBar>
      <Wrap>
        <Side aria-label="필터">
          <SideTitle>분야</SideTitle>
          <FilterList>
            <li>
              <FilterItem type="button" $active={category === 'all'} onClick={() => onCategory('all')}>
                <span>전체 양식</span>
                <span>{totalForQuery}</span>
              </FilterItem>
            </li>
            {CATEGORIES.map((cat) => (
              <li key={cat.id}>
                <FilterItem type="button" $active={category === cat.id} onClick={() => onCategory(cat.id)}>
                  <span>{cat.label}</span>
                  <span>{counts.get(cat.id) ?? 0}</span>
                </FilterItem>
              </li>
            ))}
          </FilterList>
          <Divider />
          <SideTitle>원하는 양식이 없나요</SideTitle>
          <SideNote>어떤 문서인지 적으면 AI가 새 양식을 만들어 줍니다. 목록에 있는 양식은 AI 없이 바로 열려요.</SideNote>
          <TextArea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="예: 동아리 회비 정산서"
            aria-label="만들 양식 설명"
            disabled={busy}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submitCustom();
              }
            }}
          />
          <div style={{ marginTop: 8 }}>
            <Button variant="normal" size="sm" fullWidth onClick={submitCustom} disabled={!prompt.trim() || busy}>
              <Icon name="sparkle" size={14} />
              AI로 양식 만들기
            </Button>
          </div>
          <Legal aria-label="약관">
            <a href="/terms">이용약관</a>
            <a href="/privacy">개인정보처리방침</a>
            <a href="/refund">환불 정책</a>
            <span>© 2026 SuperWord</span>
          </Legal>
        </Side>

        <ListArea aria-label="양식 목록">
          <ResultsTitle>결과</ResultsTitle>
          <ResultsSub>미리보기와 입력은 무료. 워드 파일로 받을 때만 이용권 1장이 듭니다.</ResultsSub>
          {results.length === 0 ? (
            <Empty>
              <p>검색 결과가 없습니다. 다른 검색어를 쓰거나 왼쪽에서 AI로 만들어 보세요.</p>
              <p style={{ marginTop: 8 }}>
                <TextLink type="button" onClick={() => { onClearQuery(); onCategory('all'); }}>
                  전체 양식 {TEMPLATES.length}개 보기
                </TextLink>
              </p>
            </Empty>
          ) : (
            <Grid>
              {results.map((t) => (
                <Card key={t.id}>
                  <ThumbButton type="button" onClick={() => onOpen(t.id)} aria-label={`${t.name} 열기`} tabIndex={-1}>
                    <ThumbPage className="thumb-page">
                      <Thumb tpl={t} />
                    </ThumbPage>
                    {t.risk === 'high' && (
                      <Tag>
                        <Icon name="scale" size={14} />
                        전문가 검토 권장
                      </Tag>
                    )}
                  </ThumbButton>
                  <CardBody>
                    <Meta>{categoryLabel(t.category)}</Meta>
                    <CardTitle type="button" onClick={() => onOpen(t.id)}>
                      {t.name}
                    </CardTitle>
                    <Summary>{t.summary}</Summary>
                    <CardAction>
                      <Button variant="primary" size="sm" onClick={() => onOpen(t.id)}>
                        이 양식으로 시작
                      </Button>
                    </CardAction>
                  </CardBody>
                </Card>
              ))}
            </Grid>
          )}
        </ListArea>
      </Wrap>
    </Root>
  );
}

