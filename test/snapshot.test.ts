import { describe, expect, it } from 'vitest';
import { assembleSnapshot, isCurrentSnapshot, SNAPSHOT_VERSION } from '../src/snapshot';

describe('isCurrentSnapshot', () => {
  it('只接受版本相符且結構完整的快照', () => {
    const snapshot = { version: SNAPSHOT_VERSION, builtAt: '2026-11-20', vulns: {}, stats: {} };
    expect(isCurrentSnapshot(snapshot)).toBe(true);
    expect(isCurrentSnapshot({ ...snapshot, version: 1 })).toBe(false);
    expect(isCurrentSnapshot({ ...snapshot, version: undefined })).toBe(false);
    expect(isCurrentSnapshot({ ...snapshot, builtAt: null })).toBe(false);
    expect(isCurrentSnapshot({ ...snapshot, stats: null })).toBe(false);
    expect(isCurrentSnapshot(null)).toBe(false);
  });
});

describe('assembleSnapshot', () => {
  it('組合每個 CVE、無 CVE 公告及統計覆蓋率', () => {
    const deadline = {
      alias: 'a', exposed_days: 3, exposed_label: '3天', unexposed_days: 60,
      unexposed_label: '60天', specified: 0, kev: null, automatable: null,
      impact: null, table_mismatch: 0,
    };
    const result = assembleSnapshot({
      meta: [{ key: 'last_sync_at', value: 'today' }],
      announcements: [
        { alias: 'a', title: 'Oracle Backup', url: '/a', published_at: '2026-11-18T00:00:00+08:00', parse_status: 'ok', platforms: '' },
        { alias: 'b', title: 'Linux', url: '/b', published_at: '2026-11-19T00:00:00+08:00', parse_status: 'ok', platforms: null },
      ],
      deadlines: [{ ...deadline, cve: 'CVE-1' }, { ...deadline, cve: 'CVE-2' }],
      records: [
        { cve: 'CVE-1', status: 'ok', date_published: '2026-10-20T00:00:00Z', assigner: 'php', affected: '[{"vendor":"PHP Group","product":"PHP"}]' },
        { cve: 'CVE-2', status: 'not_found', date_published: null, assigner: null, affected: null },
      ],
      firstSeen: [
        { cve: 'CVE-1', first_nics_date: '2026-10-22' },
        { cve: 'CVE-3', first_nics_date: '2026-11-01' },
      ],
    }, '2026-11-20T00:00:00Z');
    expect(result.vulns.items[0]).toMatchObject({ cve: 'CVE-1', categories: ['php'], categorySource: 'cve', firstNicsDate: '2026-10-22', gapDays: 2 });
    expect(result.vulns.items[1]).toMatchObject({ cve: 'CVE-2', categories: ['backup'], categorySource: 'announcement' });
    expect(result.vulns.items[2]).toMatchObject({ cve: null, categories: ['linux'], categorySource: 'announcement' });
    expect(result.stats.coverage).toEqual({ total: 3, withRecord: 1, pending: 1, notFound: 1 });
    expect(result.stats.stats.n).toBe(1);
  });
});
