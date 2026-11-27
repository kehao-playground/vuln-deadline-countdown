import { describe, it, expect } from 'vitest';
import { extractNextData, listAnnouncements, parseDetail, parseCveBlocks, titleCves } from '../src/parse';
import pageHtml from './fixtures/page.html?raw';
import d2Html from './fixtures/d2.html?raw';
import detailHtml from './fixtures/detail.html?raw';
import veeamHtml from './fixtures/veeam.html?raw';
import brotliHtml from './fixtures/brotli.html?raw';
import phpHtml from './fixtures/php.html?raw';
import postgresqlHtml from './fixtures/postgresql.html?raw';

describe('listAnnouncements', () => {
  const nextData = extractNextData(pageHtml);
  const { items, totalWalked } = listAnnouncements(nextData);

  it('走訪到全部 380 個項目', () => {
    expect(totalWalked).toBe(380);
  });

  it('包含 11/19 Oracle 公告', () => {
    const oracle = items.find((i) => i.alias === '999c6ab5-47d8-4be5-a3d8-9478eb9f231f');
    expect(oracle).toBeDefined();
    expect(oracle!.date).toBe('2026-11-19');
    expect(oracle!.url).toBe(
      'https://www.nics.nat.gov.tw/core_business/information_security_information_sharing/Vulnerability_Alert_Announcements/999c6ab5-47d8-4be5-a3d8-9478eb9f231f'
    );
  });

  it('排除 2026/11/06 以前的公告', () => {
    expect(items.every((i) => i.date >= '2026-11-06')).toBe(true);
  });

  it('全部為漏洞警訊公告路徑', () => {
    expect(
      items.every((i) =>
        i.link.includes('/Vulnerability_Alert_Announcements/')
      )
    ).toBe(true);
  });
});

describe('parseDetail：Ivanti 兩層期限', () => {
  const d = parseDetail(d2Html);
  it('基本欄位', () => {
    expect(d.alias).toBe('ed40996f-53d4-4182-be73-0d2d196672ce');
    expect(d.status).toBe('ok');
    expect(d.publishUp).toBe('2026-11-18T06:07:44.000Z');
  });
  it('CVE-2026-121653 期限與指標', () => {
    expect(d.cves).toHaveLength(1);
    const c = d.cves[0];
    expect(c.cve).toBe('CVE-2026-121653');
    expect(c.specified).toBe(false);
    expect(c.exposed).toEqual({ days: 3, label: '3天' });
    expect(c.unexposed).toEqual({ days: 60, label: '60天' });
    expect(c.indicators).toEqual({ kev: '否', automatable: '是', impact: '完全控制' });
    // 曝露 Y/N/Y/完全 → 類型 5 = 3 天；未曝露 N/N/Y/完全 → 類型 13 = 60 天
    expect(c.tableMismatch).toBe(false);
  });
  it('影響平台', () => {
    expect(d.platforms).toContain('Ivanti Endpoint Manager 2024 SU7');
    expect(d.platforms).not.toContain('處置建議');
  });
});

describe('parseDetail：Oracle 指定期限', () => {
  const d = parseDetail(detailHtml);
  it('CVE-2026-114938 specified 3天', () => {
    expect(d.status).toBe('ok');
    const c = d.cves[0];
    expect(c.cve).toBe('CVE-2026-114938');
    expect(c.specified).toBe(true);
    expect(c.exposed).toEqual({ days: 3, label: '3天' });
    expect(c.unexposed).toEqual({ days: 3, label: '3天' });
    expect(c.indicators).toBeNull();
  });
  it('影響平台', () => {
    expect(d.platforms).toContain('Oracle Java SE');
    expect(d.platforms).toContain('Oracle GraalVM Enterprise Edition');
  });
});

describe('parseDetail：Veeam 多 CVE', () => {
  const d = parseDetail(veeamHtml);
  it('三個 CVE', () => {
    expect(d.status).toBe('ok');
    expect(d.cves.map((c) => c.cve)).toEqual([
      'CVE-2023-22793',
      'CVE-2026-107238',
      'CVE-2026-107239',
    ]);
  });
  it('CVE-2023-22793：曝露 3 天／未曝露 60 天', () => {
    const c = d.cves[0];
    expect(c.exposed).toEqual({ days: 3, label: '3天' });
    expect(c.unexposed).toEqual({ days: 60, label: '60天' });
    expect(c.indicators).toEqual({ kev: '否', automatable: '是', impact: '完全控制' });
    expect(c.tableMismatch).toBe(false);
  });
  it('CVE-2026-107238：曝露 14 天／未曝露 待下次系統更新', () => {
    const c = d.cves[1];
    expect(c.exposed).toEqual({ days: 14, label: '14天' });
    expect(c.unexposed).toEqual({ days: null, label: '待下次系統更新' });
    expect(c.indicators).toEqual({ kev: '否', automatable: '否', impact: '完全控制' });
    expect(c.tableMismatch).toBe(false);
  });
  it('CVE-2026-107239：同 107238', () => {
    const c = d.cves[2];
    expect(c.exposed).toEqual({ days: 14, label: '14天' });
    expect(c.unexposed).toEqual({ days: null, label: '待下次系統更新' });
    expect(c.tableMismatch).toBe(false);
  });
});

describe('parseCveBlocks：邊界情形', () => {
  it('兩層期限順序顛倒（未曝露在前）', () => {
    const text =
      '【CVE-2026-10001】\n-弱點處置期限：未曝露於公眾網路=>14天 | 曝露於公眾網路=>3天';
    const cves = parseCveBlocks(text);
    expect(cves).toHaveLength(1);
    expect(cves[0].exposed).toEqual({ days: 3, label: '3天' });
    expect(cves[0].unexposed).toEqual({ days: 14, label: '14天' });
    expect(cves[0].specified).toBe(false);
  });

  it('曝露側為待下次系統更新', () => {
    const text =
      '【CVE-2026-10002】\n-弱點處置期限：曝露於公眾網路=>待下次系統更新 | 未曝露於公眾網路=>60天';
    const cves = parseCveBlocks(text);
    expect(cves).toHaveLength(1);
    expect(cves[0].exposed).toEqual({ days: null, label: '待下次系統更新' });
    expect(cves[0].unexposed).toEqual({ days: 60, label: '60天' });
  });
});

describe('parseDetail：Google Brotli 無期限', () => {
  const d = parseDetail(brotliHtml);
  it('no_deadline，CVE 取自標題', () => {
    expect(d.status).toBe('no_deadline');
    expect(d.cves.map((c) => c.cve)).toEqual(['CVE-2026-111497']);
    expect(d.cves[0].exposed).toBeNull();
    expect(d.cves[0].specified).toBe(false);
  });
});

describe('parseDetail：PHP 一個【】內列多個 CVE', () => {
  const d = parseDetail(phpHtml);
  it('七個 CVE 共用同一組期限', () => {
    expect(d.status).toBe('ok');
    expect(d.cves.map((c) => c.cve)).toEqual([
      'CVE-2026-115560',
      'CVE-2026-126714',
      'CVE-2026-129182',
      'CVE-2026-129289',
      'CVE-2026-129474',
      'CVE-2026-129481',
      'CVE-2026-129496',
    ]);
    for (const c of d.cves) {
      expect(c.specified).toBe(false);
      expect(c.exposed).toEqual({ days: 14, label: '14天' });
      expect(c.unexposed).toEqual({ days: null, label: '待下次系統更新' });
      expect(c.indicators).toEqual({ kev: '否', automatable: '否', impact: '完全控制' });
      expect(c.tableMismatch).toBe(false);
    }
  });
  it('影響平台', () => {
    expect(d.platforms).toContain('【PHP】');
    expect(d.platforms).toContain('8.5.0至8.5.13(不含)版本');
  });
});

describe('parseDetail：PostgreSQL「上述 32 項」＋範圍寫法', () => {
  const d = parseDetail(postgresqlHtml);
  it('展開 32 個 CVE，含「至」範圍', () => {
    expect(d.status).toBe('ok');
    expect(d.cves).toHaveLength(32);
    const ids = d.cves.map((c) => c.cve);
    expect(ids).toContain('CVE-2026-6460');
    expect(ids).toContain('CVE-2026-116317'); // 116314至116320 範圍內
    expect(ids).toContain('CVE-2026-120151');
    expect(new Set(ids).size).toBe(32);
  });
  it('共用兩層期限（14 天／待下次系統更新）', () => {
    const c = d.cves[0];
    expect(c.specified).toBe(false);
    expect(c.exposed).toEqual({ days: 14, label: '14天' });
    expect(c.unexposed!.days).toBeNull();
    expect(c.indicators).toEqual({ kev: '否', automatable: '否', impact: '完全控制' });
  });
  it('影響平台', () => {
    expect(d.platforms).toContain('PostgreSQL');
    expect(d.platforms).toContain('18.0至18.7(不含)版本');
  });
});

describe('titleCves 範圍展開', () => {
  it('同年份遞增範圍', () => {
    expect(titleCves('CVE-2026-1000至CVE-2026-1003')).toEqual([
      'CVE-2026-1000', 'CVE-2026-1001', 'CVE-2026-1002', 'CVE-2026-1003',
    ]);
  });
  it('遞減或過大範圍不展開', () => {
    expect(titleCves('CVE-2026-1005至CVE-2026-1000')).toEqual(['CVE-2026-1005', 'CVE-2026-1000']);
    expect(titleCves('CVE-2026-1000至CVE-2026-9999')).toEqual(['CVE-2026-1000', 'CVE-2026-9999']);
    expect(titleCves('CVE-2025-1000至CVE-2026-1002')).toEqual(['CVE-2025-1000', 'CVE-2026-1002']);
  });
});
