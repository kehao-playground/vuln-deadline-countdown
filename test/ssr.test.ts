import { describe, expect, it } from 'vitest';
import template from '../public/index.html?raw';
import { renderHomePage, renderAnnouncementPage, buildSitemap, aliasForCve, pagePath } from '../src/ssr';

const origin = 'https://x.test';
const item = (overrides: Record<string, unknown>) => ({
  alias: 'a1', title: 'Oracle Java SE與Oracle GraalVM存在高風險安全漏洞(CVE-2026-114938)，請儘速確認並進行處置',
  url: 'https://nics.example/a1', publishedAt: '2026-11-19T14:45:39+08:00', parseStatus: 'ok', firstNicsDate: '2026-11-19',
  cveRecord: null, gapDays: null, categories: ['java'], categorySource: 'announcement', cve: 'CVE-2026-114938',
  exposed: { days: 3, label: '3天' }, unexposed: { days: 3, label: '3天' }, specified: true,
  indicators: { kev: '是', automatable: '否', impact: '完全控制' }, tableMismatch: false, ...overrides,
});
const snapshot = {
  version: 2, builtAt: '2026-11-20T00:00:00Z',
  vulns: {
    lastSyncAt: '2026-11-20T00:00:00Z', lastSyncError: null, guidelineUrl: 'https://g', nicsListUrl: 'https://n',
    items: [
      item({}),
      item({ alias: 'a2', cve: 'CVE-2026-107238', title: 'Veeam <Backup>存在高風險安全漏洞(CVE-2026-107238)，請儘速確認並進行處置', publishedAt: '2026-11-16T10:00:00+08:00', specified: false, categories: ['backup'], exposed: { days: 14, label: '14天' }, unexposed: { days: null, label: '待下次系統更新' }, indicators: { kev: '否', automatable: '否', impact: '完全控制' } }),
      item({ alias: 'a2', cve: 'CVE-2026-107239', title: 'Veeam <Backup>存在高風險安全漏洞(CVE-2026-107238)，請儘速確認並進行處置', publishedAt: '2026-11-16T10:00:00+08:00', specified: false, categories: ['backup'], exposed: { days: 60, label: '60天' }, unexposed: { days: null, label: '待下次系統更新' }, indicators: { kev: '否', automatable: '否', impact: '部分控制' } }),
    ],
  },
  stats: { generatedAt: '2026-11-20T00:00:00Z', coverage: { total: 0, withRecord: 0, pending: 0, notFound: 0 }, stats: {} },
} as any;

describe('pagePath / aliasForCve', () => {
  it('英文加 /en 前綴；CVE 對應最早公告', () => {
    expect(pagePath('zh-Hant')).toBe('/');
    expect(pagePath('en')).toBe('/en/');
    expect(pagePath('en', '/a/x')).toBe('/en/a/x');
    expect(aliasForCve(snapshot, 'cve-2026-107239')).toBe('a2');
    expect(aliasForCve(snapshot, 'CVE-0')).toBeNull();
  });
});

describe('renderHomePage', () => {
  it('中文首頁：SEO 區塊、hreflang、卡片連到公告頁、內嵌快照', () => {
    const html = renderHomePage(template, snapshot, 'zh-Hant', origin, '2026-11-20');
    expect(html).toContain('<html lang="zh-Hant-TW">');
    expect(html).toContain('<link rel="canonical" href="https://x.test/">');
    expect(html).toContain('<link rel="alternate" hreflang="en" href="https://x.test/en/">');
    expect(html).toContain('<title data-i18n="title">臺灣資安弱點處置期限倒數｜曝露於公眾網路</title>');
    expect(html).toContain('"@type":"ItemList"');
    expect(html).toContain('<a class="product" href="/a/a1"');
    expect(html).toContain('<a class="cve" href="https://nvd.nist.gov/vuln/detail/CVE-2026-114938"');
    expect(html).toContain('Veeam &lt;Backup&gt;');
    expect(html).toContain('<script id="vdc-data" type="application/json">');
    expect(html).not.toContain('<Backup></script>');
    expect(html).toContain('<b class="brand-full" data-i18n="title">臺灣資安弱點處置期限倒數</b>');
    // 11/19 + 3 天 = 11/22 到期，距 11/20 還 2 天
    expect(html).toContain('剩 2 天');
    expect(html).toContain('<h1 id="summary">1 項 7 天內到期');
  });
  it('英文首頁：語系、品牌連結與 RSS 連結帶 /en', () => {
    const html = renderHomePage(template, snapshot, 'en', origin, '2026-11-20');
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<link rel="canonical" href="https://x.test/en/">');
    expect(html).toContain('<a class="brand" href="/en/">');
    expect(html).toContain('href="/feed.xml?lang=en"');
    expect(html).toContain('<a class="product" href="/en/a/a1"');
    expect(html).toContain('<meta property="og:locale" content="en_US">');
    expect(html).toContain('2 days left');
  });
});

describe('renderAnnouncementPage', () => {
  it('公告頁：標題含 CVE 與期限、兩層期限表格、Article JSON-LD、返回連結', () => {
    const html = renderAnnouncementPage(template, snapshot, 'a2', 'zh-Hant', origin, '2026-11-20')!;
    expect(html).toContain('<title data-i18n="title">CVE-2026-107238, CVE-2026-107239 Veeam &lt;Backup&gt;｜處置期限 2026-11-30｜弱點處置期限倒數（臺灣）</title>');
    expect(html).toContain('<link rel="canonical" href="https://x.test/a/a2">');
    expect(html).toContain('<link rel="alternate" hreflang="en" href="https://x.test/en/a/a2">');
    expect(html).toContain('<meta property="og:type" content="article">');
    expect(html).toContain('"@type":"Article"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).toContain('<p id="back" class="back-link"><a href="/">← 全部公告</a></p>');
    expect(html).toContain('<h1 id="summary">Veeam &lt;Backup&gt;</h1>');
    expect(html).toContain('<table class="detail-table">');
    expect(html).toContain('期限 2026-11-30');
    expect(html).toContain('期限 2027-01-15');
    expect(html).toContain('待下次系統更新');
    expect(html).toMatch(/<meta name="description" content="NICS 2026-11-16 公告：Veeam &lt;Backup&gt;.*曝露於公眾網路: 14 天（期限 2026-11-30）；內部網路: 下次系統更新/);
    // 同公告期限不同的兩個 CVE 各自成卡
    expect(html.match(/<li class="row/g)).toHaveLength(2);
    expect(html).toContain('同公告另 1 項 CVE 期限不同');
  });
  it('指定期限只寫一次；不存在的 alias 回 null', () => {
    const html = renderAnnouncementPage(template, snapshot, 'a1', 'en', origin, '2026-11-20')!;
    expect(html).toContain('Deadline set by advisory: 3 days (due 2026-11-22)');
    expect(renderAnnouncementPage(template, snapshot, 'nope', 'en', origin)).toBeNull();
  });
});

describe('buildSitemap', () => {
  it('首頁與每則公告各兩種語言，附 hreflang 與 lastmod', () => {
    const xml = buildSitemap(snapshot, origin);
    expect(xml.match(/<url>/g)).toHaveLength(6);
    expect(xml).toContain('<loc>https://x.test/en/a/a2</loc>');
    expect(xml).toContain('<lastmod>2026-11-16T10:00:00+08:00</lastmod>');
    expect(xml).toContain('<xhtml:link rel="alternate" hreflang="x-default" href="https://x.test/a/a1"/>');
  });
});
