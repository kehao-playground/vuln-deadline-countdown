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

/**
 * 同一公告內、在目前檢視下期限 instant 相同的列合成一張卡；期限不同的 CVE 仍各自成卡。
 * 回傳的卡片保留第一列的欄位（item、entry、deadline…），並加上 items／entries（全部 CVE）、
 * isNew（任一為新即為新）與 siblings（同公告但在其他卡片的 CVE 數）。
 */
export function mergeCards(rows) {
  const byKey = new Map();
  for (const row of rows) {
    const key = `${row.item.alias}|${row.deadline ? row.deadline.instant ?? 'next' : 'none'}`;
    const card = byKey.get(key);
    if (card) { card.items.push(row.item); card.entries.push(row.entry); card.isNew = card.isNew || row.isNew; }
    else byKey.set(key, { ...row, items: [row.item], entries: [row.entry] });
  }
  const cards = [...byKey.values()], perAlias = new Map();
  for (const card of cards) perAlias.set(card.item.alias, (perAlias.get(card.item.alias) ?? 0) + card.items.length);
  for (const card of cards) card.siblings = perAlias.get(card.item.alias) - card.items.length;
  return cards;
}

/** 卡片在指定檢視下的處置狀態；成員狀態不一致時回傳 'mixed'。 */
export function cardStatus(card, view) {
  const statuses = new Set(card.entries.map((entry) => entry.status?.[view] ?? 'open'));
  return statuses.size === 1 ? [...statuses][0] : 'mixed';
}

/** 卡片的所有分類（聯集，保留順序）。 */
export function cardCategories(card) {
  return [...new Set(card.items.flatMap((item) => item.categories ?? []))];
}
