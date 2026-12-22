import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { getCreditsSummary, listDownloadHistory } from '@/lib/passes';
import PointClient from './PointClient';

export default async function PointPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/');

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
