'use client';

import styled from '@emotion/styled';
import { theme } from '@/styles/theme';

/**
 * 선택 가능한 항목(a-box + 라디오 선택 문법).
 * 선택되면 연한 살구 바탕과 테두리, 왼쪽 라디오가 청록으로 채워진다.
 */
interface CardProps {
  children: React.ReactNode;
  selected?: boolean;
  onClick?: () => void;
  hoverable?: boolean;
  disabled?: boolean;
  /** 왼쪽 라디오 표시 */
  radio?: boolean;
}

const c = theme.colors;

const StyledCard = styled.div<{
  $selected: boolean;
  $clickable: boolean;
  $hoverable: boolean;
  $disabled: boolean;
}>`
  display: flex;
  align-items: flex-start;
  gap: 12px;
  background: ${({ $selected, $disabled }) =>
    $disabled ? '#F7F8F8' : $selected ? c.selectedBg : c.white};
  border: 1px solid ${({ $selected }) => ($selected ? c.selectedBorder : c.borderGray)};
  border-radius: 8px;
  padding: 12px 16px;
  cursor: ${({ $clickable, $disabled }) =>
    $disabled ? 'not-allowed' : $clickable ? 'pointer' : 'default'};
  color: ${({ $disabled }) => ($disabled ? c.textMuted : 'inherit')};
  transition: background-color ${theme.transitions.fast}, border-color ${theme.transitions.fast};

  ${({ $hoverable, $selected, $disabled }) =>
    $hoverable && !$selected && !$disabled
      ? `&:hover { background: #F7FAFA; border-color: #BBBFBF; }`
      : ''}

  &:focus-visible {
    outline: none;
    border-color: ${c.accent};
    box-shadow: ${theme.shadows.focus};
  }
`;

const Radio = styled.span<{ $on: boolean }>`
  flex: none;
  margin-top: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1px solid ${({ $on }) => ($on ? c.accent : c.inputBorder)};
  background: ${c.white};
  box-shadow: ${({ $on }) => ($on ? `inset 0 0 0 4px ${c.accent}` : theme.shadows.inputInset)};
`;

const Body = styled.div`
  flex: 1;
  min-width: 0;
`;

export default function Card({
  children,
  selected = false,
  onClick,
  hoverable = true,
  disabled = false,
  radio = false,
}: CardProps) {
  const clickable = !!onClick && !disabled;
  return (
    <StyledCard
      $selected={selected}
      $clickable={clickable}
      $hoverable={hoverable && clickable}
      $disabled={disabled}
      onClick={disabled ? undefined : onClick}
      role={clickable ? (radio ? 'radio' : 'button') : undefined}
      aria-checked={clickable && radio ? selected : undefined}
      aria-disabled={disabled || undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
    >
      {radio && <Radio $on={selected} aria-hidden />}
      <Body>{children}</Body>
    </StyledCard>
  );
}
