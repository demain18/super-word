import type { Metadata } from 'next';
import BackButton from '@/components/common/BackButton';
import DocPage from '@/components/layout/DocPage';
import { getPrefs } from '@/i18n/server';
import { TERMS } from './content';

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getPrefs();
  return { title: `${TERMS[lang].title} | Super Word` };
}

export default async function TermsPage() {
  const { lang } = await getPrefs();
  const { title, date, body } = TERMS[lang];
  return (
    <DocPage lang={lang} title={title} date={date} top={<BackButton />}>
      {body}
    </DocPage>
  );
}
