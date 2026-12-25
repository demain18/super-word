'use client';

import styled from '@emotion/styled';
import { keyframes } from '@emotion/react';

const spin = keyframes`
  to { transform: rotate(360deg); }
`;

/** 글 옆에 붙는 작은 회전 표시. 색은 글자색을 따른다 */
const Spinner = styled.span<{ $size?: number }>`
  flex: none;
  display: inline-block;
  width: ${({ $size = 12 }) => $size}px;
  height: ${({ $size = 12 }) => $size}px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  opacity: 0.7;
  animation: ${spin} 0.8s linear infinite;
  @media (prefers-reduced-motion: reduce) {
    animation-duration: 2.4s;
  }
`;

export default Spinner;
