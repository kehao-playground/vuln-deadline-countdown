import { describe, expect, it, vi } from 'vitest';
import { runCveFetch, selectChangedFirstSeen, selectPendingCves } from '../src/sync';

describe('selectPendingCves', () => {
  const now = Date.parse('2026-11-21T12:00:00Z');
  it('依狀態、24 小時與 60 天規則篩選，期限優先再按日期和 CVE 排序', () => {
    const deadlines = [
      { cve: 'deadline-no-record', min_pub: '2026-11-20T00:00:00+08:00' },
      { cve: 'deadline-retry', min_pub: '2026-11-20T00:00:00+08:00' },
      { cve: 'deadline-ok', min_pub: '2026-11-20T00:00:00+08:00' },
    ];
    const first = [
      { cve: 'new-b', first_nics_date: '2026-11-20' },
      { cve: 'new-a', first_nics_date: '2026-11-20' },
      { cve: 'error', first_nics_date: '2026-11-19' },
      { cve: 'old', first_nics_date: '2026-09-21' },
      { cve: 'recent-exact', first_nics_date: '2026-09-22' },
      { cve: 'fresh-404', first_nics_date: '2026-11-21' },
      { cve: 'exact-24h', first_nics_date: '2026-11-21' },
      { cve: 'deadline-ok', first_nics_date: '2026-11-21' },
    ];
    const records = [
      { cve: 'deadline-ok', status: 'ok', fetched_at: '2026-11-01T00:00:00.000Z' },
      { cve: 'deadline-retry', status: 'not_found', fetched_at: '2026-11-19T00:00:00.000Z' },
      { cve: 'error', status: 'error', fetched_at: '2026-11-21T11:59:59.000Z' },
      { cve: 'old', status: 'not_found', fetched_at: '2026-11-19T00:00:00.000Z' },
      { cve: 'recent-exact', status: 'not_found', fetched_at: '2026-11-19T00:00:00.000Z' },
      { cve: 'fresh-404', status: 'not_found', fetched_at: '2026-11-21T00:00:00.000Z' },
      { cve: 'exact-24h', status: 'not_found', fetched_at: '2026-11-20T12:00:00.000Z' },
      { cve: 'outside-universe', status: 'error', fetched_at: null },
    ];
    expect(selectPendingCves(deadlines, first, records, now).map((row) => row.cve))
      .toEqual(['deadline-no-record', 'deadline-retry', 'new-a', 'new-b', 'error', 'recent-exact']);
  });
  it('所有紀錄皆 ok 或未到重試時間時無待抓項目', () => {
    expect(selectPendingCves([], [{ cve: 'a', first_nics_date: '2026-11-21' }],
      [{ cve: 'a', status: 'ok', fetched_at: '2026-11-21T00:00:00Z' }], now)).toEqual([]);
  });
  it('無待抓項目時不寫入也不重建快照', async () => {
    const prepare = vi.fn((query: string) => ({ query }));
    const batch = vi.fn(async () => [
      { results: [] },
      { results: [{ cve: 'a', first_nics_date: '2026-11-21' }] },
      { results: [{ cve: 'a', status: 'ok', fetched_at: '2026-11-21T00:00:00.000Z' }] },
    ]);
    const env = { DB: { prepare, batch } } as unknown as Env;
    expect(await runCveFetch(env)).toEqual({ fetched: 0, ok: 0, notFound: 0, errors: 0, pendingLeft: 0 });
    expect(prepare).toHaveBeenCalledTimes(3);
    expect(batch).toHaveBeenCalledTimes(1);
  });
});

describe('selectChangedFirstSeen', () => {
  it('只回傳新增或任一欄位有變動的項目', () => {
    const base = { cve: 'a', firstNicsDate: '2026-11-01', firstAlias: 'alias', firstTitle: 'title', titleCount: 2 };
    const old = { cve: 'a', first_nics_date: '2026-11-01', first_alias: 'alias', first_title: 'title', title_count: 2 };
    expect(selectChangedFirstSeen([base], [old])).toEqual([]);
    for (const change of [{ firstNicsDate: '2026-10-31' }, { firstAlias: 'new' }, { firstTitle: 'new' }, { titleCount: 3 }]) {
      expect(selectChangedFirstSeen([{ ...base, ...change }], [old])).toHaveLength(1);
    }
    expect(selectChangedFirstSeen([{ ...base, cve: 'new' }], [old])).toHaveLength(1);
  });
});
