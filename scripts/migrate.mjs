// Railway preDeploy 단계에서 실행: Better Auth 테이블 → 앱 테이블 순으로 만든다.
// 추가(additive)만 한다 — 기존 테이블/컬럼은 지우거나 바꾸지 않는다.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { getMigrations } from 'better-auth/db/migration';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}
const isInternal = url.includes('.railway.internal') || url.includes('localhost');
const pool = new pg.Pool({
  connectionString: url,
  max: 2,
  ssl: isInternal ? false : { rejectUnauthorized: false },
});

try {
  // 스키마에 영향을 주는 옵션만 src/lib/auth.ts 와 맞추면 된다(현재는 기본 테이블뿐).
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations({ database: pool });
  if (toBeCreated.length || toBeAdded.length) {
    console.log(
      'better-auth: creating',
      toBeCreated.map((t) => t.table),
      'adding columns to',
      toBeAdded.map((t) => t.table)
    );
    await runMigrations();
  } else {
    console.log('better-auth: schema up to date');
  }

  const sql = await readFile(fileURLToPath(new URL('../db/schema.sql', import.meta.url)), 'utf8');
  await pool.query(sql);
  console.log('app schema: applied');
} catch (e) {
  console.error('migration failed:', e);
  process.exitCode = 1;
} finally {
  await pool.end();
}
