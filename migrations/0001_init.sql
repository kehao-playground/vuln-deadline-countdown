-- 弱點處置期限倒數：初始 schema
CREATE TABLE IF NOT EXISTS announcements (
  alias TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  published_at TEXT NOT NULL, -- ISO 8601, +08:00 臺北時間
  fetched_at TEXT NOT NULL,
  parse_status TEXT NOT NULL CHECK (parse_status IN ('ok', 'no_deadline', 'error')),
  error TEXT
);

CREATE TABLE IF NOT EXISTS cve_deadlines (
  alias TEXT NOT NULL REFERENCES announcements(alias),
  cve TEXT NOT NULL,
  exposed_days INTEGER,           -- 曝露於公眾網路期限天數；NULL 表示「待下次系統更新」或無此欄
  exposed_label TEXT,
  unexposed_days INTEGER,         -- 未曝露於公眾網路期限天數
  unexposed_label TEXT,
  specified INTEGER NOT NULL DEFAULT 0, -- 1 = 公告指定期限（不分曝露）
  kev TEXT,                       -- 已知被利用：是/否
  automatable TEXT,               -- 被自動化利用：是/否
  impact TEXT,                    -- 遭利用後之影響：完全控制/部分控制
  table_mismatch INTEGER NOT NULL DEFAULT 0, -- 1 = 公告值與表一推算不符（以公告為準）
  PRIMARY KEY (alias, cve)
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT
);
