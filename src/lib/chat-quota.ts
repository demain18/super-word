/**
 * AI 대화 횟수 제한.
 * - 누구나: 시간당 20회(연타 방지), 하루 무료 15회(IP, 게스트 id, 계정 각각)
 * - 이용권 구매자: 무료분을 다 쓰면 유효한 이용권 장당 30회가 더 열린다. 보너스로 쓴 대화는
 *   ai_usage.action 앞에 'bonus:'를 붙여 기록하고 그 수만큼 깎으니 무한히 쓸 수는 없다.
 * 무료 카운트는 서버 메모리, 구매자 보너스는 DB(passes, ai_usage)를 읽어 계산한다(쓰기 없음).
 */
import { getPool } from '@/lib/db';
import { clientKeys, countOf, hit, peek } from '@/lib/rate-limit';

export const FREE_PER_DAY = 15;
export const BONUS_PER_CREDIT = 30;
const HOURLY = 20;

export type QuotaResult = { ok: true; bonus: boolean } | { ok: false; reason: 'hourly' | 'free' | 'bonus'; retryAfter: number };

async function bonusInfo(userId: string): Promise<{ total: number; left: number }> {
  try {
    const pool = getPool();
    const { rows } = await pool.query<{ bought: string | null; since: Date | null }>(
      `SELECT SUM(credits_total) AS bought, MIN(purchased_at) AS since
         FROM passes
        WHERE user_id = $1 AND status IN ('active', 'exhausted') AND expires_at > now()`,
      [userId]
    );
    const bought = Number(rows[0]?.bought ?? 0);
    if (!bought || !rows[0]?.since) return { total: 0, left: 0 };
    const used = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM ai_usage WHERE user_id = $1 AND route = 'chat' AND action LIKE 'bonus:%' AND created_at >= $2`,
      [userId, rows[0].since]
    );
    const total = bought * BONUS_PER_CREDIT;
    return { total, left: Math.max(0, total - Number(used.rows[0]?.n ?? 0)) };
  } catch (e) {
    console.error('[chat-quota] 보너스 조회 실패', e);
    return { total: 0, left: 0 };
  }
}

export async function checkChatQuota(headers: Headers, userId: string | null): Promise<QuotaResult> {
  const keys = [...clientKeys(headers), ...(userId ? [`u:${userId}`] : [])];
  for (const k of keys) {
    const h = hit(`chat:h:${k}`, HOURLY, 3_600_000);
    if (!h.ok) return { ok: false, reason: 'hourly', retryAfter: h.retryAfter };
  }
  // 무료 한도 안이면 통과(모든 키가 한도 안일 때만)
  const freeOk = keys.every((k) => peek(`chat:d:${k}`, FREE_PER_DAY));
  if (freeOk) {
    for (const k of keys) hit(`chat:d:${k}`, FREE_PER_DAY, 86_400_000);
    return { ok: true, bonus: false };
  }
  if (!userId) return { ok: false, reason: 'free', retryAfter: 0 };
  return (await bonusInfo(userId)).left > 0 ? { ok: true, bonus: true } : { ok: false, reason: 'bonus', retryAfter: 0 };
}

export interface ChatQuotaStatus {
  freePerDay: number;
  freeLeft: number;
  bonusTotal: number;
  bonusLeft: number;
}

/** 남은 대화 횟수(세지 않고 보기만) */
export async function chatQuotaStatus(headers: Headers, userId: string | null): Promise<ChatQuotaStatus> {
  const keys = [...clientKeys(headers), ...(userId ? [`u:${userId}`] : [])];
  const used = Math.max(0, ...keys.map((k) => countOf(`chat:d:${k}`)));
  const bonus = userId ? await bonusInfo(userId) : { total: 0, left: 0 };
  return { freePerDay: FREE_PER_DAY, freeLeft: Math.max(0, FREE_PER_DAY - used), bonusTotal: bonus.total, bonusLeft: bonus.left };
}
