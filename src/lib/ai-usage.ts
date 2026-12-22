import type { GenerativeModel, UsageMetadata } from '@google/generative-ai';
import { getPool } from '@/lib/db';

/**
 * Gemini 호출 비용 기록. 모델이 돌려주는 토큰 수를 그대로 남겨 실제 단가와 마진을 본다.
 * 단가(USD, 100만 토큰당)는 gemini-2.5-flash 공개 가격 기준. 바뀌면 여기만 고친다.
 */
const PRICE_PER_M = { input: 0.3, output: 2.5 } as const;

export interface AiUsageMeta {
  route: 'generate' | 'extract' | 'chat';
  action: string;
  guestId?: string | null;
  userId?: string | null;
}

// 테이블이 없으면 10분 동안 DB 기록을 쉬었다가 다시 시도한다
let skipDbUntil = 0;

export function estimateUsd(u: UsageMetadata | undefined): number {
  if (!u) return 0;
  const input = u.promptTokenCount ?? 0;
  // 출력 비용에는 사고(thinking) 토큰도 들어간다. total - prompt 로 계산하면 사고 토큰까지 포함된다
  const output = Math.max((u.totalTokenCount ?? 0) - input, u.candidatesTokenCount ?? 0);
  return (input * PRICE_PER_M.input + output * PRICE_PER_M.output) / 1_000_000;
}

export async function recordAiUsage(meta: AiUsageMeta, model: string, usage: UsageMetadata | undefined): Promise<void> {
  const input = usage?.promptTokenCount ?? 0;
  const output = usage?.candidatesTokenCount ?? 0;
  const total = usage?.totalTokenCount ?? input + output;
  const thinking = Math.max(total - input - output, 0);
  const usd = estimateUsd(usage);

  // 테이블이 없어도 로그로는 남는다
  console.info(
    `[ai-usage] ${meta.route}/${meta.action} in=${input} out=${output} think=${thinking} usd=${usd.toFixed(5)}`
  );
  if (Date.now() < skipDbUntil) return;
  try {
    await getPool().query(
      `INSERT INTO ai_usage (route, action, model, guest_id, user_id, input_tokens, output_tokens, thinking_tokens, est_usd)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [meta.route, meta.action, model, meta.guestId ?? null, meta.userId ?? null, input, output, thinking, usd]
    );
  } catch (e) {
    // 42P01: ai_usage 테이블 없음
    if ((e as { code?: string }).code === '42P01') {
      skipDbUntil = Date.now() + 10 * 60_000;
      console.warn('[ai-usage] ai_usage 테이블이 없어 10분간 로그로만 기록합니다');
    } else {
      console.error('[ai-usage] 기록 실패', e);
    }
  }
}

/** generateContent + 사용량 기록. 기록 실패는 응답에 영향을 주지 않는다 */
export async function generateTracked(
  model: GenerativeModel,
  meta: AiUsageMeta,
  ...args: Parameters<GenerativeModel['generateContent']>
) {
  const result = await model.generateContent(...args);
  void recordAiUsage(meta, model.model.replace(/^models\//, ''), result.response.usageMetadata);
  return result;
}
