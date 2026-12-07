-- IndexNow：記錄公告頁已推送給搜尋引擎的時間；NULL 表示待推送（既有公告首次部署時會全部推一次）
ALTER TABLE announcements ADD COLUMN indexnow_at TEXT;
