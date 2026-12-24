import Link from 'next/link';
import { COMPANY_INFO, isFilled } from '@/lib/company-info';
import { MESSAGES, type Lang } from '@/i18n/messages';
import CookieSettingsLink from '@/components/CookieSettingsLink';

/**
 * 사업자정보 + 정책 링크 푸터.
 *
 * 결제대행사/카드사 심사 요건상 메인·결제 페이지 등에 사업자정보가 상시 노출되어야 한다.
 * 훅/emotion을 쓰지 않아 서버 컴포넌트(약관·환불·개인정보)와 클라이언트 컴포넌트(결제 페이지)
 * 양쪽에서 그대로 사용할 수 있다.
 */
const wrap: React.CSSProperties = {
  background: '#232F3E',
  color: '#DDDDDD',
  fontSize: 12,
  lineHeight: '20px',
};

const inner: React.CSSProperties = {
  maxWidth: 1000,
  margin: '0 auto',
  padding: '32px 24px',
};

const linkRow: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 24,
  marginBottom: 16,
};

const linkStyle: React.CSSProperties = {
  color: '#FFFFFF',
  textDecoration: 'none',
  fontSize: 13,
};

const bizGrid: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  rowGap: 0,
  columnGap: 16,
};

const PAID_BY: Record<Lang, string> = {
  ko: '결제는 Paddle이 판매 대행사(Merchant of Record)로 처리합니다.',
  en: 'Payments are processed by Paddle, our Merchant of Record.',
  ja: '決済は、販売代行会社(Merchant of Record)のPaddleが処理します。',
};

const item = (label: string, value: string) =>
  isFilled(value) && (
    <span>
      <span style={{ color: '#AAB7B8' }}>{label}</span>{' '}
      <span>{value}</span>
    </span>
  );

export default function SiteFooter({ lang }: { lang: Lang }) {
  const t = MESSAGES[lang].nav;
  const name = lang === 'ko' ? COMPANY_INFO.name : COMPANY_INFO.nameEn;
  return (
    <footer style={wrap}>
      <div style={inner}>
        <div style={linkRow}>
          <Link href="/point" style={linkStyle}>{t.passes}</Link>
          <Link href="/terms" style={linkStyle}>{t.terms}</Link>
          <Link href="/legal-notice" style={linkStyle}>{t.legalNotice}</Link>
          <Link href="/privacy" style={linkStyle}>{t.privacy}</Link>
          <Link href="/refund" style={linkStyle}>{t.refund}</Link>
          <CookieSettingsLink label={MESSAGES[lang].cookie.settings} style={linkStyle} />
        </div>

        <div style={{ fontWeight: 700, color: '#FFFFFF', marginBottom: 4 }}>{lang === 'ko' ? `${name}(${COMPANY_INFO.nameEn})` : name}</div>
        <div style={bizGrid}>
          {item(t.biz.ceo, COMPANY_INFO.ceo)}
          {item(t.biz.bizNo, COMPANY_INFO.bizRegNo)}
        </div>
        <div style={bizGrid}>{item(t.biz.address, lang === 'ko' ? COMPANY_INFO.address : COMPANY_INFO.addressEn)}</div>
        <div style={bizGrid}>
          {item(t.biz.phone, COMPANY_INFO.phone)}
          {item(t.biz.email, COMPANY_INFO.email)}
        </div>

        <div style={{ marginTop: 16, color: '#AAB7B8' }}>
          © {name}. {PAID_BY[lang]}
        </div>
      </div>
    </footer>
  );
}
