import { getCurrentUser } from '@/lib/auth';
import { getCreditsSummary } from '@/lib/passes';
import HomeClient from './HomeClient';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q : '';
  const cat = typeof sp.cat === 'string' ? sp.cat : null;
  const nav = {
    form: typeof sp.form === 'string' ? sp.form : null,
    project: typeof sp.project === 'string' ? sp.project : null,
    step: typeof sp.step === 'string' ? sp.step : null,
  };
  const user = await getCurrentUser();

  // 로그인 상태면 서버에서 이용권을 미리 받아 첫 페인트부터 정확한 값으로 렌더한다.
  // (클라이언트 fetch 전까지 0회가 잠깐 보이는 플래시 방지)
  let initialCredits: number | null = null;
  if (user) {
    try {
      initialCredits = (await getCreditsSummary(user.id)).totalCredits;
    } catch {
      initialCredits = null;
    }
  }

  return <HomeClient initialUser={user} initialCredits={initialCredits} initialQuery={q} initialCategory={cat} initialNav={nav} />;
}
