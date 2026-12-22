'use client';

import { useI18n } from '@/i18n/I18nProvider';
import { useEffect, useState } from 'react';
import styled from '@emotion/styled';
import { keyframes } from '@emotion/react';
import { theme } from '@/styles/theme';
import Icon from '@/components/ui/Icon';

const enter = keyframes`
  from { transform: translate(-50%, -8px); opacity: 0; }
  to { transform: translate(-50%, 0); opacity: 1; }
`;
const leave = keyframes`
  from { opacity: 1; }
  to { opacity: 0; }
`;

const Wrap = styled.div<{ $closing: boolean }>`
  position: fixed;
  top: 112px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 3000;
  animation: ${({ $closing }) => ($closing ? leave : enter)} 150ms ease-out both;
`;

// a-alert 정보형: 흰 바탕, 왼쪽 청록 띠, 아이콘
const Box = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 320px;
  max-width: min(92vw, 520px);
  padding: 12px 12px 12px 16px;
  background: ${theme.colors.white};
  border: 1px solid ${theme.colors.accent};
  border-radius: 8px;
  box-shadow: inset 4px 0 0 ${theme.colors.accent}, ${theme.shadows.elevated};
  color: ${theme.colors.textPrimary};
  font-size: 14px;
  line-height: 20px;
`;

const IconWrap = styled.span`
  color: ${theme.colors.accent};
  padding-top: 2px;
`;

const Msg = styled.span`
  flex: 1;
`;

const CloseBtn = styled.button`
  flex: none;
  display: flex;
  background: none;
  color: ${theme.colors.textSecondary};
  padding: 2px;
  border-radius: 4px;
  &:hover {
    color: ${theme.colors.textPrimary};
    background: #F0F2F2;
  }
`;

interface Props {
  message: string;
  onClose: () => void;
}

export default function Toast({ message, onClose }: Props) {
  const { t } = useI18n();
  const [closing, setClosing] = useState(false);

  // 새 메시지 → 다시 보이기 + 자동 닫힘 타이머
  useEffect(() => {
    setClosing(false);
    const hold = setTimeout(() => setClosing(true), 1800);
    return () => clearTimeout(hold);
  }, [message]);

  // 닫히기 시작하면(자동/수동) 애니메이션 끝난 뒤 제거
  useEffect(() => {
    if (!closing) return;
    const done = setTimeout(onClose, 160);
    return () => clearTimeout(done);
  }, [closing, onClose]);

  return (
    <Wrap role="status" aria-live="polite" $closing={closing}>
      <Box>
        <IconWrap>
          <Icon name="info" />
        </IconWrap>
        <Msg>{message}</Msg>
        <CloseBtn type="button" onClick={() => setClosing(true)} aria-label={t.common.close}>
          <Icon name="close" />
        </CloseBtn>
      </Box>
    </Wrap>
  );
}
