import { Pool, type PoolClient } from 'pg';

// Railway Postgres. 내부망(*.railway.internal)은 TLS 없이, 공개 프록시 URL은 TLS로 접속한다.
function createPool(): Pool {
  // 빌드 시점엔 DATABASE_URL이 없을 수 있다 — Pool은 첫 쿼리 때 접속하므로 여기서 던지지 않는다.
  const connectionString = process.env.DATABASE_URL || '';
  const isInternal =
    !connectionString || connectionString.includes('.railway.internal') || connectionString.includes('localhost');
  return new Pool({
    connectionString,
    // 작은 인스턴스 하나에 맞춘 상한 — Postgres 메모리를 아낀다.
    max: Number(process.env.PG_POOL_MAX || 5),
    idleTimeoutMillis: 30_000,
    ssl: isInternal ? false : { rejectUnauthorized: false },
  });
}

// dev HMR에서 모듈이 다시 로드돼도 풀을 하나만 유지한다.
const globalForPg = globalThis as unknown as { __pgPool?: Pool };

export function getPool(): Pool {
  if (!globalForPg.__pgPool) {
    globalForPg.__pgPool = createPool();
  }
  return globalForPg.__pgPool;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** pg가 돌려주는 Date를 클라이언트로 넘길 ISO 문자열로. */
export function iso(value: Date | string | null | undefined): string {
  if (!value) return '';
  return value instanceof Date ? value.toISOString() : value;
}
