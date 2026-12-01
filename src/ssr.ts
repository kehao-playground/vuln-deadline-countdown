// 伺服器端輸出：首頁與公告頁的 HTML（供搜尋引擎與無 JS 環境）、sitemap.xml。
// 純函式；以 public/index.html 為模板，把 <!--seo--> 區塊、#summary、#agenda、#detail 與內嵌資料換掉，
// 瀏覽器端 app.js 載入後會以相同資料重新渲染成互動版本。
import { MESSAGES, formatDay } from '../public/i18n.js';
import { deadlineForView } from '../public/view.js';
import { mergeCards, groupByDue, summarize, productName } from '../public/agenda.js';
import { taipeiDateOf, taipeiToday, TELEGRAM_CHANNEL_URL } from '../public/rules.js';
import { tierClass } from '../public/ui/tier.js';
import type { Snapshot, SnapshotItem } from './snapshot';

export type Lang = 'zh-Hant' | 'en';

interface Card {
  item: SnapshotItem;
  items: SnapshotItem[];
  deadline: { days: number | null; instant: string | null; estimated: boolean } | null;
  due?: string;
  diff?: number;
  siblings: number;
}

export const escape = (value: unknown) => String(value ?? '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!);
const nvdUrl = (cve: string) => `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(cve)}`;
const shortDate = (iso: string) => taipeiDateOf(iso).slice(5).replace('-', '/');
const htmlLang = (lang: Lang) => lang === 'en' ? 'en' : 'zh-Hant-TW';
const indicatorKey: Record<string, string> = { '是': 'yes', '否': 'no', '完全控制': 'totalControl', '部分控制': 'partial' };

function translator(lang: Lang) {
  const m = MESSAGES[lang] as Record<string, string>;
  return (key: string, params: Record<string, unknown> = {}) => (m[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ''));
}
type T = ReturnType<typeof translator>;

/** 站內路徑：中文在根目錄，英文加 /en 前綴。 */
export function pagePath(lang: Lang, path = '/'): string {
  return lang === 'en' ? (path === '/' ? '/en/' : `/en${path}`) : path;
}
export const announcementPath = (alias: string) => `/a/${encodeURIComponent(alias)}`;

/** 快照中含此 CVE 的最早公告 alias（items 依發布日新→舊排序）。 */
export function aliasForCve(snapshot: Snapshot, cve: string): string | null {
  const wanted = cve.toUpperCase();
  const matches = snapshot.vulns.items.filter((item) => item.cve?.toUpperCase() === wanted);
  return matches.length ? matches[matches.length - 1].alias : null;
}

function buildCards(items: SnapshotItem[], today: string): { cards: Card[]; groups: ReturnType<typeof groupByDue> } {
  const cards = mergeCards(items.map((item) => ({ item, entry: {}, deadline: deadlineForView(item, {}, 'public') }))) as Card[];
  const groups = groupByDue(cards, today);
  return { cards, groups };
}

function cveChips(items: SnapshotItem[], t: T): string {
  const cves = items.map((item) => item.cve).filter((cve): cve is string => Boolean(cve));
  if (!cves.length) return `<span class="cve">${escape(t('noCve'))}</span>`;
  const shown = cves.length > 4 ? cves.slice(0, 3) : cves;
  const chips = shown.map((cve) => `<a class="cve" href="${nvdUrl(cve)}" target="_blank" rel="noopener">${escape(cve)}</a>`);
  if (shown.length < cves.length) chips.push(`<span class="cve cve-more" title="${escape(cves.slice(shown.length).join(', '))}">+${cves.length - shown.length}</span>`);
  return chips.join('');
}

function dueCell(card: Card, t: T): string {
  const { deadline } = card;
  if (!deadline) return `<span class="due-soft">${escape(t('estimateNeeded'))}</span>`;
  if (!deadline.instant) return `<span class="due-soft">${escape(t('next'))}</span>`;
  if (card.diff! < 0) return `<span class="due-overdue">${escape(t('overdueDays', { n: -card.diff! }))}</span>`;
  if (card.diff === 0) return `<span class="due-today" data-instant="${escape(deadline.instant)}">${escape(t('today'))}</span>`;
  return `<span>${escape(t('dueDays', { n: card.diff }))}</span>`;
}

function renderCard(card: Card, lang: Lang, t: T): string {
  const { item, items, deadline } = card;
  const tier = deadline
    ? `<span class="${tierClass(deadline.days)}${deadline.estimated ? ' estimated' : ''}">${escape(deadline.days === null ? t('next') : t('days', { n: deadline.days }))}</span>`
    : '<span class="tier tier-none">—</span>';
  const meta = [`<span>${escape(t(`cat.${item.categories?.[0] ?? 'other'}`))}</span>`];
  if (item.publishedAt) meta.push(`<span>${escape(t('nicsOn', { date: shortDate(item.publishedAt) }))}</span>`);
  if (items.some((i) => i.specified)) meta.push(`<span>${escape(t('specified'))}</span>`);
  if (items.some((i) => i.indicators?.kev === '是')) meta.push(`<span class="kev">${escape(t('kevShort'))}</span>`);
  if (items.some((i) => i.tableMismatch)) meta.push(`<span class="flag">${escape(t('mismatch'))}</span>`);
  if (item.parseStatus === 'no_deadline') meta.push(`<span class="flag">${escape(t('noDeadline'))}</span>`);
  if (item.parseStatus === 'error') meta.push(`<span class="flag">${escape(t('parseError'))}</span>`);
  if (card.siblings) meta.push(`<span class="siblings">${escape(t('siblings', { n: card.siblings }))}</span>`);
  return `<li class="row${card.diff! < 0 ? ' overdue' : ''}">${tier}<div class="body"><div class="line1">${cveChips(items, t)}<a class="product" href="${pagePath(lang, announcementPath(item.alias))}" title="${escape(item.title)}">${escape(productName(item.title))}</a></div><div class="meta">${meta.join('')}</div></div><div class="right"><div class="due">${dueCell(card, t)}</div></div></li>`;
}

function heading(dateText: string, relText: string, count: number, t: T, accent = false): string {
  return `<h2 class="day-heading"><span class="day-date${accent ? ' accent' : ''}">${escape(dateText)}</span>${relText ? `<span class="day-rel">${escape(relText)}</span>` : ''}<span class="day-count">${escape(t('items', { n: count }))}</span></h2>`;
}

function renderAgenda(groups: ReturnType<typeof groupByDue>, lang: Lang, t: T): string {
  const list = (rows: Card[]) => `<ul class="rows">${rows.map((card) => renderCard(card, lang, t)).join('')}</ul>`;
  const parts: string[] = [];
  for (const day of groups.days) {
    const prefix = day.diff === 0 ? `${t('today')} · ` : day.diff === 1 ? `${t('tomorrow')} · ` : '';
    parts.push(`<section class="day${day.diff === 0 ? ' today' : ''}">${heading(prefix + formatDay(day.date, lang), day.diff > 1 ? t('inDays', { n: day.diff }) : '', day.rows.length, t, day.diff === 0)}${list(day.rows)}</section>`);
  }
  if (groups.none.length) parts.push(`<section class="day">${heading(t('noneGroup'), '', groups.none.length, t)}${list(groups.none)}</section>`);
  if (groups.overdue.length) {
    const earliest = groups.overdue[groups.overdue.length - 1].due;
    parts.push(`<details class="day overdue-group"><summary>${heading(t('overdue'), t('overdueSince', { date: formatDay(earliest, lang) }), groups.overdue.length, t)}</summary>${list(groups.overdue)}</details>`);
  }
  return parts.join('');
}

function summaryText(groups: ReturnType<typeof groupByDue>, total: number, lang: Lang, t: T): string {
  const sums = summarize(groups);
  const parts: string[] = [];
  if (sums.today) parts.push(`<em>${escape(t('sumToday', { n: sums.today }))}</em>`);
  if (sums.soon) parts.push(escape(t('sumSoon', { n: sums.soon })));
  if (sums.overdue) parts.push(escape(t('sumOverdue', { n: sums.overdue })));
  if (parts.length) return parts.join(escape(t('sumJoin')));
  const next = groups.days[0];
  if (!total) return '';
  return escape(next ? t('sumLater', { n: groups.days.reduce((sum, day) => sum + day.rows.length, 0), date: formatDay(next.date, lang) }) : t('sumNone'));
}

interface Seo {
  title: string;
  description: string;
  path: string;        // 不含語言前綴的路徑，例如 '/' 或 '/a/xxx'
  type: 'website' | 'article';
  jsonLd: unknown[];
}

function seoBlock(seo: Seo, lang: Lang, origin: string): string {
  const zh = origin + pagePath('zh-Hant', seo.path), en = origin + pagePath('en', seo.path);
  const self = lang === 'en' ? en : zh;
  return [
    `<meta name="description" content="${escape(seo.description)}">`,
    '<meta name="robots" content="max-snippet:-1, max-image-preview:large">',
    `<link rel="canonical" href="${escape(self)}">`,
    `<link rel="alternate" hreflang="zh-Hant-TW" href="${escape(zh)}">`,
    `<link rel="alternate" hreflang="en" href="${escape(en)}">`,
    `<link rel="alternate" hreflang="x-default" href="${escape(zh)}">`,
    `<meta property="og:title" content="${escape(seo.title)}">`,
    `<meta property="og:description" content="${escape(seo.description)}">`,
    `<meta property="og:type" content="${seo.type}">`,
    `<meta property="og:url" content="${escape(self)}">`,
    `<meta property="og:image" content="${escape(origin)}/og.png">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:locale" content="${lang === 'en' ? 'en_US' : 'zh_TW'}">`,
    `<meta property="og:locale:alternate" content="${lang === 'en' ? 'zh_TW' : 'en_US'}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    ...seo.jsonLd.map((data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`),
  ].map((line) => `  ${line}`).join('\n');
}

/** 以模板組頁：填 <!--seo--> 區塊、<html lang>、data-i18n 文字、品牌連結、內容區與內嵌快照。 */
function fillTemplate(template: string, lang: Lang, origin: string, seo: Seo, body: { summary: string; agenda: string; detail: string; back: string }, snapshot: Snapshot): string {
  const t = translator(lang);
  let html = template
    .replace(/<html lang="[^"]*">/, `<html lang="${htmlLang(lang)}">`)
    .replace(/<!--seo-->[\s\S]*?<!--\/seo-->/, `<!--seo-->\n${seoBlock(seo, lang, origin)}\n  <!--/seo-->`)
    .replace(/<title[^>]*>[^<]*<\/title>/, `<title data-i18n="title">${escape(seo.title)}</title>`)
    .replace(/(<a class="brand" href=")\/(")/, `$1${pagePath(lang)}$2`)
    .replace(/(<link id="feed-link"[^>]*href=")\/feed\.xml(")/, `$1/feed.xml${lang === 'en' ? '?lang=en' : ''}$2`)
    .replace(/(<([a-z0-9]+)\b[^>]*\bdata-i18n="([\w.]+)"[^>]*>)(?=<\/\2>)/g, (_, open: string, _tag: string, key: string) => open + escape(t(key)))
    .replace(/<p id="back" class="back-link" hidden><\/p>/, body.back ? `<p id="back" class="back-link">${body.back}</p>` : '<p id="back" class="back-link" hidden></p>')
    .replace(/<h1 id="summary"><\/h1>/, `<h1 id="summary">${body.summary}</h1>`)
    .replace(/<div id="agenda"><\/div>/, `<div id="agenda">${body.agenda}</div>`)
    .replace(/<div id="detail"><\/div>/, `<div id="detail">${body.detail}</div>`)
    .replace('<!--ssr:data-->', `<script id="vdc-data" type="application/json">${JSON.stringify(snapshot).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')}</script>`);
  return html;
}

export function renderHomePage(template: string, snapshot: Snapshot, lang: Lang, origin: string, today = taipeiToday()): string {
  const t = translator(lang);
  const items = snapshot.vulns.items as SnapshotItem[];
  const { cards, groups } = buildCards(items, today);
  const announcements = [...new Map(items.map((item) => [item.alias, item])).values()];
  const seo: Seo = {
    title: `${t('title')}｜${t('public')}`,
    description: t('metaDescription'),
    path: '/',
    type: 'website',
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'WebSite', name: t('title'), alternateName: t('titleShort'), url: origin + pagePath(lang), inLanguage: htmlLang(lang), description: t('metaDescription'), sameAs: [TELEGRAM_CHANNEL_URL] },
      {
        '@context': 'https://schema.org', '@type': 'ItemList', name: t('nics'), numberOfItems: announcements.length,
        itemListElement: announcements.map((item, index) => ({ '@type': 'ListItem', position: index + 1, url: origin + pagePath(lang, announcementPath(item.alias)), name: item.title })),
      },
    ],
  };
  return fillTemplate(template, lang, origin, seo, {
    summary: summaryText(groups, cards.length, lang, t),
    agenda: renderAgenda(groups, lang, t),
    detail: '',
    back: '',
  }, snapshot);
}

function deadlineSentence(item: SnapshotItem, lang: Lang, t: T): string {
  const sides = [['public', 'exposed'], ['internal', 'unexposed']] as const;
  const parts = sides.flatMap(([view, side]) => {
    const deadline = deadlineForView(item, {}, view);
    if (!deadline) return [];
    const due = deadline.instant ? taipeiDateOf(deadline.instant) : null;
    const label = deadline.days === null ? t('next') : t('days', { n: deadline.days });
    return [`${t(view)}: ${label}${due ? `${lang === 'en' ? ' (' : '（'}${t('dueOn', { date: due })}${lang === 'en' ? ')' : '）'}` : ''}`];
  });
  if (item.specified && parts.length) return `${t('specified')}: ${parts[0].replace(/^[^:]+: /, '')}`;
  return parts.join(lang === 'en' ? '; ' : '；');
}

function detailSection(items: SnapshotItem[], lang: Lang, t: T): string {
  const first = items[0];
  const cell = (item: SnapshotItem, view: 'public' | 'internal') => {
    const deadline = deadlineForView(item, {}, view);
    if (!deadline) return '—';
    const label = deadline.days === null ? t('next') : t('days', { n: deadline.days });
    return deadline.instant ? `${escape(label)}<br><small>${escape(t('dueOn', { date: taipeiDateOf(deadline.instant) }))}</small>` : escape(label);
  };
  const indicator = (value: string | null | undefined) => value ? escape(t(indicatorKey[value] ?? value)) : '—';
  const rows = items.map((item) => `<tr><td>${item.cve ? `<a class="cve" href="${nvdUrl(item.cve)}" target="_blank" rel="noopener">${escape(item.cve)}</a>` : escape(t('noCve'))}</td><td>${cell(item, 'public')}</td><td>${cell(item, 'internal')}</td><td>${indicator(item.indicators?.kev)}</td><td>${indicator(item.indicators?.automatable)}</td><td>${indicator(item.indicators?.impact)}</td></tr>`).join('');
  const flags = [
    items.some((i) => i.specified) ? t('specified') : null,
    items.some((i) => i.tableMismatch) ? t('mismatch') : null,
    first.parseStatus === 'no_deadline' ? t('noDeadline') : null,
  ].filter(Boolean).map((flag) => `<span class="flag">${escape(flag)}</span>`).join(' ');
  return `<section class="detail-page">
<h2>${escape(t('detailHeading'))}</h2>
<p><a href="${escape(first.url)}" target="_blank" rel="noopener">${escape(first.title)}</a></p>
<p class="detail-meta">${escape(t('nicsOn', { date: taipeiDateOf(first.publishedAt) }))} · ${escape(t('focusTitle'))}: ${escape([...new Set(items.flatMap((i) => i.categories))].map((id) => t(`cat.${id}`)).join(lang === 'en' ? ', ' : '、'))}${flags ? ` ${flags}` : ''}</p>
<table class="detail-table"><thead><tr><th>${escape(t('cveColumn'))}</th><th>${escape(t('public'))}</th><th>${escape(t('internal'))}</th><th>${escape(t('kev'))}</th><th>${escape(t('automatable'))}</th><th>${escape(t('impact'))}</th></tr></thead><tbody>${rows}</tbody></table>
<p class="dialog-hint">${escape(t('method1'))}${lang === 'en' ? ' ' : ''}${escape(t('method2'))}${lang === 'en' ? ' ' : ''}${escape(t('method4'))}</p>
</section>`;
}

/** 公告頁；alias 不存在時回傳 null。 */
export function renderAnnouncementPage(template: string, snapshot: Snapshot, alias: string, lang: Lang, origin: string, today = taipeiToday()): string | null {
  const t = translator(lang);
  const items = (snapshot.vulns.items as SnapshotItem[]).filter((item) => item.alias === alias);
  if (!items.length) return null;
  const first = items[0];
  const { groups } = buildCards(items, today);
  const cves = items.map((item) => item.cve).filter((cve): cve is string => Boolean(cve));
  const product = productName(first.title);
  const primary = deadlineForView(first, {}, 'public');
  const dueText = primary ? (primary.instant ? t('pageTitleDue', { date: taipeiDateOf(primary.instant) }) : t('pageTitleNext')) : '';
  const cveText = cves.length > 3 ? `${cves.slice(0, 3).join(', ')} +${cves.length - 3}` : cves.join(', ');
  const title = `${[cveText, product].filter(Boolean).join(' ')}${dueText ? `｜${dueText}` : ''}｜${t('titleShort')}`;
  const deadlines = [...new Map(items.map((item) => [deadlineSentence(item, lang, t), true])).keys()].filter(Boolean).join(lang === 'en' ? ' / ' : '／');
  const description = t('pageDescription', { date: taipeiDateOf(first.publishedAt), title: first.title.replace(/。$/, ''), deadlines });
  const path = announcementPath(alias);
  const pageUrl = origin + pagePath(lang, path);
  const seo: Seo = {
    title, description, path, type: 'article',
    jsonLd: [
      {
        '@context': 'https://schema.org', '@type': 'Article', headline: `${cveText} ${product}`.trim(), name: first.title, description,
        datePublished: first.publishedAt, dateModified: first.publishedAt, inLanguage: htmlLang(lang),
        mainEntityOfPage: pageUrl, url: pageUrl, isBasedOn: first.url, image: `${origin}/og.png`,
        publisher: { '@type': 'Organization', name: t('title'), url: origin + pagePath(lang) },
        about: cves.map((cve) => ({ '@type': 'Thing', name: cve, sameAs: nvdUrl(cve) })),
      },
      {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: t('title'), item: origin + pagePath(lang) },
          { '@type': 'ListItem', position: 2, name: `${cveText} ${product}`.trim(), item: pageUrl },
        ],
      },
    ],
  };
  return fillTemplate(template, lang, origin, seo, {
    summary: escape(product),
    agenda: renderAgenda(groups, lang, t),
    detail: detailSection(items, lang, t),
    back: `<a href="${pagePath(lang)}">← ${escape(t('back'))}</a>`,
  }, snapshot);
}

export function buildSitemap(snapshot: Snapshot, origin: string): string {
  const items = snapshot.vulns.items as SnapshotItem[];
  const announcements = [...new Map(items.map((item) => [item.alias, item])).values()];
  const entry = (path: string, lastmod: string) => (['zh-Hant', 'en'] as Lang[]).map((lang) => `  <url>
    <loc>${escape(origin + pagePath(lang, path))}</loc>
    <lastmod>${escape(lastmod)}</lastmod>
    <xhtml:link rel="alternate" hreflang="zh-Hant-TW" href="${escape(origin + pagePath('zh-Hant', path))}"/>
    <xhtml:link rel="alternate" hreflang="en" href="${escape(origin + pagePath('en', path))}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${escape(origin + pagePath('zh-Hant', path))}"/>
  </url>`).join('\n');
  const urls = [entry('/', snapshot.builtAt), ...announcements.map((item) => entry(announcementPath(item.alias), item.publishedAt))];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`;
}
