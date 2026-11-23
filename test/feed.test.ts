import { describe, expect, it } from 'vitest';
import { buildFeed, feedCacheKey, parseFeedParams } from '../src/feed';

const items = [
  { alias: 'a1', title: 'Oracle Java SE與Oracle GraalVM存在高風險安全漏洞(CVE-2026-114938)，請儘速確認並進行處置', url: 'https://nics.example/a1', publishedAt: '2026-11-19T14:45:39+08:00', parseStatus: 'ok',
    categories: ['java'], cve: 'CVE-2026-114938', specified: true, exposed: { days: 3, label: '3天' }, unexposed: { days: 3, label: '3天' }, indicators: null },
  { alias: 'a2', title: 'Veeam Management Pack存在高風險安全漏洞(CVE-2026-107238)，請儘速確認並進行處置', url: 'https://nics.example/a2', publishedAt: '2026-11-16T10:00:00+08:00', parseStatus: 'ok',
    categories: ['backup'], cve: 'CVE-2026-107238', specified: false, exposed: { days: 14, label: '14天' }, unexposed: { days: null, label: '待下次系統更新' }, indicators: { kev: '否', automatable: '否', impact: '完全控制' } },
  { alias: 'a3', title: 'Brotli <script>存在安全漏洞', url: 'https://nics.example/a3', publishedAt: '2026-11-10T10:00:00+08:00', parseStatus: 'no_deadline',
    categories: ['linux'], cve: 'CVE-2026-1', specified: false, exposed: null, unexposed: null, indicators: null },
];

describe('parseFeedParams / feedCacheKey', () => {
  it('預設公眾網路、中文、不篩選；無效分類忽略；鍵與參數順序無關', () => {
    expect(parseFeedParams(new URL('https://x/feed.xml'))).toEqual({ view: 'public', categories: null, lang: 'zh-Hant' });
    expect(parseFeedParams(new URL('https://x/feed.xml?view=internal&lang=en&cat=php,bogus,java,php'))).toEqual({ view: 'internal', categories: ['java', 'php'], lang: 'en' });
    expect(parseFeedParams(new URL('https://x/feed.xml?cat=bogus')).categories).toBeNull();
    expect(feedCacheKey('https://x', parseFeedParams(new URL('https://x/feed.xml?cat=php,java&view=internal')), 2))
      .toBe(feedCacheKey('https://x', parseFeedParams(new URL('https://x/feed.xml?view=internal&cat=java,php')), 2));
  });
});

describe('buildFeed', () => {
  it('依檢視計算期限、依分類篩選、最新在前、跳脫特殊字元', () => {
    const xml = buildFeed(items as any, { view: 'public', categories: null, lang: 'zh-Hant' }, 'https://x/', 'https://x/feed.xml', '2026-11-22T00:00:00Z');
    expect(xml).toContain('<title>[3 天] CVE-2026-114938 Oracle Java SE與Oracle GraalVM — 期限 2026-11-22</title>');
    expect(xml).toContain('<title>[14 天] CVE-2026-107238 Veeam Management Pack — 期限 2026-11-30</title>');
    expect(xml).toContain('<title>[公告未載明期限] CVE-2026-1 Brotli &lt;script&gt;</title>');
    expect(xml.indexOf('CVE-2026-114938')).toBeLessThan(xml.indexOf('CVE-2026-107238'));
    expect(xml).toContain('<guid isPermaLink="false">a1|CVE-2026-114938</guid>');
    expect(xml).toContain('<pubDate>Thu, 19 Nov 2026 06:45:39 GMT</pubDate>');
    expect(xml).toContain('<category>備份</category>');
    expect(xml).toContain('已知被利用: 否 · 被自動化利用: 否 · 遭利用後之影響: 完全控制');
    expect(xml).toContain('<language>zh-Hant-TW</language>');
  });
  it('內部網路檢視與分類篩選', () => {
    const xml = buildFeed(items as any, { view: 'internal', categories: ['backup'], lang: 'en' }, 'https://x/', 'https://x/feed.xml?view=internal&cat=backup');
    expect(xml).toContain('<title>[Next system update] CVE-2026-107238 Veeam Management Pack</title>');
    expect(xml).not.toContain('CVE-2026-114938');
    expect(xml).toContain('Internal network｜Backup</title>');
    expect(xml).toContain('<atom:link href="https://x/feed.xml?view=internal&amp;cat=backup" rel="self"');
  });
});
