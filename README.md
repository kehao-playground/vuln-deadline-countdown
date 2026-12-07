# 臺灣資安弱點處置期限倒數

[![Deploy](https://github.com/kehao-playground/vuln-deadline-countdown/actions/workflows/deploy.yml/badge.svg)](https://github.com/kehao-playground/vuln-deadline-countdown/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Telegram](https://img.shields.io/badge/Telegram-%40vuln__deadline__tw-26A5E4?logo=telegram&logoColor=white)](https://t.me/vuln_deadline_tw)

針對國家資通安全研究院（NICS）[漏洞警訊公告](https://www.nics.nat.gov.tw/core_business/information_security_information_sharing/Vulnerability_Alert_Announcements/)中每一則 CVE，依臺灣「[各機關基於風險導向之弱點處置期限評估指引](https://moda.gov.tw/ACS/operations/aisec/21256)」（115/11/6）顯示期限倒數；本站非政府官方網站，規則適用對象以指引原文為準。

網址：<https://vuln-deadline.happyhacking.ninja/>

![首頁：依到期日分組的弱點處置期限清單](docs/screenshot.png)

## 期限規則

- 公告自 2026/11/16 起逐則列出【CVE 編號】、弱點處置期限（曝露／未曝露兩層，或指定期限）與評估指標（已知被利用、被自動化利用、遭利用後之影響）。
- 期限自知悉日**次日**起算日曆天（行政程序法§48 II／民法§120 II），到期日 23:59:59 臺北時間（+08:00），假日不順延。
- 知悉日預設為公告發布日（publishUp 之臺北日期），可在畫面上逐項調整。
- 公告指定期限優先於表一推估；若公告值與表一推算不符，以公告為準並標示「與表一不符」。
- 「待下次系統更新」無倒數，僅顯示標籤。
- 公告未載明期限者，可自行填寫三項評估指標與曝露情形，依表一推算期限。
- 時間差統計比較 NICS 首次公告日與 CVE.org 紀錄發布日（換算臺北日期），並非漏洞首次公開日；排除 CVE 紀錄較晚發布及紀錄發布逾一年後才公告的案例。

## RSS 訂閱

`/feed.xml` 以快照產生 RSS 2.0，參數：`view=public|internal`（預設 public）、`cat=java,php,…`（分類 id，省略為全部）、`lang=en`（預設中文）。頁面「⋯」選單的「RSS 訂閱」會依目前檢視與關注範圍組出網址。處置狀態與知悉日只存在瀏覽器，不包含在訂閱中。快取 5 分鐘。

## 頁面、語言與 SEO

- `/`（正體中文）與 `/en/`（英文）為首頁；`/a/<alias>`、`/en/a/<alias>` 為單則公告頁；`/cve/<CVE-ID>` 轉址到含該 CVE 的最早公告頁。語言由路徑決定，頁面右上「EN／中」在兩個路徑間切換。
- 以上頁面皆由 Worker 以快照做伺服器端輸出（`src/ssr.ts`）：卡片清單、公告內容表格、`<title>`／description、canonical、hreflang、Open Graph 與 JSON-LD（首頁 `WebSite`+`ItemList`，公告頁 `Article`+`BreadcrumbList`），並把快照內嵌在 `<script id="vdc-data">` 讓 `app.js` 直接水合、不再另外打 API。快取 5 分鐘。
- `/sitemap.xml` 由快照產生（含兩種語言與 `xhtml:link` 替代語言），`public/robots.txt` 指向它（Cloudflare 託管 robots.txt 會把自家內容前置，不影響 `Sitemap:` 行）。
- 搜尋引擎註冊：Google Search Console、Bing Webmaster Tools 以 DNS TXT 驗證網域後提交 sitemap。DuckDuckGo 無註冊管道，沿用 Bing 索引。
- IndexNow：每次同步後 `src/indexnow.ts` 把 `announcements.indexnow_at IS NULL` 的公告頁（中英文）連同首頁一次 POST 到 `api.indexnow.org`（Bing／Yandex／Naver／Seznam 共享），成功才記 `indexnow_at`。金鑰為 `wrangler.jsonc` 的 `INDEXNOW_KEY`（公開值），金鑰檔由 Worker 回應 `/<key>.txt`；留空即停用。Google 不支援 IndexNow，仍靠 sitemap。

## Telegram 頻道推播

頻道：<https://t.me/vuln_deadline_tw>（網站選單「訂閱」、頁尾與 JSON-LD `sameAs` 皆有連結；網址常數在 `public/rules.js`）。

每次同步後，`src/notify.ts` 把 `announcements.notified_at IS NULL` 的公告（每輪最多 10 則、由舊到新）以 HTML 訊息發到 Telegram 頻道，成功才記 `notified_at`，失敗下輪重送。既有公告在 migration 0004 已標記為已通知，不會洗版。

頻道設定（單向廣播，訂閱者不能發言、彼此匿名）：

1. @BotFather 建立 bot（如 `vuln_deadline_bot`），取得 token。
2. 建立公開 Channel（如 `t.me/vuln_deadline_tw`），把 bot 加為管理員並勾選「發布訊息」。
3. 在頻道隨意發一則訊息，呼叫 `https://api.telegram.org/bot<token>/getUpdates`，從 `channel_post.chat.id` 讀取 `-100…` 的 chat id（公開頻道也可直接用 `@頻道名稱`）。
4. 寫入設定並部署：

```bash
# wrangler.jsonc vars：TELEGRAM_CHAT_ID = "-100…"（或 "@vuln_deadline_tw"）；TELEGRAM_THREAD_ID 留空
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler d1 migrations apply vuln-deadline-db --remote
npx wrangler deploy
```

要讓訂閱者留言，可在頻道設定掛一個「討論群」，每則公告下方會自動開留言串，程式不用改。若改用論壇群組（Topics），把 `TELEGRAM_CHAT_ID` 設為群組 id、`TELEGRAM_THREAD_ID` 設為 topic id 即可。

## 個人狀態

知悉日、自填指標及各檢視的處置狀態存於瀏覽器 `localStorage`（鍵 `vdc:v1:state`），可匯出／匯入 JSON 檔。關注範圍、語言與主題偏好亦保存在本機；曝露檢視由網址指定，不會持久化。

## 技術架構

- Cloudflare Worker（TypeScript）+ D1 + Cron Trigger + Workers Static Assets；同步後建立快照，由 Cache API 快取 API 回應。
- 原生 JavaScript 模組與手寫 CSS（`public/app.css`，無建置步驟）；`public/rules.js` 為 Worker 與瀏覽器共用的規則模組（表一、期限計算）。

## 本機開發

```bash
npm install
npx wrangler d1 migrations apply DB --local   # 建立本機 D1 schema
npm run dev                                    # http://localhost:8787（--test-scheduled）
curl 'http://localhost:8787/__scheduled?cron=17+*+*+*+*'  # 手動觸發同步
```

- `npm run check`：TypeScript 檢查
- `npm test`：vitest 單元測試（表一 16 列、期限計算、fixture 解析、SSR／sitemap、Telegram 訊息）
- `npm run types`：變更 `wrangler.jsonc` 或 `.dev.vars` 後重新產生 `Env` 型別（`.dev.vars.example` 列出需要的 secret）

## 部署

```bash
npx wrangler login                                # 若尚未登入
npx wrangler d1 create vuln-deadline-db           # 建立正式 D1，記下 database_id
# 將 database_id 填入 wrangler.jsonc 的 d1_databases
npx wrangler d1 migrations apply vuln-deadline-db --remote
npx wrangler deploy
```

部署後 Cron Trigger 每小時自動同步；亦可至 Cloudflare Dashboard 手動觸發。

### 自動部署（GitHub Actions）

`.github/workflows/deploy.yml`：PR 與 push 到 `main` 都跑 `types`／`check`／`test`；`main` 通過後依序套用 D1 migration、`wrangler deploy`。需要 repo secrets：

- `CLOUDFLARE_API_TOKEN`：Cloudflare 控制台 → My Profile → API Tokens → 以「Edit Cloudflare Workers」範本建立，並加上 **Account → D1 → Edit** 權限。
- `CLOUDFLARE_ACCOUNT_ID`：`npx wrangler whoami` 顯示的 Account ID。

```bash
gh secret set CLOUDFLARE_API_TOKEN      # 互動輸入
gh secret set CLOUDFLARE_ACCOUNT_ID --body "<account id>"
```

## 授權

MIT，見 [LICENSE](LICENSE)。資料來源（NICS 公告、CVE.org 紀錄、數位發展部指引）之著作權歸各原單位。
