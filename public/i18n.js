import { GROUPS, TOPICS, PRESETS, OTHER_LABEL } from './categories.js';

const zh = {
  title: '臺灣資安弱點處置期限倒數', titleShort: '弱點處置期限倒數（臺灣）', tagline: '臺灣 · 依數位發展部指引與 NICS 公告',
  public: '曝露於公眾網路', internal: '內部網路', internalDescription: '內部網路（未曝露於公眾網路）',
  metaDescription: '依數位發展部「各機關基於風險導向之弱點處置期限評估指引」與 NICS 漏洞警訊公告，倒數臺灣公務機關與特定非公務機關的資安弱點處置期限。非政府官方網站。',
  viewHintPublic: '目前以「曝露於公眾網路」的期限計算；系統只在內部網路的請切換檢視。', viewHintInternal: '目前以「未曝露於公眾網路」的期限計算；對外服務的系統請切換回公眾網路檢視。',
  viewHintAware: '知悉日預設為公告發布日，可在各項目的「詳細」調整。',
  search: '搜尋 CVE 或產品', menu: '更多選項', languageAction: '切換至英文', theme: '外觀主題', system: '系統', light: '亮色', dark: '暗色',
  methodology: '期限怎麼算', statsTitle: '公告時間差統計', export: '匯出個人設定', import: '匯入個人設定', settings: '個人設定（存在此瀏覽器）',
  guideline: '弱點處置期限評估指引', nics: 'NICS 漏洞警訊公告',
  sumToday: '{n} 項今天到期', sumSoon: '{n} 項 7 天內到期', sumOverdue: '{n} 項已逾期', sumNew: '{n} 項新公告', sumNone: '目前沒有進行中的期限', sumLater: '{n} 項進行中，最近 {date} 到期', sumJoin: '，',
  synced: '{date} 同步', notSynced: '尚未同步', failed: '無法載入資料，請稍後重新整理。',
  focus: '關注範圍：{name}', focusTitle: '關注範圍', focusHint: '只顯示你負責的產品類型。選擇會存在這個瀏覽器。', custom: '自訂（{n} 類）', close: '關閉',
  selectAll: '全選', selectNone: '全不選', total: '共 {n} 項', results: '顯示 {n} 項',
  hidden: '另有 {n} 項不在關注範圍', hiddenSoon: '（{n} 項 7 天內到期）', showAll: '暫時顯示全部', restore: '恢復關注範圍',
  doneHidden: '已隱藏 {n} 項已完成／不受影響', doneShown: '顯示中：已完成／不受影響 {n} 項', show: '顯示', hide: '隱藏',
  today: '今天', tomorrow: '明天', inDays: '{n} 天後', items: '{n} 項', overdue: '已逾期', overdueSince: '最早 {date} 到期',
  noneGroup: '待下次系統更新／待評估', empty: '沒有符合條件的項目。', isNew: '新', newTitle: '上次造訪後新增的公告',
  dueDays: '剩 {n} 天', overdueDays: '逾期 {n} 天', remainingShort: '剩 {time}', expiredShort: '已逾期 {time}', remaining: '剩 {days} 天 {time}', expired: '已逾期 {days} 天 {time}',
  next: '下次系統更新', estimateNeeded: '請填評估指標', days: '{n} 天', estimated: '（推估）',
  open: '處理中', not_affected: '不受影響', done: '已完成', status: '處置狀態', details: '詳細', collapse: '收合',
  mixed: '狀態不一致', siblings: '同公告另 {n} 項 CVE 期限不同',
  noCve: '無 CVE 編號', specified: '公告指定期限', mismatch: '與表一不符，以公告為準', noDeadline: '公告未載明期限', parseError: '解析失敗',
  nicsOn: 'NICS {date} 公告', kevShort: '已遭利用', announcement: '公告原文', nvd: 'NVD', cveOrg: 'CVE.org',
  published: '公告發布', kev: '已知被利用', automatable: '被自動化利用', impact: '遭利用後之影響',
  yes: '是', no: '否', totalControl: '完全控制', partial: '部分控制', choose: '請選擇',
  aware: '知悉日', awareHint: '預設為公告發布日；改動只影響這個瀏覽器。', estimateType: '表一推估・類型 {n}', deadlineLabel: '處置期限',
  cveLabel: 'CVE 紀錄與 NICS 公告', cvePending: 'CVE 紀錄發布日：尚未取得', cveMissing: 'CVE 紀錄發布日：查無資料',
  cveGap: 'CVE 紀錄發布 {published} → NICS 首次公告 {first}（相差 {gap} 天）',
  cveSame: 'CVE 紀錄發布 {published} → NICS 首次公告 {first}（同日）',
  cveEarly: 'NICS 首次公告 {first} → CVE 紀錄發布 {published}（CVE 紀錄晚 {gap} 天發布）',
  cvePublished: 'CVE 紀錄發布 {published}',
  stats: 'CVE 紀錄發布到 NICS 首次公告的時間差', statsSummary: '中位數 {median} 天（P25–P75：{p25}–{p75} 天，n={n}）',
  statsEmpty: '尚無時間差統計資料', coverage: '已取得 {withRecord}／{total} 個 CVE 紀錄',
  year: '年度', count: '筆數', median: '中位數（天）', recordLater: 'CVE 紀錄較晚（筆）',
  definition: '時間差＝NICS 首次公告日 − CVE.org 紀錄發布日（datePublished，換算臺北日期），不是漏洞首次公開日。廠商常先發公告、CVE 紀錄較晚發布；NICS 公告早於 CVE 紀錄發布的 {later} 筆不列入統計。另排除紀錄發布超過一年後才公告的 {old} 筆。',
  'hist.d0': '同日', 'hist.d1_3': '1–3 天', 'hist.d4_7': '4–7 天', 'hist.d8_14': '8–14 天',
  'hist.d15_30': '15–30 天', 'hist.d31_90': '31–90 天', 'hist.d91_365': '91–365 天',
  method1: '知悉日的次日起算，按日曆天計算，假日不順延。', method2: '期限為最後一天 23:59:59（臺北時間）。',
  method3: '公告指定期限優先於表一推估。', method4: '知悉日預設為公告發布日，可於個別項目調整。',
  scopeTitle: '適用對象', scopeIntro: '以下照錄指引第二點原文：',
  scopeQuote1: '（一）依資通安全管理法第 3 條第 5 款、第 6 款規定之公務機關、特定非公務機關。',
  scopeQuote2: '（二）特定非公務機關之中央目的事業主管機關就弱點處置期限認有另為規定之必要者，得自行訂定弱點處置期限，依其規定辦理。',
  scopeGuideline: '指引原文', scopeDisclaimer: '本站不是政府官方網站；處置期限以公告與指引原文為準。',
  legendTitle: '期限等級', legendDays: '自知悉日次日起 {n} 個日曆天內完成處置', legendNext: '於下次系統更新時一併處置',
  legendSource: '期限類型依表一（公眾網路曝露、已知被利用、可自動化利用、影響程度）或公告決定。',
  footSources: '資料來源：', footRules: '期限依數位發展部「{guideline}」計算：知悉日次日起算日曆天，最後一日 23:59:59 截止，假日不順延；公告指定期限優先。',
  footDisclaimer: '本站非政府官方網站，適用對象以指引原文為準。',
  feedDue: '期限 {date}', feedView: '檢視', subscribe: '訂閱', rss: 'RSS 訂閱', rssHint: '依目前的檢視與關注範圍產生；處置狀態與知悉日存在瀏覽器裡，不會包含在訂閱中。', copy: '複製網址', copied: '已複製',
  telegram: 'Telegram 頻道', telegramHint: '新公告一出，頻道就會推播 CVE、兩層期限與評估指標（全部分類、正體中文）。',
  invalidImport: '匯入失敗：檔案格式不正確。',
  back: '全部公告', detailHeading: '公告內容', permalink: '本站連結', cveColumn: 'CVE 編號', dueOn: '期限 {date}',
  pageTitleDue: '處置期限 {date}', pageTitleNext: '待下次系統更新', pageDescription: 'NICS {date} 公告：{title}。{deadlines}',
};
const en = {
  title: 'Taiwan Vulnerability Remediation Deadline Countdown', titleShort: 'TW Vuln Deadlines', tagline: 'Taiwan · per MODA guidelines and NICS advisories',
  public: 'Internet-exposed', internal: 'Internal network', internalDescription: 'Internal network (not exposed to the public internet)',
  metaDescription: 'Countdown of vulnerability remediation deadlines for Taiwan government agencies and designated non-government entities, based on Taiwan MODA guidelines and NICS advisories. Not an official government website.',
  viewHintPublic: 'Deadlines shown are for systems exposed to the public internet; switch views for internal-only systems.', viewHintInternal: 'Deadlines shown are for systems not exposed to the public internet; switch back for internet-facing systems.',
  viewHintAware: 'The awareness date defaults to the advisory date and can be changed under “Details”.',
  search: 'Search CVE or product', menu: 'More options', languageAction: 'Switch to Traditional Chinese', theme: 'Theme', system: 'System', light: 'Light', dark: 'Dark',
  methodology: 'How deadlines work', statsTitle: 'Advisory timing statistics', export: 'Export settings', import: 'Import settings', settings: 'Personal settings (stored in this browser)',
  guideline: 'Remediation deadline guidelines', nics: 'NICS vulnerability advisories',
  sumToday: '{n} due today', sumSoon: '{n} due within 7 days', sumOverdue: '{n} overdue', sumNew: '{n} new since your last visit', sumNone: 'No active deadlines', sumLater: '{n} in progress, next due {date}', sumJoin: ', ',
  synced: 'Synced {date}', notSynced: 'Not yet synced', failed: 'Unable to load data. Please reload later.',
  focus: 'Focus: {name}', focusTitle: 'Focus scope', focusHint: 'Show only the product types you are responsible for. Saved in this browser.', custom: 'Custom ({n} categories)', close: 'Close',
  selectAll: 'Select all', selectNone: 'Clear all', total: '{n} items', results: '{n} results',
  hidden: '{n} more outside your focus', hiddenSoon: ' ({n} due within 7 days)', showAll: 'Show all for now', restore: 'Restore focus',
  doneHidden: '{n} done / not affected hidden', doneShown: 'Showing {n} done / not affected', show: 'Show', hide: 'Hide',
  today: 'Today', tomorrow: 'Tomorrow', inDays: 'in {n} days', items: '{n} items', overdue: 'Overdue', overdueSince: 'earliest due {date}',
  noneGroup: 'Next system update / assessment needed', empty: 'No items match your filters.', isNew: 'New', newTitle: 'Published since your last visit',
  dueDays: '{n} days left', overdueDays: '{n} days overdue', remainingShort: '{time} left', expiredShort: 'Overdue {time}', remaining: '{days}d {time} left', expired: 'Overdue {days}d {time}',
  next: 'Next system update', estimateNeeded: 'Complete the assessment', days: '{n} days', estimated: ' (estimated)',
  open: 'In progress', not_affected: 'Not affected', done: 'Done', status: 'Status', details: 'Details', collapse: 'Collapse',
  mixed: 'Mixed', siblings: '{n} more CVE(s) in this advisory with a different deadline',
  noCve: 'No CVE ID', specified: 'Deadline set by advisory', mismatch: 'Differs from Table 1; advisory takes precedence', noDeadline: 'No deadline specified', parseError: 'Parsing error',
  nicsOn: 'NICS advisory {date}', kevShort: 'Exploited', announcement: 'Advisory (Chinese)', nvd: 'NVD', cveOrg: 'CVE.org',
  published: 'Advisory published', kev: 'Known exploitation', automatable: 'Automatable', impact: 'Impact',
  yes: 'Yes', no: 'No', totalControl: 'Total control', partial: 'Partial control', choose: 'Select',
  aware: 'Awareness date', awareHint: 'Defaults to the advisory date; changes affect this browser only.', estimateType: 'Table 1 estimate · Type {n}', deadlineLabel: 'Deadline',
  cveLabel: 'CVE record and NICS advisory', cvePending: 'CVE record publication date: not yet available', cveMissing: 'CVE record publication date: not found',
  cveGap: 'CVE record published {published} → NICS first advisory {first} ({gap} days later)',
  cveSame: 'CVE record published {published} → NICS first advisory {first} (same day)',
  cveEarly: 'NICS first advisory {first} → CVE record published {published} (record published {gap} days later)',
  cvePublished: 'CVE record published {published}',
  stats: 'Time from CVE record publication to NICS first advisory', statsSummary: 'Median {median} days (P25–P75: {p25}–{p75} days, n={n})',
  statsEmpty: 'No time gap data yet', coverage: '{withRecord} of {total} CVE records retrieved',
  year: 'Year', count: 'Count', median: 'Median (days)', recordLater: 'Record later',
  definition: 'Gap = NICS first advisory date − CVE.org record publication date (datePublished, Taipei date). This is not the date the vulnerability first became public: vendors often publish advisories before the CVE record appears. {later} CVEs whose NICS advisory predates the CVE record are excluded from these statistics, as are {old} CVEs announced more than a year after record publication.',
  'hist.d0': 'Same day', 'hist.d1_3': '1–3 days', 'hist.d4_7': '4–7 days', 'hist.d8_14': '8–14 days',
  'hist.d15_30': '15–30 days', 'hist.d31_90': '31–90 days', 'hist.d91_365': '91–365 days',
  method1: 'Counting starts the day after awareness, in calendar days; holidays do not extend the deadline.',
  method2: 'The deadline is 23:59:59 on the final day.',
  method3: 'An advisory’s specified deadline takes precedence over Table 1 estimates.',
  method4: 'The awareness date defaults to the advisory date and can be changed per item.',
  scopeTitle: 'Who this applies to', scopeIntro: 'These rules apply only in Taiwan. Section 2 of the guidelines (original text, Chinese only):',
  scopeQuote1: '（一）依資通安全管理法第 3 條第 5 款、第 6 款規定之公務機關、特定非公務機關。',
  scopeQuote2: '（二）特定非公務機關之中央目的事業主管機關就弱點處置期限認有另為規定之必要者，得自行訂定弱點處置期限，依其規定辦理。',
  scopeGuideline: 'Guidelines (original)', scopeDisclaimer: 'This is not an official government website. The advisories and the guidelines are authoritative. All times are Taipei time (UTC+8).',
  legendTitle: 'Deadline tiers', legendDays: 'Remediate within {n} calendar days, counted from the day after the awareness date', legendNext: 'Remediate at the next scheduled system update',
  legendSource: 'The tier comes from Table 1 (internet exposure, known exploitation, automation, and impact) or the advisory.',
  footSources: 'Sources: ', footRules: 'Deadlines follow Taiwan MODA’s “{guideline}”: calendar days counted from the day after awareness, ending 23:59:59 Taipei time on the final day, with no extension for holidays; advisory-specified deadlines take precedence.',
  footDisclaimer: 'Not an official government website; applicability is defined by the guidelines.',
  feedDue: 'due {date}', feedView: 'View', subscribe: 'Subscribe', rss: 'RSS feed', rssHint: 'Generated from the current view and focus scope. Status marks and awareness dates are stored in this browser and are not included.', copy: 'Copy URL', copied: 'Copied',
  telegram: 'Telegram channel', telegramHint: 'New advisories are pushed to the channel as they appear, with CVEs, both deadline tiers and assessment indicators (all categories, Chinese only).',
  invalidImport: 'Import failed: invalid file format.',
  back: 'All advisories', detailHeading: 'Advisory details', permalink: 'Permalink', cveColumn: 'CVE ID', dueOn: 'due {date}',
  pageTitleDue: 'remediation deadline {date}', pageTitleNext: 'next system update', pageDescription: 'NICS advisory {date}: {title}. {deadlines}',
};
const englishTopics = {
  java: 'Java', php: 'PHP', go: 'Go', nodejs: 'Node.js', python: 'Python', dotnet: '.NET',
  webmw: 'Web servers / middleware', database: 'Databases', devtools: 'Development & CI/CD', cms: 'Content management systems',
  linux: 'Linux / open-source components', k8s: 'Kubernetes / containers', virt: 'Virtualization', backup: 'Backup',
  windows: 'Windows', msserver: 'Exchange / SharePoint', itops: 'IT operations', mail: 'Email / collaboration',
  firewall: 'Firewall / VPN / gateways', secprod: 'Security products', router: 'Routers / switches / wireless',
  nas: 'NAS / network storage', iot: 'IoT / cameras / industrial / printers', browser: 'Browsers',
  office: 'Office / Microsoft 365', desktop: 'Desktop apps', mobile: 'Mobile devices', twvendor: 'Taiwan vendor systems', other: 'Other / uncategorized',
};
const englishGroups = { dev: 'Application development', platform: 'Platform & infrastructure', network: 'Networking & security', endpoint: 'Endpoints & desktop', tw: 'Taiwan vendors' };
const englishPresets = {
  all: 'All (security contact / CISO)', dev: 'Software engineer', lang: 'Programming languages only',
  platform: 'Platform engineer', sysadmin: 'System administrator', network: 'Network engineer',
  security: 'Security appliance admin', itsupport: 'IT helpdesk', bizsys: 'Business system owner',
};
for (const [id, topic] of Object.entries(TOPICS)) {
  zh[`cat.${id}`] = topic.label;
  en[`cat.${id}`] = englishTopics[id];
}
zh['cat.other'] = OTHER_LABEL;
en['cat.other'] = englishTopics.other;
for (const group of GROUPS) {
  zh[`group.${group.id}`] = group.label;
  en[`group.${group.id}`] = englishGroups[group.id];
}
for (const preset of PRESETS) {
  zh[`preset.${preset.id}`] = preset.label;
  en[`preset.${preset.id}`] = englishPresets[preset.id];
}
export const MESSAGES = { 'zh-Hant': zh, en };
/** 語言由網址路徑決定：/en/… 為英文，其餘為正體中文。 */
export function langFromPath(pathname) {
  return /^\/en(\/|$)/.test(pathname || '') ? 'en' : 'zh-Hant';
}
/** 同一頁在另一語言的路徑（保留 query／hash）。 */
export function pathForLang(lang, pathname, search = '', hash = '') {
  const bare = (pathname || '/').replace(/^\/en(?=\/|$)/, '') || '/';
  return `${lang === 'en' ? `/en${bare === '/' ? '/' : bare}` : bare}${search}${hash}`;
}
let current = typeof location === 'undefined' ? 'zh-Hant' : langFromPath(location.pathname);
export function getLang() { return current; }
export function setLang(lang) { current = lang === 'zh-Hant' ? 'zh-Hant' : 'en'; }
export function t(key, params = {}) {
  return (MESSAGES[current][key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? `{${name}}`));
}
/** 以目前語系格式化臺北日期：zh「11月22日（六）」、en「Sat, Nov 22」。 */
export function formatDay(ymd, lang = current) {
  const date = new Date(`${ymd}T12:00:00+08:00`);
  if (lang === 'en') return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', weekday: 'short', timeZone: 'Asia/Taipei' }).format(date);
  const parts = new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric', weekday: 'narrow', timeZone: 'Asia/Taipei' }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('month')}月${get('day')}日（${get('weekday')}）`;
}
