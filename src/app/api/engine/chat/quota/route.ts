import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { chatQuotaStatus } from '@/lib/chat-quota';

/** AI 대화 남은 횟수: 오늘 무료분과 이용권으로 열린 추가분 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser().catch(() => null);
  const status = await chatQuotaStatus(req.headers, user?.id ?? null);
  return NextResponse.json(status, { headers: { 'Cache-Control': 'no-store' } });
}
