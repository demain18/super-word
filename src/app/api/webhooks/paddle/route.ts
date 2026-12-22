import { NextRequest } from 'next/server';
import { EventName, type TransactionCompletedEvent } from '@paddle/paddle-node-sdk';
import { getPaddle } from '@/lib/paddle-server';
import { getPool } from '@/lib/db';
import { issuePass } from '@/lib/passes';
import { packageForPriceId } from '@/lib/passes-config';

// Paddle 알림 목적지(Notification destination) URL: <BETTER_AUTH_URL>/api/webhooks/paddle
// 구독 이벤트: transaction.completed
export async function POST(request: NextRequest) {
  const signature = request.headers.get('paddle-signature') ?? '';
  const rawBody = await request.text();
  const secret = process.env.PADDLE_NOTIFICATION_WEBHOOK_SECRET ?? '';

  if (!signature || !rawBody) {
    return Response.json({ error: 'Missing signature or body' }, { status: 400 });
  }

  try {
    // 서명 불일치·만료·형식 오류면 throw → 500 → Paddle이 재시도
    const event = await getPaddle().webhooks.unmarshal(rawBody, secret, signature);
    if (event.eventType === EventName.TransactionCompleted) {
      await handleTransactionCompleted(event);
    }
    return Response.json({ received: true });
  } catch (e) {
    console.error('Paddle webhook error:', e);
    return Response.json({ error: 'Internal error' }, { status: 500 });
  }
}

async function handleTransactionCompleted(event: TransactionCompletedEvent) {
  const txn = event.data;
  const userId = (txn.customData as { userId?: unknown } | null)?.userId;
  const priceId = txn.items[0]?.price?.id ?? '';
  const code = packageForPriceId(priceId);

  // 재시도해도 고쳐지지 않는 데이터 문제는 로그만 남기고 2xx로 종료(무한 재시도 방지).
  if (typeof userId !== 'string' || !code) {
    console.error('Paddle txn ignored: missing userId or unknown price', {
      txn: txn.id,
      priceId,
      hasUser: typeof userId === 'string',
    });
    return;
  }
  const { rowCount } = await getPool().query('SELECT 1 FROM "user" WHERE id = $1', [userId]);
  if (!rowCount) {
    console.error('Paddle txn ignored: user not found', { txn: txn.id });
    return;
  }

  // KRW는 소수 단위가 없어 grandTotal이 그대로 원 단위다.
  const amountPaid = Number(txn.details?.totals?.grandTotal ?? 0) || 0;
  await issuePass(userId, code, {
    orderId: txn.id,
    amountPaid,
    customerId: txn.customerId,
  });
}
