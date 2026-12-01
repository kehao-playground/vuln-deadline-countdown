-- Telegram 推播：記錄公告已通知時間；既有公告視為已通知，避免首次部署洗版
ALTER TABLE announcements ADD COLUMN notified_at TEXT;
UPDATE announcements SET notified_at = fetched_at WHERE notified_at IS NULL;
