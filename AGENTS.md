# AGENTS.md

臺灣 NICS 漏洞警訊公告「弱點處置期限」非官方倒數網站，適用對象以臺灣指引原文為準。Cloudflare Worker + D1 + Cron + Static Assets，介面支援臺灣正體中文與英文（程式識別碼維持英文）。

## 常用命令

```bash
npm install                                   # 安裝依賴（版本已鎖定）
npm run dev                                   # wrangler dev --test-scheduled（localhost:8787）
curl 'http://localhost:8787/__scheduled?cron=17+*+*+*+*'  # 觸發同步
npm run check                                 # tsc --noEmit
npm test                                      # vitest run
npm run types                                 # 變更 wrangler.jsonc／.dev.vars 後重新產生 Env 型別（--strict-vars=false）
npx wrangler d1 migrations apply DB --local   # 套用本機 migration
npx wrangler dev --remote --test-scheduled --port 8799   # 綁正式 D1；再 curl localhost:8799/__scheduled?cron=17+*+*+*+* 手動觸發正式同步
```

## 架構重點

- `public/rules.js`：表一查詢、期限計算、臺北時間工具的**單一事實來源**，Worker（`src/`）與瀏覽器（`app.js`）共用；改規則只改這支。
- `src/parse.ts`：NICS `__NEXT_DATA__` 與公告內文解析，純函式。
- `src/sync.ts`：cron 同步；錯誤逐則記 `parse_status='error'`，不中止整批。
- `src/snapshot.ts`：同步後建立 D1 快照，`/api/data`、`/api/vulns`、`/api/stats` 共用。
- `src/feed.ts`：`/feed.xml` RSS 2.0 輸出（依 view／cat／lang 參數篩選），純函式。
- `src/ssr.ts`：首頁（`/`、`/en/`）、公告頁（`/a/<alias>`、`/en/a/<alias>`）的伺服器端 HTML 與 `/sitemap.xml`，純函式；以 `public/index.html` 為模板，替換 `<!--seo-->` 區塊、`#summary`、`#agenda`、`#detail` 與 `<!--ssr:data-->`（內嵌快照供 `app.js` 水合）。語言由路徑決定（`public/i18n.js` 的 `langFromPath`／`pathForLang`），不再存 localStorage。
- `src/notify.ts`：同步後把 `announcements.notified_at IS NULL` 的公告推到 Telegram 頻道（`TELEGRAM_BOT_TOKEN` secret、`TELEGRAM_CHAT_ID` var；`TELEGRAM_THREAD_ID` 僅論壇群組 topic 需要）；未設定即略過。
- `src/indexnow.ts`：同步後把 `announcements.indexnow_at IS NULL` 的公告頁（中英文）與首頁 POST 給 IndexNow（`INDEXNOW_KEY` var，留空即略過；金鑰檔 `/<key>.txt` 由 Worker 回應）。
- `src/index.ts`：API、`/feed.xml`、`/sitemap.xml`、SSR 頁面與 Cache API（5 分鐘）；`/cve/<id>` 302 到公告頁。`wrangler.jsonc` 的 `run_worker_first` 列出先進 Worker 的路徑，其餘（`app.js`、`app.css`…）直接走靜態資產。
- `public/app.css`：手寫樣式，無建置步驟；版面為依到期日分組的清單（`public/agenda.js` 為分組／摘要／合卡純函式）。SSR 卡片的 class 結構需與 `public/ui/row.js` 一致。
- `public/app.js`：優先讀 `#vdc-data` 內嵌快照，沒有才打 `/api/data`；在 `/a/<alias>` 路徑進入公告頁模式（只顯示該公告、不套關注範圍、卡片預設展開）。
- 卡片單位 = 同公告且在目前檢視下期限相同的一組 CVE（`mergeCards`）；期限不同的 CVE 仍各自成卡並以「同公告另 N 項」互相提示。資料、個人狀態（`alias|cve`）與 RSS 仍以單一 CVE 為單位，狀態／知悉日變更會寫入卡片內全部 CVE。
- `migrations/`：D1 schema；資料庫綁定設定於 `wrangler.jsonc`。
- `test/fixtures/`：真實擷取的 NICS 頁面（list、Ivanti 兩層、Oracle 指定、Veeam 多 CVE、Brotli 無期限）。

## 規則摘要

- 期限 = 知悉日 + N 日當天 23:59:59.999 +08:00（日曆天、次日起算、假日不順延）。
- 指定期限（specified）兩層存相同天數；「待下次系統更新」`days=NULL`。
- 表一不符時 `table_mismatch=1`，顯示「與表一不符，以公告為準」。
- 詳見 `README.md` 與 `public/rules.js` 註解。
