/**
 * AI 대화 횟수 제한.
 * - 누구나: 1분에 10회(연타 방지), 하루 무료 15회(IP, 게스트 id, 계정 각각)
 *   시간당 제한은 두지 않는다. 무료는 하루 15회가 먼저 막으니 이용권 구매자만 걸리게 된다
 * - 이용권 구매자: 무료분을 다 쓰면 유효한 이용권 장당 30회가 더 열린다. 보너스로 쓴 대화는
 *   ai_usage.action 앞에 'bonus:'를 붙여 기록하고 그 수만큼 깎으니 무한히 쓸 수는 없다.
 * 양식별 채팅(api/engine/chat)과 AI 양식 만들기, 수정(api/generate)이 같은 횟수를 나눠 쓴다.
 * 무료 카운트는 서버 메모리, 구매자 보너스는 DB(passes, ai_usage)를 읽어 계산한다(쓰기 없음).
 */
import { getPool } from '@/lib/db';
import { clientKeys, countOf, hit, peek } from '@/lib/rate-limit';

export const FREE_PER_DAY = 15;
export const BONUS_PER_CREDIT = 30;
const PER_MINUTE = 10;

export type QuotaResult = { ok: true; bonus: boolean } | { ok: false; reason: 'burst' | 'free' | 'bonus'; retryAfter: number };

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
      `SELECT count(*) AS n FROM ai_usage WHERE user_id = $1 AND route IN ('chat', 'generate') AND action LIKE 'bonus:%' AND created_at >= $2`,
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
    const h = hit(`chat:m:${k}`, PER_MINUTE, 60_000);
    if (!h.ok) return { ok: false, reason: 'burst', retryAfter: h.retryAfter };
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

/** 한도에 걸렸을 때 보여 줄 말 */
export function quotaMessage(reason: 'burst' | 'free' | 'bonus', lang?: string): string {
  const L = lang === 'en' ? 'en' : lang === 'ja' ? 'ja' : 'ko';
  return {
    burst: { ko: '너무 빠르게 보내고 있어요. 1분 뒤에 다시 보내 주세요', en: 'You are sending messages too quickly. Please try again in a minute', ja: '送信が速すぎます。1分ほどおいてお試しください' },
    free: { ko: `오늘 무료 대화 ${FREE_PER_DAY}회를 다 썼어요. 로그인하고 이용권을 사면 장당 ${BONUS_PER_CREDIT}회가 더 열려요`, en: `You have used today's ${FREE_PER_DAY} free messages. Buying credits unlocks ${BONUS_PER_CREDIT} more per credit`, ja: `本日の無料${FREE_PER_DAY}回を使い切りました。利用券を購入すると1枚につき${BONUS_PER_CREDIT}回追加されます` },
    bonus: { ko: `대화 횟수를 다 썼어요. 이용권을 더 사면 장당 ${BONUS_PER_CREDIT}회가 열리고, 내일 무료 ${FREE_PER_DAY}회가 다시 생겨요`, en: `You are out of messages. More credits unlock ${BONUS_PER_CREDIT} each, and ${FREE_PER_DAY} free ones return tomorrow`, ja: `対話回数を使い切りました。利用券1枚ごとに${BONUS_PER_CREDIT}回追加され、明日また無料${FREE_PER_DAY}回が使えます` },
  }[reason][L];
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
