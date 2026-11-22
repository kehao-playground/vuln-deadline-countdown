import { describe, it, expect } from 'vitest';
import { gapStats } from '../public/stats.js';
import { gapDays, earliestYMD } from '../public/rules.js';

describe('gapDays', () => {
  it('同日曆天計算', () => {
    expect(gapDays('2026-11-18', '2026-11-10T15:28:19.820Z')).toBe(8);
  });
  it('CVE 紀錄發布日換算臺北日期（UTC 16:30 → 臺北次日）', () => {
    expect(gapDays('2026-11-18', '2026-11-10T16:30:00Z')).toBe(7);
  });
  it('NICS 早於 CVE 紀錄發布日 → 負數', () => {
    expect(gapDays('2026-11-05', '2026-11-10T00:00:00Z')).toBe(-5);
  });
  it('任一缺失 → null', () => {
    expect(gapDays(null, '2026-11-10T00:00:00Z')).toBeNull();
    expect(gapDays('2026-11-18', null)).toBeNull();
    expect(gapDays(undefined, undefined)).toBeNull();
  });
});

describe('earliestYMD', () => {
  it('取最小非空', () => {
    expect(earliestYMD('2026-11-18', '2026-10-22', '2026-12-01')).toBe('2026-10-22');
  });
  it('忽略 null/undefined/空字串', () => {
    expect(earliestYMD(null, '2026-11-18', undefined, '')).toBe('2026-11-18');
  });
  it('全空 → null', () => {
    expect(earliestYMD(null, undefined, '')).toBeNull();
    expect(earliestYMD()).toBeNull();
  });
});

describe('gapStats', () => {
  it('[1,2,3,4] → median 2.5 / p25 1.75 / p75 3.25（type-7 內插）', () => {
    const s = gapStats([1, 2, 3, 4]);
    expect(s.n).toBe(4);
    expect(s.median).toBe(2.5);
    expect(s.p25).toBe(1.75);
    expect(s.p75).toBe(3.25);
    expect(s.min).toBe(1);
    expect(s.max).toBe(4);
    expect(s.excludedOld).toBe(0);
  });

  it('奇數筆 [5,1,3] → median 3', () => {
    const s = gapStats([5, 1, 3]);
    expect(s.median).toBe(3);
    expect(s.n).toBe(3);
  });

  it('[2, 400] → 排除舊 CVE（>365 天）', () => {
    const s = gapStats([2, 400]);
    expect(s.excludedOld).toBe(1);
    expect(s.n).toBe(1);
    expect(s.median).toBe(2);
  });

  it('histogram 邊界值分桶', () => {
    const s = gapStats([0, 1, 3, 4, 7, 8, 14, 15, 30, 31, 90, 91, 365]);
    expect(s.histogram.map((b) => b.key)).toEqual(['d0', 'd1_3', 'd4_7', 'd8_14', 'd15_30', 'd31_90', 'd91_365']);
    const byLabel = Object.fromEntries(s.histogram.map((b) => [b.label, b.count]));
    expect(byLabel['同日']).toBe(1); // 0
    expect(byLabel['1–3 天']).toBe(2); // 1, 3
    expect(byLabel['4–7 天']).toBe(2); // 4, 7
    expect(byLabel['8–14 天']).toBe(2); // 8, 14
    expect(byLabel['15–30 天']).toBe(2); // 15, 30
    expect(byLabel['31–90 天']).toBe(2); // 31, 90
    expect(byLabel['91–365 天']).toBe(2); // 91, 365
    expect(s.n).toBe(13);
  });

  it('byYear 依年度分組取中位數', () => {
    const s = gapStats([
      { gap: 5, year: '2025' },
      { gap: 15, year: '2025' },
      { gap: 10, year: '2026' },
      { gap: 20, year: '2026' },
      { gap: 30, year: '2026' },
    ]);
    expect(s.byYear).toEqual([
      { year: '2025', n: 2, median: 10, recordLater: 0 },
      { year: '2026', n: 3, median: 20, recordLater: 0 },
    ]);
  });

  it('排除負數後 [0,2,4,6]：P25=0+0.75×2=1.5，P75=4+0.25×2=4.5', () => {
    const s = gapStats([-741, -1, 0, 2, 4, 6, 400]);
    expect(s).toMatchObject({ n: 4, min: 0, max: 6, median: 3, p25: 1.5, p75: 4.5, p90: 5.4, recordLater: 2, excludedOld: 1 });
    expect(s.histogram.map((bucket) => bucket.count)).toEqual([1, 1, 2, 0, 0, 0, 0]);
  });

  it('僅負數的年份仍顯示，舊資料不列入年份', () => {
    const s = gapStats([{ gap: -741, year: 2023 }, { gap: -1, year: 2023 }, { gap: -2, year: 2024 },
      { gap: 0, year: 2024 }, { gap: 2, year: 2024 }, { gap: 400, year: 2022 }]);
    expect(s.byYear).toEqual([
      { year: '2023', n: 0, median: null, recordLater: 2 },
      { year: '2024', n: 2, median: 1, recordLater: 1 },
    ]);
    expect(s.recordLater).toBe(3);
    expect(s.excludedOld).toBe(1);
  });

  it('空輸入 → n 0、統計 null', () => {
    const s = gapStats([]);
    expect(s.n).toBe(0);
    expect(s.median).toBeNull();
    expect(s.excludedOld).toBe(0);
  });
});
