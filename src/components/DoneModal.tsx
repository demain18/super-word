'use client';

import styled from '@emotion/styled';
import { keyframes } from '@emotion/react';
import { theme } from '@/styles/theme';
import Button from '@/components/common/Button';
import { useI18n } from '@/i18n/I18nProvider';
import Icon from '@/components/ui/Icon';
import Modal, { ModalBody, ModalFooter } from '@/components/ui/Modal';

/**
 * 결제와 다운로드 결과 모달. 충전 → 자동 차감 → 다운로드가 한 창에서 이어진다.
 * 충전만 했으면 충전 줄만, 바로 받았으면 다운로드 줄만 보인다.
 */

export interface DoneState {
  charged?: { added: number; total: number };
  download?:
    | { status: 'busy' }
    | { status: 'done'; consumed: boolean; remaining: number | null; filename: string; url: string }
    | { status: 'error'; message: string };
}

const c = theme.colors;

const spin = keyframes`to { transform: rotate(360deg); }`;
/** 완료 표시: 원이 튀어나오고 체크가 그려진다 */
const pop = keyframes`
  0% { transform: scale(0.4); opacity: 0; }
  60% { transform: scale(1.12); opacity: 1; }
  100% { transform: scale(1); }
`;
const draw = keyframes`to { stroke-dashoffset: 0; }`;
/** 차감: 이전 수에 줄이 그어지고, 새 수가 올라오고, -1이 떠오른다 */
const strike = keyframes`to { transform: scaleX(1); }`;
const rise = keyframes`
  from { transform: translateY(6px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
`;
const floatOut = keyframes`
  0% { transform: translateY(4px); opacity: 0; }
  25% { transform: translateY(0); opacity: 1; }
  100% { transform: translateY(-14px); opacity: 0; }
`;

const Check = styled.svg`
  path {
    stroke-dasharray: 24;
    stroke-dashoffset: 24;
    animation: ${draw} 320ms 180ms ease-out forwards;
  }
  @media (prefers-reduced-motion: reduce) {
    path {
      animation: none;
      stroke-dashoffset: 0;
    }
  }
`;

/** 결제 완료: 초록 원이 튀어나오고, 체크가 그려지면서 고리가 한 번 퍼진다 */
const ring = keyframes`
  from { transform: scale(1); opacity: 0.55; }
  to { transform: scale(1.75); opacity: 0; }
`;
const Paid = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 16px 0 12px;
  text-align: center;
  .big {
    position: relative;
    width: 72px;
    height: 72px;
    margin-bottom: 18px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: ${c.white};
    background: ${c.success};
    animation: ${pop} 420ms ease-out both;
  }
  .big::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    border: 3px solid ${c.success};
    opacity: 0;
    animation: ${ring} 700ms 420ms ease-out;
  }
  .big path {
    stroke-dasharray: 24;
    stroke-dashoffset: 24;
    animation: ${draw} 380ms 300ms ease-out forwards;
  }
  strong {
    font-size: 20px;
    line-height: 28px;
    font-weight: 700;
    color: ${c.textPrimary};
    animation: ${rise} 280ms 480ms ease-out both;
  }
  p {
    margin: 4px 0 0;
    font-size: 14px;
    line-height: 20px;
    color: ${c.textSecondary};
    font-variant-numeric: tabular-nums;
    animation: ${rise} 280ms 560ms ease-out both;
  }
  b {
    color: ${c.textPrimary};
  }
  @media (prefers-reduced-motion: reduce) {
    .big,
    .big::after,
    .big path,
    strong,
    p {
      animation: none;
    }
    .big path {
      stroke-dashoffset: 0;
    }
  }
`;

/** 이용권 n장 → n-1장 */
const Tally = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  font-size: 15px;
  line-height: 22px;
  font-variant-numeric: tabular-nums;
  .before {
    position: relative;
    color: ${c.textSecondary};
    &::after {
      content: '';
      position: absolute;
      left: -2px;
      right: -2px;
      top: 50%;
      height: 1.5px;
      background: ${c.textSecondary};
      transform: scaleX(0);
      transform-origin: left;
      animation: ${strike} 260ms 520ms ease-out forwards;
    }
  }
  .arrow {
    color: ${c.textSecondary};
    display: flex;
  }
  .after {
    position: relative;
    font-weight: 700;
    color: ${c.textPrimary};
    opacity: 0;
    animation: ${rise} 280ms 760ms ease-out forwards;
  }
  .minus {
    position: absolute;
    right: -26px;
    top: -6px;
    font-size: 13px;
    font-weight: 700;
    color: ${c.error};
    opacity: 0;
    animation: ${floatOut} 1100ms 760ms ease-out forwards;
  }
  @media (prefers-reduced-motion: reduce) {
    .before::after {
      animation: none;
      transform: scaleX(1);
    }
    .after {
      animation: none;
      opacity: 1;
    }
    .minus {
      display: none;
    }
  }
`;

const Steps = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const Step = styled.li<{ $tone: 'done' | 'busy' | 'error' }>`
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
  padding: 14px 16px;
  border: 1px solid ${({ $tone }) => ($tone === 'error' ? c.error : c.borderGray)};
  border-radius: 8px;
  background: ${({ $tone }) => ($tone === 'done' ? '#F3FAF6' : c.white)};
  .mark {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: ${c.white};
    background: ${({ $tone }) => ($tone === 'done' ? c.success : $tone === 'error' ? c.error : c.borderGray)};
  }
  .mark.pop {
    animation: ${pop} 360ms ease-out both;
  }
  @media (prefers-reduced-motion: reduce) {
    .mark.pop {
      animation: none;
    }
  }
  .spinner {
    width: 20px;
    height: 20px;
    border: 2px solid ${c.white};
    border-top-color: transparent;
    border-radius: 50%;
    animation: ${spin} 800ms linear infinite;
  }
  strong {
    display: block;
    font-size: 16px;
    line-height: 24px;
    font-weight: 700;
    color: ${c.textPrimary};
  }
  p {
    margin: 2px 0 0;
    font-size: 14px;
    line-height: 20px;
    color: ${c.textSecondary};
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  b {
    color: ${c.textPrimary};
  }
`;

const Hint = styled.p`
  margin: 14px 0 0;
  font-size: 12px;
  line-height: 18px;
  color: ${c.textSecondary};
`;

interface Props {
  state: DoneState | null;
  onClose: () => void;
  /** 받은 파일을 다시 내려받기 */
  onRedownload?: (url: string, filename: string) => void;
  /** 충전만 한 경우의 다음 행동(예: 문서 만들러 가기) */
  extraAction?: { label: string; onClick: () => void };
}

export default function DoneModal({ state, onClose, onRedownload, extraAction }: Props) {
  const { t } = useI18n();
  if (!state) return null;
  const d = t.done;
  const { charged, download } = state;
  const title =
    download?.status === 'done'
      ? d.got
      : download?.status === 'busy'
        ? charged
          ? d.chargedDownloading
          : d.preparing
        : download?.status === 'error'
          ? d.failed
          : d.charged;
  const busy = download?.status === 'busy';

  return (
    <Modal open title={title} onClose={busy ? () => undefined : onClose} width={460}>
      <ModalBody>
        {charged && (
          <Paid role="status">
            <span className="big">
              <svg width={42} height={42} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            <strong>{d.added(charged.added)}</strong>
            <p>
              {d.have}
              <b>{t.credits(charged.total)}</b>
              {download ? d.thenDownload : d.validYear}
            </p>
          </Paid>
        )}
        <Steps>
          {download?.status === 'busy' && (
            <Step $tone="busy" aria-live="polite">
              <span className="mark">
                <span className="spinner" />
              </span>
              <div>
                <strong>{d.making}</strong>
                <p>{d.wait}</p>
              </div>
            </Step>
          )}
          {download?.status === 'done' && (
            <Step $tone="done" aria-live="polite">
              <span className="mark pop">
                <Check width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </Check>
              </span>
              <div>
                <strong>{download.consumed ? d.used : d.notCharged}</strong>
                {download.consumed && download.remaining !== null ? (
                  <Tally aria-label={`${d.remaining}${t.credits(download.remaining)}`}>
                    <span className="before">{t.credits(download.remaining + 1)}</span>
                    <span className="arrow">
                      <Icon name="chevronRight" size={14} />
                    </span>
                    <span className="after">
                      {t.credits(download.remaining)}
                      <span className="minus">-1</span>
                    </span>
                  </Tally>
                ) : (
                  download.remaining !== null && (
                    <p>
                      {d.remaining}
                      <b>{t.credits(download.remaining)}</b>
                    </p>
                  )
                )}
                <p>{download.filename}</p>
              </div>
            </Step>
          )}
          {download?.status === 'error' && (
            <Step $tone="error" role="alert">
              <span className="mark">
                <Icon name="alert" size={18} strokeWidth={2.25} />
              </span>
              <div>
                <strong>{d.downloadFailed}</strong>
                <p>{download.message}</p>
              </div>
            </Step>
          )}
        </Steps>
        {download?.status === 'done' && (
          <Hint>{d.hint}</Hint>
        )}
      </ModalBody>
      <ModalFooter>
        <span>{busy ? d.dontClose : ''}</span>
        <div style={{ display: 'flex', gap: 8 }}>
          {download?.status === 'done' && onRedownload && (
            <Button variant="normal" onClick={() => onRedownload(download.url, download.filename)}>
              {d.again}
            </Button>
          )}
          {!download && extraAction && (
            <Button variant="normal" onClick={extraAction.onClick}>
              {extraAction.label}
            </Button>
          )}
          <Button variant="primary" onClick={onClose} disabled={busy}>
            {t.common.ok}
          </Button>
        </div>
      </ModalFooter>
    </Modal>
  );
}
