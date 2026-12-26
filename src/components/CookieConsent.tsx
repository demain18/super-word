'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import styled from '@emotion/styled';
import Button from '@/components/common/Button';
import { theme } from '@/styles/theme';
import { useI18n } from '@/i18n/I18nProvider';
import { ASKS_CONSENT, CONSENT_COOKIE, CONSENT_EVENT, CONSENT_MAX_AGE, applyConsent, pageView, type Consent } from '@/lib/analytics';

const c = theme.colors;

/* 화면을 가리지 않는 작은 카드. 아래 고정 줄이 있으면 그 위에 놓는다 */
const Card = styled.section`
  position: fixed;
  left: 16px;
  bottom: calc(var(--sw-actionbar, 0px) + 16px);
  z-index: 1500;
  width: min(280px, calc(100vw - 32px));
  padding: 12px;
  background: ${c.white};
  border: 1px solid ${c.borderGray};
  border-radius: 8px;
  box-shadow: ${theme.shadows.elevated};
  color: ${c.textPrimary};
  font-size: 12px;
  line-height: 18px;
  p {
    margin: 0 0 10px;
    word-break: keep-all;
  }
  a {
    color: ${c.textLink};
  }
  /* 휴대폰: 내용을 덜 가리게 한 줄로 눕힌다 */
  @media (max-width: ${theme.breakpoints.tablet}) {
    left: 8px;
    bottom: calc(var(--sw-actionbar, 0px) + 8px);
    width: calc(100vw - 16px);
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    line-height: 16px;
    p {
      flex: 1;
      margin: 0;
    }
  }
`;

/* 거부와 허용을 같은 크기, 같은 색으로 둔다 */
const Row = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  @media (max-width: ${theme.breakpoints.tablet}) {
    flex: none;
    gap: 6px;
  }
`;

export default function CookieConsent({ initial }: { initial: Consent | null }) {
  const { t, lang } = useI18n();
  const [consent, setConsent] = useState(initial);
  const [open, setOpen] = useState(ASKS_CONSENT && !initial);
  const pathname = usePathname();

  useEffect(() => applyConsent(consent), [consent]);
  // 첫 화면(/, /en, /ja)은 단계가 나뉘어 HomeClient가 직접 알린다
  useEffect(() => {
    if (!['/', '/en', '/ja'].includes(pathname)) pageView(pathname);
  }, [pathname]);
  useEffect(() => {
    const again = () => setOpen(true);
    window.addEventListener(CONSENT_EVENT, again);
    return () => window.removeEventListener(CONSENT_EVENT, again);
  }, []);

  if (!open) return null;
  const choose = (v: Consent) => {
    document.cookie = `${CONSENT_COOKIE}=${v}; path=/; max-age=${CONSENT_MAX_AGE}; samesite=lax`;
    setConsent(v);
    setOpen(false);
  };
  return (
    <Card aria-label={t.cookie.title} lang={lang}>
      <p>
        {t.cookie.body} <a href="/privacy#cookies">{t.cookie.more}</a>
      </p>
      <Row>
        <Button variant="normal" size="sm" fullWidth onClick={() => choose('denied')}>
          {t.cookie.deny}
        </Button>
        <Button variant="normal" size="sm" fullWidth onClick={() => choose('granted')}>
          {t.cookie.allow}
        </Button>
      </Row>
    </Card>
  );
}
