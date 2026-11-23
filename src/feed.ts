// RSS 2.0 輸出：從快照項目依檢視與關注範圍產生訂閱內容。純函式，供 index.ts 與測試共用。
import { deadlineForView } from '../public/view.js';
import { matchesPrefs, TOPICS, OTHER_ID } from '../public/categories.js';
import { productName } from '../public/agenda.js';
import { MESSAGES } from '../public/i18n.js';
import { taipeiDateOf } from '../public/rules.js';

export interface FeedOptions {
  view: 'public' | 'internal';
  categories: string[] | null;
  lang: 'zh-Hant' | 'en';
}
interface FeedItem {
  alias: string; title: string; url: string; publishedAt: string; parseStatus: string;
  categories: string[]; cve: string | null; specified: boolean;
  exposed: { days: number | null; label: string } | null; unexposed: { days: number | null; label: string } | null;
  indicators: { kev: string | null; automatable: string | null; impact: string | null } | null;
}

const VALID_CATEGORIES = new Set([...Object.keys(TOPICS), OTHER_ID]);

/** 解析並正規化查詢參數；不合法的分類 id 會被忽略，全部無效時視為未篩選。 */
export function parseFeedParams(url: URL): FeedOptions {
  const view = url.searchParams.get('view') === 'internal' ? 'internal' : 'public';
  const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'zh-Hant';
  const raw = url.searchParams.get('cat');
  const categories = raw === null ? null : [...new Set(raw.split(',').map((s) => s.trim()).filter((id) => VALID_CATEGORIES.has(id)))].sort();
  return { view, categories: categories && categories.length ? categories : null, lang };
}

/** 正規化後的快取鍵，與參數順序無關。 */
export function feedCacheKey(origin: string, options: FeedOptions, version: number): string {
  const params = new URLSearchParams({ v: String(version), view: options.view, lang: options.lang });
  if (options.categories) params.set('cat', options.categories.join(','));
  return `${origin}/feed.xml?${params}`;
}

const escape = (value: unknown) => String(value ?? '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!);
const rfc822 = (iso: string) => new Date(iso).toUTCString();

export function buildFeed(items: FeedItem[], options: FeedOptions, siteUrl: string, selfUrl: string, generatedAt = new Date().toISOString()): string {
  const m = MESSAGES[options.lang] as Record<string, string>;
  const t = (key: string, params: Record<string, unknown> = {}) => (m[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ''));
  const indicator = (value: string | null) => value ? t(({ '是': 'yes', '否': 'no', '完全控制': 'totalControl', '部分控制': 'partial' } as Record<string, string>)[value] ?? value) : '—';
  const rows = items
    .filter((item) => matchesPrefs(item.categories, options.categories))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || (a.cve ?? '').localeCompare(b.cve ?? ''));
  const scope = options.categories ? options.categories.map((id) => t(`cat.${id}`)).join(options.lang === 'en' ? ', ' : '、') : t('preset.all');
  const channelTitle = `${t('title')}｜${t(options.view)}｜${scope}`;
  const entries = rows.map((item) => {
    const deadline = deadlineForView(item, {}, options.view);
    const tier = !deadline ? t('noDeadline') : deadline.days === null ? t('next') : t('days', { n: deadline.days });
    const due = deadline?.instant ? taipeiDateOf(deadline.instant) : null;
    const title = `[${tier}] ${item.cve ?? t('noCve')} ${productName(item.title)}${due ? ` — ${t('feedDue', { date: due })}` : ''}`;
    const lines = [
      item.title,
      `${t('feedView')}: ${t(options.view)}${item.specified ? `（${t('specified')}）` : ''}`,
      `${t('deadlineLabel')}: ${tier}${due ? `, ${t('feedDue', { date: due })} 23:59:59 (UTC+8)` : ''}`,
      item.exposed || item.unexposed ? `${t('public')}: ${item.exposed?.label ?? '—'} / ${t('internal')}: ${item.unexposed?.label ?? '—'}` : null,
      item.indicators ? `${t('kev')}: ${indicator(item.indicators.kev)} · ${t('automatable')}: ${indicator(item.indicators.automatable)} · ${t('impact')}: ${indicator(item.indicators.impact)}` : null,
      `${t('focusTitle')}: ${item.categories.map((id) => t(`cat.${id}`)).join(options.lang === 'en' ? ', ' : '、')}`,
      item.cve ? `NVD: https://nvd.nist.gov/vuln/detail/${item.cve}` : null,
    ].filter(Boolean);
    return `    <item>
      <title>${escape(title)}</title>
      <link>${escape(item.url)}</link>
      <guid isPermaLink="false">${escape(`${item.alias}|${item.cve ?? ''}`)}</guid>
      <pubDate>${rfc822(item.publishedAt)}</pubDate>
${item.categories.map((id) => `      <category>${escape(t(`cat.${id}`))}</category>`).join('\n')}
      <description>${escape(lines.join('\n'))}</description>
    </item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escape(channelTitle)}</title>
    <link>${escape(siteUrl)}</link>
    <atom:link href="${escape(selfUrl)}" rel="self" type="application/rss+xml"/>
    <description>${escape(t('metaDescription'))}</description>
    <language>${options.lang === 'en' ? 'en' : 'zh-Hant-TW'}</language>
    <lastBuildDate>${rfc822(generatedAt)}</lastBuildDate>
    <ttl>60</ttl>
${entries.join('\n')}
  </channel>
</rss>
`;
}
