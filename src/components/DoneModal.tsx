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
        <Steps>
          {charged && (
            <Step $tone="done">
              <span className="mark">
                <Icon name="check" size={20} strokeWidth={2.5} />
              </span>
              <div>
                <strong>{d.added(charged.added)}</strong>
                <p>
                  {d.have}
                  <b>{t.credits(charged.total)}</b>
                  {download ? d.thenDownload : d.validYear}
                </p>
              </div>
            </Step>
          )}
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
              <span className="mark">
                <Icon name="download" size={18} strokeWidth={2.25} />
              </span>
              <div>
                <strong>{download.consumed ? d.used : d.notCharged}</strong>
                <p>
                  {download.remaining !== null && (
                    <>
                      {d.remaining}
                      <b>{t.credits(download.remaining)}</b>
                      <br />
                    </>
                  )}
                  {download.filename}
                </p>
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
