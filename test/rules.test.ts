import { describe, it, expect } from 'vitest';
import {
  table1,
  parseDeadlineLabel,
  deadlineInstant,
  parsePublishUp,
  taipeiDateOf,
  addDaysYMD,
  NEXT_UPDATE_LABEL,
  bucketOf,
  groupAndSort,
  deadlineTier,
} from '../public/rules.js';

describe('表一查詢（16 列全測）', () => {
  const rows: [string, string, string, string, number | null, number][] = [
    // exposed, kev, automatable, impact, days, 類型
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
  it.each(rows)('exposed=%s kev=%s auto=%s impact=%s → %s 天（類型 %i）',
    (exposed, kev, automatable, impact, days, type) => {
      const r = table1({ exposed, kev, automatable, impact } as never);
      expect(r).not.toBeNull();
      expect(r!.days).toBe(days);
      expect(r!.type).toBe(type);
      expect(r!.label).toBe(days === null ? NEXT_UPDATE_LABEL : `${days}天`);
    });
});

describe('期限標籤解析', () => {
  it('解析「3天」', () => {
    expect(parseDeadlineLabel('3天')).toEqual({ days: 3, label: '3天' });
  });
  it('解析「待下次系統更新」', () => {
    expect(parseDeadlineLabel('待下次系統更新')).toEqual({ days: null, label: NEXT_UPDATE_LABEL });
  });
});

describe('期限計算', () => {
  it('知悉日 2026-11-18 + 3 天 → 2026-11-21T23:59:59.999+08:00', () => {
    // publishUp 2026/11/18 下午 02:07:44 → 知悉日 2026-11-18
    expect(deadlineInstant('2026-11-18', 3)).toBe('2026-11-21T15:59:59.999Z');
  });
  it('知悉日可覆寫', () => {
    expect(deadlineInstant('2026-11-20', 14)).toBe('2026-12-04T15:59:59.999Z');
  });
  it('待下次系統更新回傳 null', () => {
    expect(deadlineInstant('2026-11-18', null)).toBeNull();
  });
  it('跨月加天', () => {
    expect(addDaysYMD('2026-11-28', 60)).toBe('2027-01-27');
  });
});

describe('publishUp 解析', () => {
  it('下午 02:07:44 → 14:07:44 +08:00', () => {
    expect(parsePublishUp('2026/11/18 下午 02:07:44')).toBe('2026-11-18T06:07:44.000Z');
  });
  it('上午 10:41:27', () => {
    expect(parsePublishUp('2026/11/4 上午 10:41:27')).toBe('2026-11-04T02:41:27.000Z');
  });
  it('上午 12:xx → 00:xx', () => {
    expect(parsePublishUp('2026/11/4 上午 12:30:00')).toBe('2026-11-03T16:30:00.000Z');
  });
  it('下午 12:xx → 12:xx', () => {
    expect(parsePublishUp('2026/11/4 下午 12:30:00')).toBe('2026-11-04T04:30:00.000Z');
  });
});

describe('bucketOf', () => {
  const now = Date.parse('2026-11-21T00:00:00.000Z');
  const iso = (ms: number) => new Date(ms).toISOString();
  it('null → none', () => expect(bucketOf(null, now)).toBe('none'));
  it('now−1ms → overdue', () => expect(bucketOf(iso(now - 1), now)).toBe('overdue'));
  it('恰好 now → soon', () => expect(bucketOf(iso(now), now)).toBe('soon'));
  it('now+7d → soon', () =>
    expect(bucketOf(iso(now + 7 * 86400000), now)).toBe('soon'));
  it('now+7d+1ms → later', () =>
    expect(bucketOf(iso(now + 7 * 86400000 + 1), now)).toBe('later'));
});

describe('groupAndSort', () => {
  const now = Date.parse('2026-11-21T00:00:00.000Z');
  const iso = (ms: number) => new Date(ms).toISOString();
  it('soon/later 升冪、overdue 降冪、none 保序', () => {
    const rows = [
      { id: 'a', sortInstant: iso(now + 5 * 86400000) },
      { id: 'b', sortInstant: iso(now + 9 * 86400000) },
      { id: 'c', sortInstant: iso(now - 86400000) },
      { id: 'd', sortInstant: null },
      { id: 'e', sortInstant: iso(now + 86400000) },
      { id: 'f', sortInstant: iso(now + 8 * 86400000) },
      { id: 'g', sortInstant: iso(now - 1000) },
      { id: 'h', sortInstant: null },
    ];
    const g = groupAndSort(rows as never[], now);
    expect(g.soon.map((r) => r.id)).toEqual(['e', 'a']);
    expect(g.later.map((r) => r.id)).toEqual(['f', 'b']);
    expect(g.overdue.map((r) => r.id)).toEqual(['g', 'c']);
    expect(g.none.map((r) => r.id)).toEqual(['d', 'h']);
  });
});

describe('臺北日期', () => {
  it('UTC 前一日 16:00 之後算臺北當日', () => {
    expect(taipeiDateOf('2026-11-18T06:07:44.000Z')).toBe('2026-11-18');
    expect(taipeiDateOf('2026-11-18T15:59:59.999Z')).toBe('2026-11-18');
    expect(taipeiDateOf('2026-11-18T16:00:00.000Z')).toBe('2026-11-19');
  });
});

describe('deadlineTier', () => {
  it('表一四種期限', () => {
    expect(deadlineTier(3)).toBe('d3');
    expect(deadlineTier(14)).toBe('d14');
    expect(deadlineTier(60)).toBe('d60');
    expect(deadlineTier(null)).toBe('next');
    expect(deadlineTier(undefined)).toBe('next');
  });
  it('其他天數（指定期限）為 custom', () => {
    expect(deadlineTier(7)).toBe('custom');
  });
});
