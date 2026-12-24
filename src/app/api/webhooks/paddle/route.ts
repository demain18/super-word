import { NextRequest } from 'next/server';
import { EventName, type TransactionCompletedEvent } from '@paddle/paddle-node-sdk';
import { getPaddle } from '@/lib/paddle-server';
import { grantFromTransaction } from '@/lib/paddle-grant';
import { isPaddleSource } from '@/lib/paddle-ips';

// Paddle 알림 목적지(Notification destination) URL: <BETTER_AUTH_URL>/api/webhooks/paddle
// 구독 이벤트: transaction.completed
export async function POST(request: NextRequest) {
  const signature = request.headers.get('paddle-signature') ?? '';
  const rawBody = await request.text();
  const secret = process.env.PADDLE_NOTIFICATION_WEBHOOK_SECRET ?? '';

  if (!signature || !rawBody) {
    return Response.json({ error: 'Missing signature or body' }, { status: 400 });
  }
  if (!(await isPaddleSource(request.headers))) {
    console.error('Paddle webhook from unknown address', request.headers.get('x-real-ip'));
    return Response.json({ error: 'Forbidden' }, { status: 403 });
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
  const result = await grantFromTransaction(event.data);
  // 재시도해도 고쳐지지 않는 데이터 문제는 로그만 남기고 2xx로 종료(무한 재시도 방지).
  if (!result.ok) console.error('Paddle txn ignored', { txn: event.data.id, reason: result.reason });
}
