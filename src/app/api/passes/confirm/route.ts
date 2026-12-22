import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getPaddle } from '@/lib/paddle-server';
import { grantFromTransaction } from '@/lib/paddle-grant';
import { getCreditsSummary } from '@/lib/passes';

/**
 * 결제 직후 브라우저가 트랜잭션 id를 보내면 Paddle API로 직접 확인하고 발급한다.
 * 웹훅이 늦거나(로컬 개발처럼) 닿지 않을 때의 보조 경로. 금액과 대상은 Paddle 응답만 믿는다.
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  let transactionId: unknown;
  try {
    ({ transactionId } = await req.json());
  } catch {
    return NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400 });
  }
  if (typeof transactionId !== 'string' || !/^txn_[a-z0-9]{10,40}$/.test(transactionId)) {
    return NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400 });
  }

  try {
    const txn = await getPaddle().transactions.get(transactionId);
    const result = await grantFromTransaction(txn, { expectUserId: user.id });
    if (!result.ok) {
      // 결제 처리 중(아직 paid 전)이면 클라이언트가 다시 시도하거나 웹훅을 기다린다
      const status = result.reason === 'USER_MISMATCH' ? 403 : 409;
      return NextResponse.json({ error: result.reason }, { status });
    }
    const summary = await getCreditsSummary(user.id);
    return NextResponse.json({ totalCredits: summary.totalCredits, duplicated: result.duplicated });
  } catch (e) {
    console.error('Pass confirm error:', e);
    return NextResponse.json({ error: 'CONFIRM_FAILED' }, { status: 502 });
  }
}
