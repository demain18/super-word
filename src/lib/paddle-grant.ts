import type { Transaction, TransactionNotification } from '@paddle/paddle-node-sdk';
import { getPool } from '@/lib/db';
import { issuePass } from '@/lib/passes';
import { packageForPriceId } from '@/lib/passes-config';

export type GrantResult =
  | { ok: true; duplicated: boolean }
  | { ok: false; reason: 'NOT_PAID' | 'NO_USER' | 'UNKNOWN_PRICE' | 'USER_NOT_FOUND' | 'USER_MISMATCH' };

/**
 * Paddle 트랜잭션 한 건으로 이용권을 발급한다. 웹훅과 결제 직후 확인 요청이 함께 쓴다.
 * issuePass가 order_id(txn id) 기준 멱등이라 둘 다 와도 한 번만 발급된다.
 */
export async function grantFromTransaction(
  txn: Transaction | TransactionNotification,
  opts: { expectUserId?: string } = {}
): Promise<GrantResult> {
  if (txn.status !== 'completed' && txn.status !== 'paid') return { ok: false, reason: 'NOT_PAID' };

  const userId = (txn.customData as { userId?: unknown } | null)?.userId;
  if (typeof userId !== 'string') return { ok: false, reason: 'NO_USER' };
  if (opts.expectUserId && opts.expectUserId !== userId) return { ok: false, reason: 'USER_MISMATCH' };

  const priceId = txn.items[0]?.price?.id ?? '';
  const code = packageForPriceId(priceId);
  if (!code) return { ok: false, reason: 'UNKNOWN_PRICE' };

  const { rowCount } = await getPool().query('SELECT 1 FROM "user" WHERE id = $1', [userId]);
  if (!rowCount) return { ok: false, reason: 'USER_NOT_FOUND' };

  // KRW는 소수 단위가 없어 grandTotal이 그대로 원 단위다.
  const amountPaid = Number(txn.details?.totals?.grandTotal ?? 0) || 0;
  const r = await issuePass(userId, code, { orderId: txn.id, amountPaid, customerId: txn.customerId });
  return { ok: true, duplicated: r.duplicated };
}
