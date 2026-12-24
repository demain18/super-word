import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/auth';
import { getCreditsSummary, listDownloadHistory } from '@/lib/passes';
import { MESSAGES } from '@/i18n/messages';
import { getPrefs } from '@/i18n/server';
import PointClient from './PointClient';

export async function generateMetadata(): Promise<Metadata> {
  const t = MESSAGES[(await getPrefs()).lang].point;
  const title = `${t.title} | SuperWord`;
  return {
    title,
    description: t.lead,
    alternates: { canonical: '/point' },
    openGraph: { type: 'website', siteName: 'SuperWord', title, description: t.lead, url: '/point' },
  };
}

/** 가격은 로그인 없이도 보인다. 구매를 누르면 그때 로그인한다 */
export default async function PointPage() {
  const user = await getCurrentUser();
  if (!user) return <PointClient user={null} initialTotalCredits={0} initialPasses={[]} initialHistory={[]} />;

  const [summary, history] = await Promise.all([
    getCreditsSummary(user.id),
    listDownloadHistory(user.id),
  ]);

  return (
    <PointClient
      user={user}
      initialTotalCredits={summary.totalCredits}
      initialPasses={summary.passes}
      initialHistory={history}
    />
  );
}
