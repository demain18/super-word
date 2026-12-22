'use client';

import type { ReactNode } from 'react';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';

/** 내비 바로 아래 붙는 작업 바: 왼쪽 단계, 오른쪽 최근 작업. 모든 단계에서 따라다닌다 */
export const WORKBAR_HEIGHT = 52;
/** 스크롤해도 위에 붙어 있는 높이(검색 줄 60 + 메뉴 줄 39 + 작업 바 + 선) */
const NAV_HEIGHT = 60 + 39;
export const STICKY_TOP = NAV_HEIGHT + WORKBAR_HEIGHT + 1;

const Bar = styled.div`
  position: sticky;
  top: ${NAV_HEIGHT}px;
  z-index: 900;
  background: ${theme.colors.white};
  border-bottom: 1px solid ${theme.colors.borderGray};
  box-shadow: 0 1px 3px rgba(15, 17, 17, 0.06);
`;

const Inner = styled.div`
  max-width: 1500px;
  height: ${WORKBAR_HEIGHT}px;
  margin: 0 auto;
  padding: 0 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
`;

export default function WorkBar({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <Bar>
      <Inner>
        {left}
        {right}
      </Inner>
    </Bar>
  );
}
