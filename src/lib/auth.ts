import { betterAuth } from 'better-auth';
import { nextCookies } from 'better-auth/next-js';
import { headers } from 'next/headers';
import { getPool } from '@/lib/db';
import type { AppUser } from '@/lib/auth-types';

export const auth = betterAuth({
  database: getPool(),
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
      // 항상 구글 계정 선택 화면을 띄운다(이미 로그인된 계정으로 자동 통과 방지).
      prompt: 'select_account',
    },
  },
  session: {
    // 세션 조회마다 DB를 치지 않도록 5분 쿠키 캐시 — Postgres 부하/비용 절감.
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  plugins: [nextCookies()],
});

/** 서버 컴포넌트/라우트 핸들러에서 현재 로그인 유저. 없으면 null. */
export async function getCurrentUser(): Promise<AppUser | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const u = session.user;
  return { id: u.id, email: u.email, name: u.name ?? null, image: u.image ?? null };
}
