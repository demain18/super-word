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
  return { title: MESSAGES[lang].meta.title, description: MESSAGES[lang].meta.description };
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
