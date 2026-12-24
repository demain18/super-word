'use client';

import { useRouter } from 'next/navigation';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import { useI18n } from '@/i18n/I18nProvider';
import Icon from '@/components/ui/Icon';

const Btn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: transparent;
  padding: 0;
  font-size: 13px;
  color: ${theme.colors.textLink};
  &:hover {
    color: ${theme.colors.textLinkHover};
    text-decoration: underline;
  }
`;

/** 브라우저 히스토리 기준 한 페이지 뒤로 이동하는 링크. */
export default function BackButton() {
  const router = useRouter();
  const { t } = useI18n();
  return (
    <Btn type="button" onClick={() => router.back()}>
      <Icon name="chevronLeft" size={14} />
      {t.common.back}
    </Btn>
  );
}
