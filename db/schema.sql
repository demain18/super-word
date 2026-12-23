-- 앱 테이블. Better Auth 테이블("user", session, account, verification)은
-- scripts/migrate.mjs 가 먼저 만든 뒤 이 파일을 적용한다. 전부 idempotent(재실행 안전).

CREATE TABLE IF NOT EXISTS reports (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_id      text NOT NULL,
  session_id    text NOT NULL,
  version       int  NOT NULL,
  storage_path  text NOT NULL,
  filename      text NOT NULL,
  report_type   text,
  style         text,
  label         text,
  title         text,
  preview_html  text,
  ai_content    jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (guest_id, session_id, version)
);
CREATE INDEX IF NOT EXISTS reports_guest_idx ON reports (guest_id);

CREATE TABLE IF NOT EXISTS downloads (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  report_id     uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  credits_used  int  NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, report_id)
);
-- 법적 고지 동의 기록: 동의한 시각과 그때의 고지 버전(src/lib/legal.ts)
ALTER TABLE downloads ADD COLUMN IF NOT EXISTS consented_at timestamptz;
ALTER TABLE downloads ADD COLUMN IF NOT EXISTS consent_version text;
CREATE INDEX IF NOT EXISTS downloads_user_idx ON downloads (user_id, created_at DESC);

-- 발급된 이용권 1건 = 1행
CREATE TABLE IF NOT EXISTS passes (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  package_code       text NOT NULL CHECK (package_code IN ('P1','P5','P15','P20','P30')),
  credits_total      int  NOT NULL CHECK (credits_total > 0),
  credits_remaining  int  NOT NULL CHECK (credits_remaining >= 0 AND credits_remaining <= credits_total),
  amount_paid        int  NOT NULL CHECK (amount_paid >= 0),
  order_id           text UNIQUE,             -- Paddle transaction id (txn_...)
  payment_key        text,                    -- Paddle customer id (ctm_...)
  source             text NOT NULL DEFAULT 'paddle' CHECK (source IN ('paddle','admin')),
  purchased_at       timestamptz NOT NULL DEFAULT now(),
  expires_at         timestamptz NOT NULL,
  status             text NOT NULL DEFAULT 'active' CHECK (status IN ('active','exhausted','expired','refunded'))
);
CREATE INDEX IF NOT EXISTS passes_user_idx ON passes (user_id, expires_at);

-- 회 차감 이력
CREATE TABLE IF NOT EXISTS pass_consumptions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  pass_id      uuid NOT NULL REFERENCES passes(id) ON DELETE RESTRICT,
  download_id  uuid REFERENCES downloads(id) ON DELETE SET NULL,
  consumed_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pass_consumptions_user_idx ON pass_consumptions (user_id, consumed_at DESC);

-- Gemini 호출 비용 기록(src/lib/ai-usage.ts). 추가 전용, 기존 테이블에 영향 없음
CREATE TABLE IF NOT EXISTS ai_usage (
  id               bigserial PRIMARY KEY,
  route            text NOT NULL,           -- generate | extract
  action           text NOT NULL,           -- generate, style, custom-edit, 양식 id 등
  model            text NOT NULL,
  guest_id         text,
  user_id          text,
  input_tokens     int  NOT NULL DEFAULT 0,
  output_tokens    int  NOT NULL DEFAULT 0,
  thinking_tokens  int  NOT NULL DEFAULT 0,
  est_usd          numeric(10, 6) NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_usage_created_idx ON ai_usage (created_at DESC);
CREATE INDEX IF NOT EXISTS ai_usage_guest_idx ON ai_usage (guest_id, created_at DESC);

-- 추가를 바라는 양식 의견(src/app/api/template-requests). 추가 전용, 기존 테이블에 영향 없음
CREATE TABLE IF NOT EXISTS template_requests (
  id          bigserial PRIMARY KEY,
  body        text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  country     text,                    -- KR | US | JP
  lang        text,                    -- ko | en | ja
  created_at  timestamptz NOT NULL DEFAULT now()
);
