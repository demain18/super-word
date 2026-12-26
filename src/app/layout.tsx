import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import './globals.css';
import EmotionRegistry from './EmotionRegistry';
import DevAnnotation from '@/components/dev/DevAnnotation';
import CookieConsent from '@/components/CookieConsent';
import { CONSENT_COOKIE, parseConsent } from '@/lib/analytics';
import { I18nProvider } from '@/i18n/I18nProvider';
import { MESSAGES } from '@/i18n/messages';
import { getPrefs } from '@/i18n/server';
import { shareCard } from '@/lib/share-card';

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getPrefs();
  const { title, description } = MESSAGES[lang].meta;
  return {
    // 공유 미리보기 이미지 주소를 절대 경로로 만들 기준
    metadataBase: new URL(process.env.BETTER_AUTH_URL || 'http://localhost:3000'),
    title,
    description,
    applicationName: 'SuperWord',
    openGraph: {
      type: 'website',
      siteName: lang === 'ko' ? '슈퍼워드' : 'SuperWord',
      title,
      description,
      locale: lang === 'ko' ? 'ko_KR' : lang === 'ja' ? 'ja_JP' : 'en_US',
      images: shareCard(lang),
    },
    twitter: { card: 'summary_large_image', title, description, images: shareCard(lang) },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [prefs, jar] = await Promise.all([getPrefs(), cookies()]);
  return (
    <html lang={prefs.lang}>
      <head>
        {/* 네이버 서치어드바이저 소유 확인. 지우면 확인이 풀린다 */}
        <meta name="naver-site-verification" content="44c5ffc3647f0f48be54aeffc399d1eb627c0936" />
      </head>
      <body>
        <I18nProvider initial={prefs}>
          <EmotionRegistry>
            {children}
            <CookieConsent initial={parseConsent(jar.get(CONSENT_COOKIE)?.value)} />
          </EmotionRegistry>
        </I18nProvider>
        <DevAnnotation />
      </body>
    </html>
  );
}
