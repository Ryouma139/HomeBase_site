CREATE TABLE IF NOT EXISTS submissions (
  id          TEXT PRIMARY KEY,
  site        TEXT NOT NULL,
  email       TEXT,
  fields      TEXT NOT NULL,          -- 入力内容（JSON）
  page        TEXT,                   -- 送信元ページ
  user_agent  TEXT,
  ip_hash     TEXT NOT NULL,          -- IP はハッシュ化して保存（連投制限用）
  created_at  INTEGER NOT NULL,       -- UNIX ミリ秒
  mail_status TEXT NOT NULL DEFAULT 'pending'  -- pending / sent / skipped / failed:<code>
);

CREATE INDEX IF NOT EXISTS idx_submissions_site_created ON submissions (site, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_ip_created   ON submissions (ip_hash, created_at);
