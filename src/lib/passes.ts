import { getPool, withTransaction, iso } from '@/lib/db';
import { PACKAGES, type PackageCode } from '@/lib/passes-config';

export type { PackageCode } from '@/lib/passes-config';

export interface PassRow {
  id: string;
  packageCode: string;
  creditsTotal: number;
  creditsRemaining: number;
  purchasedAt: string;
  expiresAt: string;
  status: 'active' | 'exhausted' | 'expired' | 'refunded';
  /** 실제 결제 금액(원). 관리자가 준 이용권은 0 */
  amountPaid: number;
}

export interface CreditsSummary {
  totalCredits: number;
  passes: PassRow[];
}

export class NoCreditsError extends Error {
  constructor() {
    super('NO_CREDITS');
    this.name = 'NoCreditsError';
  }
}

export async function getCreditsSummary(userId: string): Promise<CreditsSummary> {
  const { rows } = await getPool().query(
    `SELECT id, package_code, credits_total, credits_remaining, purchased_at, expires_at, status, amount_paid
       FROM passes WHERE user_id = $1 ORDER BY expires_at ASC`,
    [userId]
  );

  const now = Date.now();
  const passes: PassRow[] = rows.map((r) => ({
    id: r.id,
    packageCode: r.package_code,
    creditsTotal: r.credits_total,
    creditsRemaining: r.credits_remaining,
    purchasedAt: iso(r.purchased_at),
    expiresAt: iso(r.expires_at),
    status: r.status,
    amountPaid: Number(r.amount_paid) || 0,
  }));

  const totalCredits = passes
    .filter((p) => p.status === 'active' && p.creditsRemaining > 0 && new Date(p.expiresAt).getTime() > now)
    .reduce((sum, p) => sum + p.creditsRemaining, 0);

  return { totalCredits, passes };
}

export interface IssuePassResult {
  passId: string;
  duplicated: boolean;
}

/**
 * 결제 완료(Paddle transaction.completed) 후 이용권 발급.
 * order_id = Paddle 트랜잭션 id 기준 멱등 — 웹훅 재전송에도 한 번만 발급된다.
 */
export async function issuePass(
  userId: string,
  packageCode: PackageCode,
  meta: { orderId: string; amountPaid: number; customerId?: string | null }
): Promise<IssuePassResult> {
  const pkg = PACKAGES[packageCode];
  if (!pkg) throw new Error('INVALID_PACKAGE');

  const pool = getPool();
  const inserted = await pool.query(
    `INSERT INTO passes (user_id, package_code, credits_total, credits_remaining,
                         amount_paid, order_id, payment_key, source, expires_at)
     VALUES ($1, $2, $3, $3, $4, $5, $6, 'paddle', now() + interval '1 year')
     ON CONFLICT (order_id) DO NOTHING
     RETURNING id`,
    [userId, packageCode, pkg.credits, meta.amountPaid, meta.orderId, meta.customerId ?? null]
  );
  if (inserted.rows[0]) {
    return { passId: inserted.rows[0].id, duplicated: false };
  }
  const existing = await pool.query(`SELECT id FROM passes WHERE order_id = $1`, [meta.orderId]);
  return { passId: existing.rows[0].id, duplicated: true };
}

export interface ConsumeCreditResult {
  passId: string;
  remainingTotal: number;
}

/** 만료 임박 순(FIFO)으로 1회 차감. 행 잠금으로 동시 차감을 막는다. */
export async function consumeCredit(
  userId: string,
  meta: { downloadId: string }
): Promise<ConsumeCreditResult> {
  return withTransaction(async (c) => {
    const pick = await c.query(
      `SELECT id FROM passes
        WHERE user_id = $1 AND status = 'active' AND credits_remaining > 0 AND expires_at > now()
        ORDER BY expires_at ASC, purchased_at ASC
        LIMIT 1 FOR UPDATE`,
      [userId]
    );
    const passId: string | undefined = pick.rows[0]?.id;
    if (!passId) throw new NoCreditsError();

    await c.query(
      `UPDATE passes
          SET credits_remaining = credits_remaining - 1,
              status = CASE WHEN credits_remaining - 1 = 0 THEN 'exhausted' ELSE status END
        WHERE id = $1`,
      [passId]
    );
    await c.query(
      `INSERT INTO pass_consumptions (user_id, pass_id, download_id) VALUES ($1, $2, $3)`,
      [userId, passId, meta.downloadId]
    );
    const total = await c.query(
      `SELECT COALESCE(SUM(credits_remaining), 0)::int AS total
         FROM passes WHERE user_id = $1 AND status = 'active' AND expires_at > now()`,
      [userId]
    );
    return { passId, remainingTotal: total.rows[0].total as number };
  });
}

export interface DownloadHistoryRow {
  id: string;
  credits_used: number;
  created_at: string;
  report: {
    id: string;
    filename: string;
    version: number;
    label: string | null;
    title: string | null;
    session_id: string;
    report_type: string | null;
  } | null;
}

export async function listDownloadHistory(userId: string): Promise<DownloadHistoryRow[]> {
  const { rows } = await getPool().query(
    `SELECT d.id, d.credits_used, d.created_at,
            CASE WHEN r.id IS NULL THEN NULL ELSE json_build_object(
              'id', r.id, 'filename', r.filename, 'version', r.version, 'label', r.label,
              'title', r.title, 'session_id', r.session_id, 'report_type', r.report_type
            ) END AS report
       FROM downloads d
       LEFT JOIN reports r ON r.id = d.report_id
      WHERE d.user_id = $1
      ORDER BY d.created_at DESC`,
    [userId]
  );
  return rows.map((r) => ({
    id: r.id,
    credits_used: r.credits_used,
    created_at: iso(r.created_at),
    report: r.report,
  }));
}
