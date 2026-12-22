'use client';

import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import GoogleIcon from '@/components/common/GoogleIcon';
import { useI18n } from '@/i18n/I18nProvider';
import Modal, { ModalBody } from '@/components/ui/Modal';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onGoogle: () => void;
}

const Desc = styled.p`
  font-size: 14px;
  line-height: 20px;
  color: ${theme.colors.textPrimary};
  margin-bottom: 20px;
`;

// Google 브랜드 가이드의 밝은 버튼
const GoogleButton = styled.button`
  width: 100%;
  height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  background: #FFFFFF;
  color: #1F1F1F;
  border: 1px solid #747775;
  border-radius: 100px;
  font-size: 14px;
  font-weight: 500;
  transition: background-color ${theme.transitions.fast};
  &:hover {
    background: #F2F2F2;
  }
  &:focus-visible {
    outline: none;
    box-shadow: ${theme.shadows.focus};
  }
`;

const Hint = styled.p`
  margin-top: 12px;
  font-size: 12px;
  color: ${theme.colors.textSecondary};
  text-align: center;
`;

const Later = styled.button`
  display: block;
  margin: 16px auto 0;
  background: transparent;
  color: ${theme.colors.textLink};
  font-size: 13px;
  &:hover {
    color: ${theme.colors.textLinkHover};
    text-decoration: underline;
  }
`;

export default function AuthModal({ open, onClose, onGoogle }: AuthModalProps) {
  const { t } = useI18n();
  return (
    <Modal open={open} title={t.auth.title} onClose={onClose} width={400}>
      <ModalBody>
        <Desc>{t.auth.body}</Desc>
        <GoogleButton type="button" onClick={onGoogle}>
          <GoogleIcon size={18} />
          {t.nav.signIn}
        </GoogleButton>
        <Hint>{t.auth.hint}</Hint>
        <Later type="button" onClick={onClose}>
          {t.auth.later}
        </Later>
      </ModalBody>
    </Modal>
  );
}
