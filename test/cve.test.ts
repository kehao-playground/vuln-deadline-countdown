import { describe, it, expect } from 'vitest';
import { parseCveRecord } from '../src/cve';
import { extractNextData, walkAllListItems, buildFirstSeen } from '../src/parse';
import recIvanti from './fixtures/rec-CVE-2026-121653.json?raw';
import recMs from './fixtures/rec-CVE-2026-124194.json?raw';
import recPhp from './fixtures/rec-CVE-2026-109618.json?raw';
import listFixture from './fixtures/page.html?raw';

describe('parseCveRecord', () => {
  it('Ivanti：datePublished / assigner / state / affected', () => {
    const r = parseCveRecord(JSON.parse(recIvanti));
    expect(r.datePublished).toBe('2026-11-10T15:28:19.820Z');
    expect(r.assigner).toBe('ivanti');
    expect(r.state).toBe('PUBLISHED');
    expect(r.affected).toEqual([{ vendor: 'ivanti', product: 'Endpoint Manager' }]);
  });

  it('Microsoft：多筆 affected', () => {
    const r = parseCveRecord(JSON.parse(recMs));
    expect(r.datePublished).toBe('2026-11-10T18:22:22.493Z');
    expect(r.assigner).toBe('microsoft');
    expect(r.affected.length).toBeGreaterThanOrEqual(3);
    expect(r.affected[0].product).toContain('Microsoft 365 Apps');
  });

  it('PHP：PHP Group / PHP', () => {
    const r = parseCveRecord(JSON.parse(recPhp));
    expect(r.datePublished).toBe('2026-10-21T13:48:34.845Z');
    expect(r.assigner).toBe('php');
    expect(r.affected).toEqual([{ vendor: 'PHP Group', product: 'PHP' }]);
  });

  it('cna 無 affected 時回退 adp', () => {
    const synthetic = {
      cveMetadata: { datePublished: '2026-01-01T00:00:00Z', assignerShortName: 'x', state: 'PUBLISHED' },
      containers: {
        cna: { affected: [] },
        adp: [{ affected: [{ vendor: 'AdpVendor', product: 'AdpProduct' }] }],
      },
    };
    const r = parseCveRecord(synthetic);
    expect(r.affected).toEqual([{ vendor: 'AdpVendor', product: 'AdpProduct' }]);
  });

  it('affected 上限 20 筆', () => {
    const synthetic = {
      cveMetadata: { state: 'PUBLISHED' },
      containers: {
        cna: { affected: Array.from({ length: 30 }, (_, i) => ({ vendor: 'v', product: `p${i}` })) },
      },
    };
    expect(parseCveRecord(synthetic).affected).toHaveLength(20);
  });

  it('壞輸入 → 全 null/空', () => {
    const r = parseCveRecord(null);
    expect(r.datePublished).toBeNull();
    expect(r.affected).toEqual([]);
  });
});

describe('buildFirstSeen', () => {
  const { items } = walkAllListItems(extractNextData(listFixture));
  const rows = buildFirstSeen(items);
  const byCve = new Map(rows.map((r) => [r.cve, r]));

  it('總列數與不重複 CVE 數', () => {
    expect(rows.length).toBe(512); // 含標題「CVE-A至CVE-B」範圍展開
  });

  it('CVE-2026-109618 首次出現於 2026/10/22 的 PHP 公告、共 2 則標題', () => {
    const r = byCve.get('CVE-2026-109618');
    expect(r).toBeDefined();
    expect(r!.firstNicsDate).toBe('2026-10-22');
    expect(r!.titleCount).toBe(2);
    expect(r!.firstTitle).toContain('PHP');
  });

  it('所有列都有合法 YMD 與 title_count ≥ 1', () => {
    expect(rows.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.firstNicsDate) && r.titleCount >= 1)).toBe(true);
  });
});
