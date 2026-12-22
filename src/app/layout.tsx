import type { Metadata } from 'next';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';
import EmotionRegistry from './EmotionRegistry';
import DevAnnotation from '@/components/dev/DevAnnotation';
import { I18nProvider } from '@/i18n/I18nProvider';
import { MESSAGES } from '@/i18n/messages';
import { getPrefs } from '@/i18n/server';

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
    },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const prefs = await getPrefs();
  return (
    <html lang={prefs.lang}>
      <body>
        <I18nProvider initial={prefs}>
          <EmotionRegistry>{children}</EmotionRegistry>
        </I18nProvider>
        <DevAnnotation />
        <Analytics />
      </body>
    </html>
  );
}
