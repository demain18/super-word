import Link from 'next/link';
import { COMPANY_INFO } from '@/lib/company-info';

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

const item = (label: string, value: string) => (
  <span>
    <span style={{ color: '#AAB7B8' }}>{label}</span>{' '}
    <span>{value}</span>
  </span>
);

export default function SiteFooter() {
  return (
    <footer style={wrap}>
      <div style={inner}>
        <div style={linkRow}>
          <Link href="/terms" style={linkStyle}>이용약관</Link>
          <Link href="/privacy" style={linkStyle}>개인정보처리방침</Link>
          <Link href="/refund" style={linkStyle}>환불 정책</Link>
        </div>

        <div style={{ fontWeight: 700, color: '#FFFFFF', marginBottom: 4 }}>
          {COMPANY_INFO.name}
        </div>
        <div style={bizGrid}>
          {item('대표자', COMPANY_INFO.ceo)}
          {item('사업자등록번호', COMPANY_INFO.bizRegNo)}
          {item('통신판매업신고번호', COMPANY_INFO.mailOrderNo)}
        </div>
        <div style={bizGrid}>
          {item('주소', COMPANY_INFO.address)}
        </div>
        <div style={bizGrid}>
          {item('전화', COMPANY_INFO.phone)}
          {item('이메일', COMPANY_INFO.email)}
        </div>

        <div style={{ marginTop: 16, color: '#AAB7B8' }}>
          © {COMPANY_INFO.name}. 결제는 Paddle이 판매 대행사(Merchant of Record)로 처리합니다.
        </div>
      </div>
    </footer>
  );
}
