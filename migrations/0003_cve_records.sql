CREATE TABLE cve_records (
  cve TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK(status IN ('ok','not_found','error')),
  date_published TEXT,
  date_reserved TEXT,
  assigner TEXT,
  state TEXT,
  affected TEXT, -- JSON [{vendor, product}]，最多 20 筆
  error TEXT,
  fetched_at TEXT NOT NULL
);

CREATE TABLE cve_first_seen (
  cve TEXT PRIMARY KEY,
  first_nics_date TEXT NOT NULL, -- 公告清單日期 YYYY-MM-DD
  first_alias TEXT,
  first_title TEXT,
  title_count INTEGER NOT NULL
);
