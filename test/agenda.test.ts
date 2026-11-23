import { describe, expect, it } from 'vitest';
import { dayDiff, groupByDue, nextBoundary, productName, summarize } from '../public/agenda.js';

describe('productName', () => {
  it.each([
    ['Oracle Java SE與Oracle GraalVM存在高風險安全漏洞(CVE-2026-114938)，請儘速確認並進行處置', 'Oracle Java SE與Oracle GraalVM'],
    ['Oracle多項產品存在2項高風險安全漏洞(CVE-2026-109618與CVE-2026-109619)，請儘速確認並進行處置', 'Oracle多項產品'],
    ['Barracuda電子郵件安全閘道器(Email Security Gateway)存在高風險安全漏洞(CVE-2026-116606)，請儘速確認並進行處置', 'Barracuda電子郵件安全閘道器(Email Security Gateway)'],
    ['微軟釋出115年11月份安全性更新', '微軟釋出115年11月份安全性更新'],
    ['【更新】Ivanti存在安全漏洞，請儘速更新', '【更新】Ivanti'],
  ])('%s → %s', (title, expected) => expect(productName(title)).toBe(expected));
  it('空標題不會變成空字串以外的內容', () => expect(productName('')).toBe(''));
});

describe('groupByDue / summarize', () => {
  const row = (instant: string | null, days: number | null = 14) => ({ deadline: instant ? { instant, days } : (days === null ? { instant: null, days: null } : null) });
  const today = '2026-11-22';
  const rows = [
    row('2026-11-30T23:59:59.999+08:00'), row('2026-11-22T23:59:59.999+08:00'), row('2026-12-02T23:59:59.999+08:00'),
    row('2026-11-19T23:59:59.999+08:00'), row('2026-11-21T23:59:59.999+08:00'), row('2026-11-30T23:59:59.999+08:00'),
    row(null, null), row(null),
  ];
  const groups = groupByDue(rows as any, today);
  it('依到期日升冪分組，逾期最近在前，無期限另列', () => {
    expect(groups.days.map((d) => [d.date, d.diff, d.rows.length])).toEqual([['2026-11-22', 0, 1], ['2026-11-30', 8, 2], ['2026-12-02', 10, 1]]);
    expect(groups.overdue.map((r: any) => r.due)).toEqual(['2026-11-21', '2026-11-19']);
    expect(groups.none).toHaveLength(2);
  });
  it('摘要數字', () => {
    expect(summarize(groups)).toEqual({ today: 1, soon: 0, overdue: 2, none: 2 });
    expect(summarize(groupByDue([row('2026-11-25T23:59:59.999+08:00')] as any, today)).soon).toBe(1);
  });
  it('臺北日期換算：UTC 當日 16:00 之後屬於臺北次日', () => {
    expect(groupByDue([row('2026-11-22T16:00:00Z')] as any, today).days[0].date).toBe('2026-11-23');
    expect(dayDiff('2026-12-31', '2027-01-01')).toBe(1);
  });
});

describe('nextBoundary', () => {
  const now = Date.parse('2026-11-22T10:00:00+08:00');
  it('取最近尚未到期的期限', () => {
    expect(nextBoundary([{ deadline: { instant: '2026-11-22T23:59:59.999+08:00' } }, { deadline: { instant: '2026-11-22T12:00:00+08:00' } }] as any, now))
      .toBe(Date.parse('2026-11-22T12:00:00+08:00'));
  });
  it('沒有更近的期限時回傳臺北午夜', () => {
    expect(nextBoundary([{ deadline: { instant: '2026-11-25T23:59:59.999+08:00' } }, { deadline: null }] as any, now)).toBe(Date.parse('2026-11-23T00:00:00+08:00'));
  });
});
