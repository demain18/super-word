import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCreditsSummary, listDownloadHistory } from '@/lib/passes';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    }

    const [summary, history] = await Promise.all([
      getCreditsSummary(user.id),
      listDownloadHistory(user.id),
    ]);

    return NextResponse.json({
      totalCredits: summary.totalCredits,
      passes: summary.passes,
      history,
    });
  } catch (error) {
    console.error('Passes API error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
