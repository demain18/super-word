'use client';

import styled from '@emotion/styled';
import { theme, focusStyle } from '@/styles/theme';
import Icon from '@/components/ui/Icon';

const c = theme.colors;

/** 패널 제목 (a-size-medium-plus 굵게) */
export const PanelTitle = styled.h2`
  font-size: 21px;
  line-height: 28px;
  font-weight: 700;
  color: ${c.textPrimary};
`;

export const PanelSubtitle = styled.p`
  margin-top: 4px;
  font-size: 14px;
  line-height: 20px;
  color: ${c.textSecondary};
`;

/** 회색 띠 안의 보조 입력 구역 */
export const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  background: ${c.backgroundLight};
  border: 1px solid ${c.divider};
  border-radius: 8px;
`;

export const FieldLabel = styled.label`
  font-size: 14px;
  font-weight: 700;
  color: ${c.textPrimary};
`;

export const FieldHint = styled.div`
  font-size: 12px;
  line-height: 16px;
  color: ${c.textSecondary};
`;

const inputBase = `
  width: 100%;
  min-width: 0;
  border: 1px solid ${c.inputBorder};
  border-radius: 8px;
  font-size: 14px;
  line-height: 20px;
  color: ${c.textPrimary};
  background: ${c.white};
  &::placeholder { color: ${c.textMuted}; }
  &:focus { ${focusStyle} }
  &:read-only { background: #F7F8F8; }
`;

/** a-input-text */
export const TextInput = styled.input`
  ${inputBase}
  height: 32px;
  padding: 0 11px;
`;

export const TextArea = styled.textarea`
  ${inputBase}
  padding: 5px 11px;
  resize: vertical;
`;

/** 하단 주요 동작 묶음 */
export const ActionArea = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 16px;
  border-top: 1px solid ${c.divider};
`;

const BackBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-bottom: 8px;
  background: none;
  padding: 0;
  font-size: 13px;
  color: ${c.textLink};
  &:hover:not(:disabled) {
    color: ${c.textLinkHover};
    text-decoration: underline;
  }
  &:disabled {
    color: ${c.textMuted};
    cursor: not-allowed;
  }
`;

/** 이전 단계 링크 (a-link-normal + 왼쪽 꺾쇠) */
export function BackLink({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <BackBtn type="button" onClick={onClick} disabled={disabled}>
      <Icon name="chevronLeft" size={14} />
      {children}
    </BackBtn>
  );
}
