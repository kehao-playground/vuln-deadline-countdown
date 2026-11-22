// 「CVE 紀錄發布 → NICS 首次公告」時間差統計。Worker 與瀏覽器共用。

const HISTOGRAM_BUCKETS = [
  { key: 'd0', label: '同日', min: 0, max: 0 },
  { key: 'd1_3', label: '1–3 天', min: 1, max: 3 },
  { key: 'd4_7', label: '4–7 天', min: 4, max: 7 },
  { key: 'd8_14', label: '8–14 天', min: 8, max: 14 },
  { key: 'd15_30', label: '15–30 天', min: 15, max: 30 },
  { key: 'd31_90', label: '31–90 天', min: 31, max: 90 },
  { key: 'd91_365', label: '91–365 天', min: 91, max: 365 },
];

// 回報值四捨五入到小數第 2 位（1.75 須保留兩位）
function round2(x) {
  return Math.round(x * 100) / 100;
}

// 百分位：numpy 預設（type 7）線性內插
function percentile(sorted, p) {
  const n = sorted.length;
  if (n === 0) return null;
  const h = (n - 1) * p;
  const lo = Math.floor(h);
  const frac = h - lo;
  if (frac === 0 || lo + 1 >= n) return round2(sorted[lo]);
  return round2(sorted[lo] + frac * (sorted[lo + 1] - sorted[lo]));
}

/**
 * 時間差統計。
 * @param {Array<number|{gap:number, year?:number|string}>} rows gap 天數（可為負）；
 *   物件列另帶 year（firstNicsDate 的年份）供 byYear 分組
 * @param {{oldThresholdDays?: number}} opts
 * @returns {{excludedOld:number, recordLater:number, n:number, min:number|null, max:number|null,
 *   median:number|null, p25:number|null, p75:number|null, p90:number|null,
 *   histogram:Array<{key:string,label:string,count:number}>,
 *   byYear:Array<{year:string,n:number,median:number|null,recordLater:number}>}}
 */
export function gapStats(rows, { oldThresholdDays = 365 } = {}) {
  const entries = (rows ?? [])
    .map((r) => (typeof r === 'number' ? { gap: r } : r))
    .filter((r) => r && typeof r.gap === 'number' && Number.isFinite(r.gap));

  const old = entries.filter((r) => r.gap > oldThresholdDays);
  const later = entries.filter((r) => r.gap <= oldThresholdDays && r.gap < 0);
  const main = entries.filter((r) => r.gap >= 0 && r.gap <= oldThresholdDays);
  const sorted = main.map((r) => r.gap).sort((a, b) => a - b);
  const n = sorted.length;

  const histogram = HISTOGRAM_BUCKETS.map((b) => ({
    key: b.key,
    label: b.label,
    count: main.filter((r) => r.gap >= b.min && r.gap <= b.max).length,
  }));

  const byYearMap = new Map();
  for (const r of [...main, ...later]) {
    if (r.year === undefined || r.year === null) continue;
    const y = String(r.year);
    if (!byYearMap.has(y)) byYearMap.set(y, { gaps: [], recordLater: 0 });
    if (r.gap < 0) byYearMap.get(y).recordLater++;
    else byYearMap.get(y).gaps.push(r.gap);
  }
  const byYear = [...byYearMap.keys()].sort().map((year) => {
    const group = byYearMap.get(year);
    const gaps = group.gaps.slice().sort((a, b) => a - b);
    return { year, n: gaps.length, median: percentile(gaps, 0.5), recordLater: group.recordLater };
  });

  return {
    excludedOld: old.length,
    recordLater: later.length,
    n,
    min: n ? sorted[0] : null,
    max: n ? sorted[n - 1] : null,
    median: percentile(sorted, 0.5),
    p25: percentile(sorted, 0.25),
    p75: percentile(sorted, 0.75),
    p90: percentile(sorted, 0.9),
    histogram,
    byYear,
  };
}
