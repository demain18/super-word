'use client';

import { useI18n } from '@/i18n/I18nProvider';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import styled from '@emotion/styled';
import { keyframes } from '@emotion/react';
import { theme } from '@/styles/theme';
import Icon from '@/components/ui/Icon';

/** a-popover 모달: 회색 머리띠 + 제목 + 닫기, 흰 본문, 선택적 하단 띠. */

const fade = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(15, 17, 17, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  padding: 16px;
  animation: ${fade} 120ms ease-out both;
`;

const Dialog = styled.div<{ $width: number }>`
  width: 100%;
  max-width: ${({ $width }) => $width}px;
  max-height: calc(100vh - 32px);
  display: flex;
  flex-direction: column;
  background: ${theme.colors.white};
  border: 1px solid #BBBFBF;
  border-radius: 8px;
  box-shadow: ${theme.shadows.popover};
  overflow: hidden;
`;

const Header = styled.div`
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 48px;
  padding: 0 8px 0 24px;
  background: ${theme.colors.boxHeader};
  border-bottom: 1px solid ${theme.colors.divider};
`;

const Title = styled.h2`
  font-size: 16px;
  line-height: 24px;
  font-weight: 700;
  color: ${theme.colors.textPrimary};
`;

const Close = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 4px;
  background: transparent;
  color: ${theme.colors.textSecondary};
  &:hover {
    color: ${theme.colors.textPrimary};
    background: #E3E6E6;
  }
  &:focus-visible {
    outline: none;
    box-shadow: ${theme.shadows.focus};
  }
`;

export const ModalBody = styled.div`
  padding: 20px 24px 24px;
  overflow-y: auto;
`;

export const ModalFooter = styled.div`
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 24px;
  border-top: 1px solid ${theme.colors.divider};
  background: ${theme.colors.backgroundLight};
  font-size: 12px;
  color: ${theme.colors.textSecondary};
`;

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  width?: number;
  children: React.ReactNode;
}

export default function Modal({ open, title, onClose, width = 420, children }: ModalProps) {
  const { t } = useI18n();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // 떠 있는 동안 뒤 페이지는 스크롤되지 않는다
  useEffect(() => {
    if (!open) return;
    const el = document.documentElement;
    const before = el.style.overflow;
    el.style.overflow = 'hidden';
    return () => {
      el.style.overflow = before;
    };
  }, [open]);

  if (!open) return null;

  // 붙어 다니는 칸(sticky) 안에서 열려도 다른 내용에 가리지 않게 body에 바로 그린다
  return createPortal(
    <Overlay onClick={onClose}>
      <Dialog
        $width={width}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <Header>
          <Title>{title}</Title>
          <Close type="button" onClick={onClose} aria-label={t.common.close}>
            <Icon name="close" />
          </Close>
        </Header>
        {children}
      </Dialog>
    </Overlay>,
    document.body
  );
}
