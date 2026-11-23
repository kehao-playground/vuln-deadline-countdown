# 臺灣資安弱點處置期限倒數

針對國家資通安全研究院（NICS）[漏洞警訊公告](https://www.nics.nat.gov.tw/core_business/information_security_information_sharing/Vulnerability_Alert_Announcements/)中每一則 CVE，依臺灣「[各機關基於風險導向之弱點處置期限評估指引](https://moda.gov.tw/ACS/operations/aisec/21256)」（115/11/6）顯示期限倒數；本站非政府官方網站，規則適用對象以指引原文為準。

網址：<https://vuln-deadline.happyhacking.ninja/>（Cloudflare Custom Domain；workers.dev 網址已關閉）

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
- `npm test`：vitest 單元測試（表一 16 列、期限計算、fixture 解析）

## 部署

```bash
npx wrangler login                                # 若尚未登入
npx wrangler d1 create vuln-deadline-db           # 建立正式 D1，記下 database_id
# 將 database_id 填入 wrangler.jsonc 的 d1_databases
npx wrangler d1 migrations apply vuln-deadline-db --remote
npx wrangler deploy
```

部署後 Cron Trigger 每小時自動同步；亦可至 Cloudflare Dashboard 手動觸發。
