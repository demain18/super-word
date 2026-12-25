'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import styled from '@emotion/styled';
import { keyframes } from '@emotion/react';
import Modal from '@/components/ui/Modal';
import { theme } from '@/styles/theme';
import Button from '@/components/common/Button';
import Icon from '@/components/ui/Icon';
import ZoomView from '@/components/doc/ZoomView';
import { useI18n } from '@/i18n/I18nProvider';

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
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto;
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
    height: 46vh;
    min-height: 260px;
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
  white-space: nowrap;
  > span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  > span:last-of-type {
    flex: none;
  }
`;

const ViewerBody = styled.div`
  flex: 1;
  min-height: 0;
  overflow: auto;
  background: #E3E6E6;
`;

const ExpandBtn = styled.button`
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border: 1px solid ${c.borderGray};
  border-radius: 6px;
  background: ${c.white};
  font-size: 12px;
  color: ${c.textPrimary};
  cursor: pointer;
  &:hover {
    background: #F7FAFA;
  }
  &:focus-visible {
    outline: 2px solid #888c8c;
    outline-offset: 1px;
  }
`;

const BarRight = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 10px;
`;

const spin = keyframes`
  to { transform: rotate(360deg); }
`;

const Spinner = styled.span`
  flex: none;
  display: inline-block;
  width: 12px;
  height: 12px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  opacity: 0.7;
  animation: ${spin} 0.8s linear infinite;
  @media (prefers-reduced-motion: reduce) {
    animation-duration: 2.4s;
  }
`;

const SaveWrap = styled.span<{ $tone: 'muted' | 'error' }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: ${({ $tone }) => ($tone === 'error' ? '#B12704' : 'inherit')};
`;

/** 자동 저장 상태: 저장 중이면 도는 표시 */
export function SaveStatus({ state, text }: { state: 'saving' | 'saved' | 'error' | 'none'; text: string }) {
  return (
    <SaveWrap $tone={state === 'error' ? 'error' : 'muted'} role="status" aria-live="polite">
      {state === 'saving' && <Spinner aria-hidden />}
      {state === 'saved' && <Icon name="check" size={13} />}
      {text}
    </SaveWrap>
  );
}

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
  big,
  statusRight,
}: {
  children: ReactNode;
  status: ReactNode;
  versions?: AltVersion[];
  activeKey?: string | null;
  onSelectVersion?: (key: string) => void;
  overlay?: ReactNode;
  /** 크게 보기 모달에 띄울 내용(받은 배율로 그린다). 있으면 머리띠에 크게 보기 버튼이 생긴다 */
  big?: { title: string; content: (scale: number) => ReactNode };
  /** 머리띠 오른쪽(크게 보기 버튼 앞)에 둘 상태 */
  statusRight?: ReactNode;
}) {
  const { t } = useI18n();
  const [bigOpen, setBigOpen] = useState(false);
  return (
    <LeftCol>
      {versions.length > 0 && (
        <AltStrip aria-label={t.detail.versionsLabel}>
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
        <ViewerBar>
          {status}
          {(big || statusRight) && (
            <BarRight>
              {statusRight}
              {big && (
                <ExpandBtn type="button" onClick={() => setBigOpen(true)}>
                  <Icon name="expand" size={13} />
                  {t.detail.bigView}
                </ExpandBtn>
              )}
            </BarRight>
          )}
        </ViewerBar>
        <ViewerBody>{children}</ViewerBody>
        {overlay}
      </Viewer>
      {big && (
        <Modal open={bigOpen} title={big.title} onClose={() => setBigOpen(false)} width={1080}>
          <ZoomView>{big.content}</ZoomView>
        </Modal>
      )}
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
    gap: 6px;
    min-height: 0;
    padding: 8px 14px 10px;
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
  @media (max-width: ${theme.breakpoints.tablet}) {
    display: none;
  }
`;

const BarStatus = styled.div<{ $tone: 'success' | 'warning' | 'error' | 'neutral' }>`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  line-height: 26px;
  font-weight: 700;
  color: ${({ $tone }) => ($tone === 'success' ? c.success : $tone === 'warning' ? c.warning : $tone === 'error' ? c.error : c.textPrimary)};
  > span:first-of-type {
    flex: none;
  }
  @media (max-width: 1100px) {
    flex-wrap: wrap;
    row-gap: 0;
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    font-size: 14px;
    line-height: 20px;
    gap: 0 6px;
  }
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
  @media (max-width: ${theme.breakpoints.tablet}) {
    font-size: 12px;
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

const BarSide = styled.div`
  display: flex;
  align-items: center;
  gap: 20px;
  flex: none;
  @media (max-width: ${theme.breakpoints.tablet}) {
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
  }
`;

const ConsentLabel = styled.label<{ $warn: boolean; $later: boolean }>`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 400px;
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid ${({ $warn }) => ($warn ? c.error : 'transparent')};
  font-size: 12px;
  line-height: 16px;
  color: ${c.textSecondary};
  cursor: pointer;
  word-break: keep-all;
  input {
    flex: none;
    width: 18px;
    height: 18px;
    margin: 0;
    accent-color: ${c.accent};
    cursor: pointer;
  }
  strong {
    display: block;
    color: ${c.error};
  }
  a {
    color: ${c.textLink};
    text-decoration: underline;
    white-space: nowrap;
  }
  @media (max-width: 1280px) {
    width: 340px;
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    width: auto;
    padding: 4px 6px;
    /* 필수 칸이 남았으면 아직 받을 수 없으니, 다 채운 뒤에 보인다 */
    ${({ $later }) => $later && 'display: none;'}
  }
`;

/** 받기 전에 꼭 체크해야 하는 동의. warn이면 체크하지 않고 눌렀다는 표시를 한다 */
export interface BarConsent {
  checked: boolean;
  warn: boolean;
  onChange: (checked: boolean) => void;
}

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
  consent,
}: {
  /** 문서 이름 등 맥락 한 줄 */
  title?: string;
  status: string;
  tone?: 'success' | 'warning' | 'error' | 'neutral';
  note?: ReactNode;
  actions: BarAction[];
  consent?: BarConsent;
}) {
  const { t } = useI18n();
  const barRef = useRef<HTMLDivElement>(null);
  // 앱 틀(Shell)이 이 높이만큼 줄어들어 고정 줄이 내용을 가리지 않는다
  useEffect(() => {
    const root = document.documentElement;
    const bar = barRef.current;
    if (!bar) return;
    // 좁은 화면에서는 동의 문구가 여러 줄이 되므로 실제 높이를 잰다
    const sync = () => root.style.setProperty('--sw-actionbar', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(bar);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--sw-actionbar');
    };
  }, []);

  return (
    <>
      <Bar ref={barRef} role="region" aria-label={t.detail.downloadRegion}>
        <BarInner>
          <BarInfo>
            {title && <BarTitle>{title}</BarTitle>}
            <BarStatus $tone={tone}>
              {tone === 'success' && <Icon name="success" size={18} />}
              {(tone === 'warning' || tone === 'error') && <Icon name="alert" size={18} />}
              <span>{status}</span>
              {note && <BarNote>{note}</BarNote>}
            </BarStatus>
          </BarInfo>
          <BarSide>
            {consent && (
              <ConsentLabel $warn={consent.warn} $later={tone === 'warning' && !consent.warn}>
                <input type="checkbox" id="download-consent" checked={consent.checked} aria-describedby={consent.warn ? 'download-consent-need' : undefined} onChange={(e) => consent.onChange(e.target.checked)} />
                <span>
                  {consent.warn && (
                    <strong id="download-consent-need" role="alert">
                      {t.detail.consentNeeded}
                    </strong>
                  )}
                  {t.detail.consent}{' '}
                  <a href="/legal-notice" target="_blank" rel="noopener">
                    {t.detail.consentMore}
                  </a>
                </span>
              </ConsentLabel>
            )}
          <BarButtons>
            {actions.map((a) => (
              <Button key={a.label} variant={a.tone ?? 'buy'} size="lg" onClick={a.onClick} disabled={a.disabled}>
                {a.icon && <Icon name={a.icon} size={16} />}
                {a.label}
              </Button>
            ))}
          </BarButtons>
          </BarSide>
        </BarInner>
      </Bar>
    </>
  );
}

/** 이용권 안내 한 줄 */
export function CreditNote({ loggedIn, credits }: { loggedIn: boolean; credits: number | null }) {
  const { t } = useI18n();
  return loggedIn ? (
    <>
      {t.detail.costPre}
      <b>{credits === null ? '…' : t.credits(credits)}</b>
    </>
  ) : (
    <>{t.detail.costGuest}</>
  );
}

