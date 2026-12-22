'use client';

import { useEffect, useState, type ReactNode } from 'react';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Button from '@/components/common/Button';
import Icon from '@/components/ui/Icon';
import { TextArea } from '@/components/ui/form';

const c = theme.colors;

/* ── 2단 레이아웃: 넓은 미리보기 + 옵션과 받기 동작 ── */

export const DetailGrid = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 56fr) minmax(380px, 44fr);
  grid-template-rows: minmax(0, 1fr);
  gap: 32px;
  align-items: stretch;
  padding-bottom: 12px;
  @media (max-width: 1100px) {
    grid-template-columns: minmax(0, 1fr) minmax(340px, 1fr);
    gap: 24px;
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    grid-template-columns: 1fr;
  }
`;

/* 오른쪽 열: 화면 높이 안에서 혼자 스크롤한다 */
export const CenterCol = styled.div`
  min-width: 0;
  min-height: 0;
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  padding: 0 6px 24px 2px;
  scrollbar-gutter: stable;
  @media (max-width: ${theme.breakpoints.tablet}) {
    height: auto;
    overflow: visible;
  }
`;

export const Section = styled.section`
  margin-bottom: 22px;
`;

/* ── 왼쪽: 미리보기 + 버전 띠 (#imageBlock, #altImages) ── */

const LeftCol = styled.div`
  display: flex;
  gap: 8px;
  height: 100%;
  min-height: 0;
  @media (max-width: ${theme.breakpoints.tablet}) {
    height: 70vh;
  }
`;

const AltStrip = styled.ul`
  flex: none;
  width: 44px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-y: auto;
`;

const AltItem = styled.button<{ $active: boolean }>`
  width: 40px;
  height: 52px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  background: ${c.white};
  border: 1px solid ${({ $active }) => ($active ? '#E77600' : c.borderGray)};
  border-radius: 8px;
  box-shadow: ${({ $active }) => ($active ? '0 0 3px 2px rgba(228, 121, 17, 0.5)' : 'none')};
  color: ${c.textPrimary};
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  &:hover {
    border-color: #E77600;
  }
  &:focus-visible {
    outline: 2px solid #888C8C;
    outline-offset: 2px;
  }
`;

const Viewer = styled.div`
  position: relative;
  flex: 1;
  min-width: 0;
  border: 1px solid ${c.borderGray};
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
`;

const ViewerBar = styled.div`
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 36px;
  padding: 0 12px;
  border-bottom: 1px solid ${c.borderGray};
  background: ${c.backgroundLight};
  font-size: 12px;
  color: ${c.textSecondary};
`;

const ViewerBody = styled.div`
  flex: 1;
  min-height: 0;
  overflow: auto;
  background: #E3E6E6;
`;

export interface AltVersion {
  key: string;
  label: string;
  title?: string;
}

export function PreviewColumn({
  children,
  status,
  versions = [],
  activeKey,
  onSelectVersion,
  overlay,
}: {
  children: ReactNode;
  status: ReactNode;
  versions?: AltVersion[];
  activeKey?: string | null;
  onSelectVersion?: (key: string) => void;
  overlay?: ReactNode;
}) {
  return (
    <LeftCol>
      {versions.length > 0 && (
        <AltStrip aria-label="저장된 버전">
          {versions.map((v) => (
            <li key={v.key}>
              <AltItem
                type="button"
                $active={v.key === activeKey}
                onClick={() => onSelectVersion?.(v.key)}
                title={v.title ?? v.label}
                aria-pressed={v.key === activeKey}
              >
                <Icon name="document" size={14} />
                {v.label}
              </AltItem>
            </li>
          ))}
        </AltStrip>
      )}
      <Viewer>
        <ViewerBar>{status}</ViewerBar>
        <ViewerBody>{children}</ViewerBody>
        {overlay}
      </Viewer>
    </LeftCol>
  );
}

/* ── 받기 동작 줄: 오른쪽 열 아래에 붙어 스크롤해도 보인다 ── */

const BAR_HEIGHT = 76;

/** 화면 맨 아래에 붙어 따라다니는 받기 줄 */
const Bar = styled.div`
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 950;
  background: ${c.white};
  border-top: 1px solid ${c.borderGray};
  box-shadow: 0 -4px 16px rgba(15, 17, 17, 0.1);
`;

const BarInner = styled.div`
  max-width: 1500px;
  min-height: ${BAR_HEIGHT}px;
  margin: 0 auto;
  padding: 12px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  @media (max-width: ${theme.breakpoints.tablet}) {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }
`;

const BarInfo = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const BarTitle = styled.div`
  font-size: 13px;
  line-height: 18px;
  color: ${c.textSecondary};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const BarStatus = styled.div<{ $tone: 'success' | 'warning' | 'error' | 'neutral' }>`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  line-height: 26px;
  font-weight: 700;
  color: ${({ $tone }) => ($tone === 'success' ? c.success : $tone === 'warning' ? c.warning : $tone === 'error' ? c.error : c.textPrimary)};
`;

const BarNote = styled.span`
  font-size: 13px;
  line-height: 18px;
  font-weight: 400;
  color: ${c.textSecondary};
  font-variant-numeric: tabular-nums;
  b {
    color: ${c.textPrimary};
  }
`;

const BarButtons = styled.div`
  display: flex;
  gap: 10px;
  flex: none;
  > button {
    min-width: 168px;
    min-height: 44px;
    font-size: 15px;
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    > button {
      flex: 1;
      min-width: 0;
    }
  }
`;

export interface BarAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  icon?: Parameters<typeof Icon>[0]['name'];
  tone?: 'buy' | 'primary' | 'normal';
}

export function ActionBar({
  title,
  status,
  tone = 'neutral',
  note,
  actions,
}: {
  /** 문서 이름 등 맥락 한 줄 */
  title?: string;
  status: string;
  tone?: 'success' | 'warning' | 'error' | 'neutral';
  note?: ReactNode;
  actions: BarAction[];
}) {
  // 앱 틀(Shell)이 이 높이만큼 줄어들어 고정 줄이 내용을 가리지 않는다
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--sw-actionbar', `${BAR_HEIGHT + 1}px`);
    return () => {
      root.style.removeProperty('--sw-actionbar');
    };
  }, []);

  return (
    <>
      <Bar role="region" aria-label="문서 받기">
        <BarInner>
          <BarInfo>
            {title && <BarTitle>{title}</BarTitle>}
            <BarStatus $tone={tone}>
              {tone === 'success' && <Icon name="success" size={18} />}
              {(tone === 'warning' || tone === 'error') && <Icon name="alert" size={18} />}
              {status}
              {note && <BarNote>{note}</BarNote>}
            </BarStatus>
          </BarInfo>
          <BarButtons>
            {actions.map((a) => (
              <Button key={a.label} variant={a.tone ?? 'buy'} size="lg" onClick={a.onClick} disabled={a.disabled}>
                {a.icon && <Icon name={a.icon} size={16} />}
                {a.label}
              </Button>
            ))}
          </BarButtons>
        </BarInner>
      </Bar>
    </>
  );
}

/** 이용권 안내 한 줄 */
export function CreditNote({ loggedIn, credits }: { loggedIn: boolean; credits: number | null }) {
  return loggedIn ? (
    <>
      받을 때 이용권 1장, 보유 <b>{credits ?? '…'}장</b>
    </>
  ) : (
    <>받을 때 Google 로그인과 이용권 1장 필요</>
  );
}

/* ── AI로 한 번에 채우기 ─────────────────────────── */

const FillBox = styled.div`
  padding: 14px 18px;
  background: ${c.backgroundLight};
  border: 1px solid ${c.borderGray};
  border-radius: 8px;
`;

export function AiFill({ busy, onSubmit, lastMessage }: { busy: boolean; onSubmit: (text: string) => Promise<boolean>; lastMessage?: string | null }) {
  const [text, setText] = useState('');
  const submit = async () => {
    if (!text.trim() || busy) return;
    if (await onSubmit(text.trim())) setText('');
  };
  return (
    <FillBox>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 14, marginBottom: 4 }}>
        <Icon name="sparkle" size={14} />
        말로 한 번에 채우기
      </div>
      <div style={{ fontSize: 12, lineHeight: '16px', color: c.textSecondary, marginBottom: 8 }}>
        메모나 메일을 붙여 넣으면 AI가 알맞은 칸에 나눠 넣습니다. 금액 계산과 형식은 엔진 담당.
      </div>
      <TextArea
        rows={3}
        value={text}
        disabled={busy}
        onChange={(e) => setText(e.target.value)}
        placeholder="예: 한빛디자인에 홈페이지 디자인 10페이지 페이지당 18만원, 퍼블리싱 10페이지 12만원으로 오늘 날짜 견적"
        aria-label="채울 내용"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void submit();
          }
        }}
      />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
        <span style={{ fontSize: 12, color: c.textSecondary }}>{busy ? '칸 채우는 중' : lastMessage ?? 'Ctrl + Enter로 보내기'}</span>
        <Button variant="normal" size="sm" onClick={submit} disabled={!text.trim() || busy}>
          칸 채우기
        </Button>
      </div>
    </FillBox>
  );
}

