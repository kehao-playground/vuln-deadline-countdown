// 依到期日分組的清單（agenda）所需的純函式，供 app.js 與測試共用。
import { taipeiDateOf } from './rules.js';

const utc = (ymd) => { const [y, m, d] = ymd.split('-').map(Number); return Date.UTC(y, m - 1, d); };

/** 兩個 YYYY-MM-DD 之間的日曆天數（to − from）。 */
export function dayDiff(fromYMD, toYMD) {
  return Math.round((utc(toYMD) - utc(fromYMD)) / 86400000);
}

/**
 * 從 NICS 公告標題抽出產品名稱，去掉「存在…漏洞」「，請儘速…」與 CVE 括號等樣板文字。
 * 抽不出內容時回傳原標題。
 */
export function productName(title) {
  const name = String(title ?? '')
    .replace(/存在[^，]*?漏洞.*$/, '')
    .replace(/\((CVE-[^)]*)\)/g, '')
    .replace(/，請.*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return name || String(title ?? '');
}

/**
 * 將列（含 deadline.instant）依臺北到期日分組。
 * @param {Array<{deadline:{instant:string|null,days:number|null}|null}>} rows
 * @param {string} todayYMD
 * @returns {{days:Array<{date:string,diff:number,rows:any[]}>, overdue:any[], none:any[]}}
 *   days 依日期升冪；overdue 最近到期在前；none 為無固定期限（待下次更新、待評估）。
 */
export function groupByDue(rows, todayYMD) {
  const byDate = new Map(), overdue = [], none = [];
  for (const row of rows) {
    const instant = row.deadline?.instant;
    if (!instant) { none.push(row); continue; }
    row.due = taipeiDateOf(instant);
    row.diff = dayDiff(todayYMD, row.due);
    if (row.diff < 0) { overdue.push(row); continue; }
    if (!byDate.has(row.due)) byDate.set(row.due, []);
    byDate.get(row.due).push(row);
  }
  const days = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => ({ date, diff: dayDiff(todayYMD, date), rows: list }));
  overdue.sort((a, b) => b.due.localeCompare(a.due));
  return { days, overdue, none };
}

/** 摘要數字：今天到期、1–7 天內到期、已逾期、無固定期限。 */
export function summarize(groups) {
  const soonRows = groups.days.filter((day) => day.diff >= 1 && day.diff <= 7);
  return {
    today: groups.days.find((day) => day.diff === 0)?.rows.length ?? 0,
    soon: soonRows.reduce((sum, day) => sum + day.rows.length, 0),
    overdue: groups.overdue.length,
    none: groups.none.length,
  };
}

/** 下一個需要重新分組的時間點：最近一個尚未到期的期限，或臺北時間下一個午夜。 */
export function nextBoundary(rows, nowMs) {
  const taipeiNow = new Date(nowMs + 8 * 3600000);
  const midnight = Date.UTC(taipeiNow.getUTCFullYear(), taipeiNow.getUTCMonth(), taipeiNow.getUTCDate() + 1) - 8 * 3600000;
  let next = midnight;
  for (const row of rows) {
    const instant = row.deadline?.instant ? new Date(row.deadline.instant).getTime() : null;
    if (instant && instant > nowMs && instant < next) next = instant;
  }
  return next;
}
