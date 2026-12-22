'use client';

import { useI18n } from '@/i18n/I18nProvider';
import styled from '@emotion/styled';
import { keyframes } from '@emotion/react';
import { theme } from '@/styles/theme';

interface LoadingOverlayProps {
  message?: string;
}

const spin = keyframes`
  to { transform: rotate(360deg); }
`;

// 진행 막대: 앞쪽은 빠르게, 뒤로 갈수록 느리게 차오르다 95%에서 멈춘다
const fill = keyframes`
  0% { transform: scaleX(0); }
  20% { transform: scaleX(0.3); }
  50% { transform: scaleX(0.6); }
  80% { transform: scaleX(0.82); }
  100% { transform: scaleX(0.95); }
`;

const Overlay = styled.div`
  position: absolute;
  inset: 0;
  background: rgba(255, 255, 255, 0.88);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10;
`;

const Box = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  width: 260px;
`;

const Spinner = styled.div`
  width: 28px;
  height: 28px;
  border: 3px solid ${theme.colors.borderGray};
  border-top-color: ${theme.colors.accent};
  border-radius: 50%;
  animation: ${spin} 0.8s linear infinite;
`;

const Message = styled.div`
  font-size: 14px;
  color: ${theme.colors.textPrimary};
  text-align: center;
`;

const Meter = styled.div`
  width: 100%;
  height: 8px;
  background: #F0F2F2;
  border: 1px solid ${theme.colors.borderGray};
  border-radius: 4px;
  overflow: hidden;
`;

const MeterFill = styled.div`
  height: 100%;
  background: ${theme.colors.buy};
  transform-origin: left;
  animation: ${fill} 15s ease-out forwards;
`;

export default function LoadingOverlay({ message }: LoadingOverlayProps) {
  const { t } = useI18n();
  message = message || t.loading.default;
  return (
    <Overlay role="status" aria-live="polite">
      <Box>
        <Spinner aria-hidden />
        <Message>{message}</Message>
        <Meter aria-hidden>
          <MeterFill />
        </Meter>
      </Box>
    </Overlay>
  );
}
