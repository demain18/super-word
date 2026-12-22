'use client';

import styled from '@emotion/styled';
import { theme } from '@/styles/theme';

/**
 * a-button 문법.
 * primary: 노랑 알약, 다음 단계로 진행
 * buy: 주황 알약, 즉시 실행(다운로드, 결제)
 * normal: 흰 바탕 보조 버튼
 * link: 텍스트 링크 모양
 * cta / secondary / ghost 는 예전 이름 호환용 별칭.
 */
type ButtonVariant = 'primary' | 'buy' | 'normal' | 'link' | 'cta' | 'secondary' | 'ghost';
type Canonical = 'primary' | 'buy' | 'normal' | 'link';

const ALIAS: Record<ButtonVariant, Canonical> = {
  primary: 'primary',
  cta: 'primary',
  buy: 'buy',
  secondary: 'buy',
  normal: 'normal',
  ghost: 'normal',
  link: 'link',
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  fullWidth?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const c = theme.colors;

const variantStyles: Record<Canonical, string> = {
  primary: `
    background: ${c.primary};
    border: 1px solid ${c.primaryBorder};
    border-radius: 100px;
    box-shadow: ${theme.shadows.button};
    &:hover:not(:disabled) { background: ${c.primaryHover}; border-color: ${c.primaryHover}; }
    &:active:not(:disabled) { background: ${c.primaryActive}; border-color: ${c.primaryActive}; }
  `,
  buy: `
    background: ${c.buy};
    border: 1px solid ${c.buyBorder};
    border-radius: 100px;
    box-shadow: ${theme.shadows.button};
    &:hover:not(:disabled) { background: ${c.buyHover}; border-color: ${c.buyHover}; }
    &:active:not(:disabled) { background: ${c.buyActive}; border-color: ${c.buyActive}; }
  `,
  normal: `
    background: ${c.white};
    border: 1px solid ${c.buttonBorder};
    border-radius: 100px;
    &:hover:not(:disabled) { background: #F7FAFA; }
    &:active:not(:disabled) { background: ${c.pressedBg}; border-color: ${c.pressedBorder}; }
  `,
  link: `
    background: transparent;
    border: 1px solid transparent;
    color: ${c.textLink};
    padding-left: 0 !important;
    padding-right: 0 !important;
    min-width: 0 !important;
    &:hover:not(:disabled) { color: ${c.textLinkHover}; text-decoration: underline; }
  `,
};

const sizeStyles = {
  sm: `min-height: 29px; padding: 0 12px; font-size: 13px;`,
  md: `min-height: 32px; padding: 0 16px; font-size: 14px;`,
  lg: `min-height: 40px; padding: 0 20px; font-size: 14px;`,
};

const StyledButton = styled.button<{
  $variant: Canonical;
  $fullWidth: boolean;
  $size: 'sm' | 'md' | 'lg';
}>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: ${({ $fullWidth }) => ($fullWidth ? '100%' : 'auto')};
  font-weight: 400;
  line-height: 1.3;
  color: ${c.textPrimary};
  cursor: pointer;
  white-space: nowrap;
  transition: background-color ${theme.transitions.fast}, border-color ${theme.transitions.fast};

  &:focus-visible {
    outline: 2px solid #888C8C;
    outline-offset: 2px;
  }

  &:disabled {
    background: ${c.offset};
    border-color: ${c.borderGray};
    color: ${c.textSecondary};
    box-shadow: none;
    cursor: not-allowed;
  }

  ${({ $size }) => sizeStyles[$size]}
  ${({ $variant }) => variantStyles[$variant]}
`;

export default function Button({
  variant = 'primary',
  fullWidth = false,
  size = 'md',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <StyledButton
      type={type}
      $variant={ALIAS[variant]}
      $fullWidth={fullWidth}
      $size={size}
      {...props}
    >
      {children}
    </StyledButton>
  );
}
