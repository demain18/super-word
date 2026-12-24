import type { ReactNode } from 'react';
import type { Lang } from '@/i18n/messages';
import DocLang from './DocLang';
import SiteFooter from './SiteFooter';

interface DocPageProps {
  lang: Lang;
  title: string;
  date: string;
  /** 제목 위 링크(뒤로, 홈) */
  top: ReactNode;
  children: ReactNode;
}

/** 이용약관, 개인정보처리방침, 환불 정책, 법적 고지처럼 읽는 문서의 공통 틀. 맨 아래에 사업자 정보가 붙는다 */
export default function DocPage({ lang, title, date, top, children }: DocPageProps) {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <main
        style={{
          flex: 1,
          width: '100%',
          maxWidth: 800,
          margin: '0 auto',
          padding: '32px 20px 80px',
          color: '#0F1111',
          fontSize: 15,
          lineHeight: 1.75,
          wordBreak: lang === 'ko' ? 'keep-all' : 'normal',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, fontSize: 13 }}>
          <div>{top}</div>
          <DocLang lang={lang} />
        </div>
        <header style={{ margin: '40px 0 32px', textAlign: 'center' }}>
          <h1 style={{ fontSize: 28, lineHeight: 1.35, fontWeight: 700 }}>{title}</h1>
          <p style={{ marginTop: 10, fontSize: 13, color: '#565959' }}>{date}</p>
        </header>
        {children}
      </main>
      <SiteFooter lang={lang} />
    </div>
  );
}
