// 弱點處置期限規則模組（Worker 與瀏覽器共用）
// 依據「各機關基於風險導向之弱點處置期限評估指引」（115/11/6）表一。
// 期限起算：知悉日次日起算日曆天（行政程序法§48 II／民法§120 II），
// 到期時點為（知悉日 + N 日）當日 23:59:59.999 臺北時間（固定 +08:00，無日光節約）。

export const NEXT_UPDATE_LABEL = '待下次系統更新';
export const TAIPEI_OFFSET = '+08:00';
export const GUIDELINE_URL = 'https://moda.gov.tw/ACS/operations/aisec/21256';
export const TELEGRAM_CHANNEL = '@vuln_deadline_tw';
export const TELEGRAM_CHANNEL_URL = 'https://t.me/vuln_deadline_tw';
export const NICS_LIST_URL =
  'https://www.nics.nat.gov.tw/core_business/information_security_information_sharing/Vulnerability_Alert_Announcements/';

/**
 * 表一：曝露/已知被利用/被自動化利用/影響 → 期限
 * [exposed, kev, automatable, impact, days(null=待下次系統更新), 類型編號]
 */
const TABLE1_ROWS = [
  ['Y', 'Y', 'Y', '完全控制', 3, 1],
  ['Y', 'Y', 'Y', '部分控制', 3, 2],
  ['Y', 'Y', 'N', '完全控制', 3, 3],
  ['Y', 'Y', 'N', '部分控制', 14, 4],
  ['Y', 'N', 'Y', '完全控制', 3, 5],
  ['Y', 'N', 'Y', '部分控制', 14, 6],
  ['Y', 'N', 'N', '完全控制', 14, 7],
  ['Y', 'N', 'N', '部分控制', 60, 8],
  ['N', 'Y', 'Y', '完全控制', 3, 9],
  ['N', 'Y', 'Y', '部分控制', 14, 10],
  ['N', 'Y', 'N', '完全控制', 14, 11],
  ['N', 'Y', 'N', '部分控制', 14, 12],
  ['N', 'N', 'Y', '完全控制', 60, 13],
  ['N', 'N', 'Y', '部分控制', 60, 14],
  ['N', 'N', 'N', '完全控制', null, 15],
  ['N', 'N', 'N', '部分控制', null, 16],
];

/**
 * 表一查詢。
 * @param {{exposed:'Y'|'N', kev:'Y'|'N', automatable:'Y'|'N', impact:string}} ind
 * @returns {{days:number|null, label:string, type:number}|null} 找不到組合回傳 null
 */
export function table1(ind) {
  for (const [e, k, a, i, days, type] of TABLE1_ROWS) {
    if (e === ind.exposed && k === ind.kev && a === ind.automatable && i === ind.impact) {
      return { days, label: days === null ? NEXT_UPDATE_LABEL : `${days}天`, type };
    }
  }
  return null;
}

/**
 * 解析期限標籤：「3天」→ 3；「待下次系統更新」→ null days。
 * @param {string} text
 * @returns {{days:number|null, label:string}|null}
 */
export function parseDeadlineLabel(text) {
  if (!text) return null;
  const t = String(text).trim();
  const m = t.match(/(\d+)\s*天/);
  if (m) return { days: parseInt(m[1], 10), label: `${parseInt(m[1], 10)}天` };
  if (t.includes('待下次系統更新')) return { days: null, label: NEXT_UPDATE_LABEL };
  return null;
}

/**
 * 把 'YYYY-MM-DD' 加上 n 個日曆天，回傳 'YYYY-MM-DD'。
 * @param {string} ymd
 * @param {number} n
 * @returns {string}
 */
export function addDaysYMD(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

/**
 * 到期時點：知悉日 + N 日當天 23:59:59.999 臺北時間。
 * @param {string} awareDateYMD 'YYYY-MM-DD'（臺北日期）
 * @param {number|null} days 期限天數；null（待下次系統更新）回傳 null
 * @returns {string|null} ISO 8601 instant（UTC）
 */
export function deadlineInstant(awareDateYMD, days) {
  if (days === null || days === undefined || !awareDateYMD) return null;
  const end = addDaysYMD(awareDateYMD, days);
  return new Date(`${end}T23:59:59.999${TAIPEI_OFFSET}`).toISOString();
}

/**
 * 臺北曆法日期（YYYY-MM-DD）。
 * @param {string|number|Date} instant ISO 字串 / epoch ms / Date
 * @returns {string}
 */
export function taipeiDateOf(instant) {
  const d = instant instanceof Date ? instant : new Date(instant);
  // 臺北固定 +08:00，直接位移 8 小時取 UTC 日期即可
  return new Date(d.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

/** 今日臺北日期（YYYY-MM-DD）。 */
export function taipeiToday() {
  return taipeiDateOf(Date.now());
}

/**
 * 轉為臺北時區 ISO 字串 'YYYY-MM-DDTHH:mm:ss+08:00'。
 * @param {string|number|Date} instant
 * @returns {string}
 */
export function toTaipeiIso(instant) {
  const d = instant instanceof Date ? instant : new Date(instant);
  return new Date(d.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 19) + TAIPEI_OFFSET;
}

/**
 * 解析 NICS 公告 publishUp：「2026/11/18 下午 02:07:44」（12 小時制，臺北時間）。
 * @param {string} text
 * @returns {string|null} ISO 8601 instant；解析失敗回傳 null
 */
export function parsePublishUp(text) {
  if (!text) return null;
  const m = String(text).match(
    /(\d{4})\/(\d{1,2})\/(\d{1,2})\s*(上午|下午)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/
  );
  if (!m) return null;
  const [, y, mo, d, meridiem, hh, mm, ss] = m;
  let h = parseInt(hh, 10);
  if (meridiem === '下午' && h !== 12) h += 12;
  if (meridiem === '上午' && h === 12) h = 0;
  const pad = (v) => String(v).padStart(2, '0');
  const local = `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${mm}:${ss || '00'}${TAIPEI_OFFSET}`;
  const dt = new Date(local);
  return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
}

/**
 * 解析列表日期 '2026/11/4' → 'YYYY-MM-DD'。
 * @param {string} text
 * @returns {string|null}
 */
export function parseListDate(text) {
  const m = String(text || '').match(/(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (!m) return null;
  const pad = (v) => String(v).padStart(2, '0');
  return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
}

/**
 * 計算剩餘時間顯示用分解值。
 * @param {string} deadlineIso 到期時點 ISO
 * @param {number} nowMs 現在 epoch ms
 * @returns {{overdue:boolean, days:number, hms:string, totalMs:number}}
 */
export function countdownParts(deadlineIso, nowMs) {
  const diff = new Date(deadlineIso).getTime() - nowMs;
  const abs = Math.abs(diff);
  const totalSec = Math.floor(abs / 1000);
  const days = Math.floor(totalSec / 86400);
  const rem = totalSec % 86400;
  const pad = (v) => String(v).padStart(2, '0');
  const hms = `${pad(Math.floor(rem / 3600))}:${pad(Math.floor((rem % 3600) / 60))}:${pad(rem % 60)}`;
  return { overdue: diff < 0, days, hms, totalMs: diff };
}

/**
 * 依剩餘時間回傳顏色等級：overdue | lt24h | lt72h | ok | none
 * @param {number|null} totalMs null = 待下次系統更新
 */
export function countdownLevel(totalMs) {
  if (totalMs === null || totalMs === undefined) return 'none';
  if (totalMs < 0) return 'overdue';
  if (totalMs < 24 * 3600 * 1000) return 'lt24h';
  if (totalMs < 72 * 3600 * 1000) return 'lt72h';
  return 'ok';
}

export const SOON_WINDOW_MS = 7 * 24 * 3600 * 1000;

/**
 * 期限分桶。
 * @param {string|null} sortInstantIso 排序期限 ISO；null 表示無期限
 * @param {number} nowMs
 * @returns {'overdue'|'soon'|'later'|'none'}
 */
export function bucketOf(sortInstantIso, nowMs) {
  if (!sortInstantIso) return 'none';
  const t = new Date(sortInstantIso).getTime();
  if (t < nowMs) return 'overdue';
  if (t <= nowMs + SOON_WINDOW_MS) return 'soon';
  return 'later';
}

/**
 * 依期限分組並排序。
 * @param {Array<{sortInstant:string|null}> & any[]} rows
 * @param {number} nowMs
 * @returns {{soon:any[], later:any[], none:any[], overdue:any[]}}
 *   soon/later 依期限升冪；overdue 降冪（最近到期在前）；none 保持原序。
 *   每個 row 會寫入 bucket 屬性。
 */
export function groupAndSort(rows, nowMs) {
  const groups = { soon: [], later: [], none: [], overdue: [] };
  for (const row of rows) {
    row.bucket = bucketOf(row.sortInstant, nowMs);
    groups[row.bucket].push(row);
  }
  const asc = (a, b) => new Date(a.sortInstant).getTime() - new Date(b.sortInstant).getTime();
  groups.soon.sort(asc);
  groups.later.sort(asc);
  groups.overdue.sort(
    (a, b) => new Date(b.sortInstant).getTime() - new Date(a.sortInstant).getTime()
  );
  return groups;
}

/**
 * 時間差（日曆天）= NICS 首次公告日 − CVE 紀錄發布日（換算臺北日期）。
 * @param {string|null|undefined} firstNicsDateYMD 'YYYY-MM-DD'
 * @param {string|null|undefined} cvePublishedIso ISO instant
 * @returns {number|null} 整數天數（可為負），任一缺失回傳 null
 */
export function gapDays(firstNicsDateYMD, cvePublishedIso) {
  if (!firstNicsDateYMD || !cvePublishedIso) return null;
  const a = Date.parse(`${firstNicsDateYMD}T00:00:00Z`);
  const b = Date.parse(`${taipeiDateOf(cvePublishedIso)}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((a - b) / 86400000);
}

/**
 * 最早的非空 YMD；全空回傳 null。
 * @param {...(string|null|undefined)} ymds
 * @returns {string|null}
 */
export function earliestYMD(...ymds) {
  let min = null;
  for (const y of ymds) {
    if (y && (min === null || y < min)) min = y;
  }
  return min;
}

/**
 * 處置期限等級（表一的四種期限）：3 天、14 天、60 天、待下次系統更新；其他天數（指定期限）為 custom。
 * @param {number|null|undefined} days null 表示待下次系統更新
 * @returns {'d3'|'d14'|'d60'|'next'|'custom'}
 */
export function deadlineTier(days) {
  if (days === null || days === undefined) return 'next';
  if (days === 3) return 'd3';
  if (days === 14) return 'd14';
  if (days === 60) return 'd60';
  return 'custom';
}
