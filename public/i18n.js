import { GROUPS, TOPICS, PRESETS, OTHER_LABEL } from './categories.js';

const zh = {
  title: '臺灣資安弱點處置期限倒數', titleShort: '弱點處置期限倒數（臺灣）', public: '曝露於公眾網路', internal: '內部網路', internalDescription: '內部網路（未曝露於公眾網路）',
  metaDescription: '依數位發展部「各機關基於風險導向之弱點處置期限評估指引」與 NICS 漏洞警訊公告，倒數臺灣公務機關與特定非公務機關的資安弱點處置期限。非政府官方網站。',
  subtitleBefore: '依數位發展部「', subtitleGuideline: '各機關基於風險導向之弱點處置期限評估指引',
  subtitleBetween: '」與國家資通安全研究院（NICS）', subtitleNics: '漏洞警訊公告', subtitleAfter: '。非政府官方網站。',
  search: '搜尋 CVE 或公告標題', menu: '更多選項', languageAction: '切換至英文', theme: '外觀主題', system: '系統', light: '亮色', dark: '暗色',
  methodology: '期限怎麼算', export: '匯出個人設定', import: '匯入個人設定', guideline: '弱點處置期限評估指引', nics: 'NICS 漏洞警訊公告',
  soon: '7 天內到期', ongoing: '進行中', overdue: '已逾期', completed: '已完成／不受影響',
  synced: '上次同步 {date}', notSynced: '尚未同步', failed: '無法載入資料',
  focus: '關注範圍：{name}', focusTitle: '關注範圍', custom: '自訂（{n} 類）', hideDone: '隱藏已完成／不受影響', close: '關閉',
  selectAll: '全選', selectNone: '全不選', hidden: '另有 {n} 項不在你的關注範圍',
  hiddenSoon: '（其中 {n} 項 7 天內到期）', showAll: '暫時顯示全部', restore: '恢復關注範圍',
  later: '其他期限', empty: '沒有符合條件的項目。', results: '顯示 {n} 項', titlesNote: '',
  open: '處理中', not_affected: '不受影響', done: '已完成', details: '詳細',
  noCve: '無 CVE 編號', specified: '指定期限', mismatch: '與表一不符，以公告為準',
  noDeadline: '公告未載明期限', parseError: '解析失敗', days: '{n} 天', next: '下次系統更新',
  estimated: '（推估）', estimateNeeded: '請填評估指標以推估期限', deadline: '期限 {date}',
  remaining: '剩 {days} 天 {time}', expired: '已逾期 {days} 天 {time}',
  remainingShort: '剩 {time}', expiredShort: '已逾期 {time}',
  published: '發布時間', kev: '已知被利用', automatable: '被自動化利用', impact: '遭利用後之影響',
  yes: '是', no: '否', total: '完全控制', partial: '部分控制', choose: '請選擇',
  aware: '知悉日', awareHint: '預設為公告發布日。', estimateType: '表一推估・類型 {n}',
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
  scopeAfter: '', scopeGuideline: '指引原文', scopeDisclaimer: '本站不是政府官方網站；處置期限以公告與指引原文為準。',
  legendDays: '自知悉日次日起 {n} 個日曆天內完成處置', legendNext: '於下次系統更新時一併處置',
  legendSource: '期限類型依表一（公眾網路曝露、已知被利用、可自動化利用、影響程度）或公告決定。',
  disclaimer: '資料來源：國家資通安全研究院（NICS）漏洞警訊公告、CVE.org。本站不是政府官方網站，期限規則僅適用於臺灣「各機關基於風險導向之弱點處置期限評估指引」所定適用對象，處置期限以公告與指引原文為準。',
  invalidImport: '匯入失敗：檔案格式不正確。',
};
const en = {
  title: 'Taiwan Vulnerability Remediation Deadline Countdown', titleShort: 'TW Vuln Deadlines', public: 'Internet-exposed', internal: 'Internal network', internalDescription: 'Internal network (not exposed to the public internet)',
  metaDescription: 'Countdown of vulnerability remediation deadlines for Taiwan government agencies and designated non-government entities, based on Taiwan MODA guidelines and NICS advisories. Not an official government website.',
  subtitleBefore: "Based on Taiwan's Ministry of Digital Affairs ", subtitleGuideline: 'risk-based vulnerability remediation deadline guidelines',
  subtitleBetween: ' and NICS ', subtitleNics: 'vulnerability advisories', subtitleAfter: '. Not an official government website.',
  search: 'Search CVE or announcement', menu: 'More options', languageAction: 'Switch to Traditional Chinese', theme: 'Theme', system: 'System', light: 'Light', dark: 'Dark',
  methodology: 'How deadlines work', export: 'Export settings', import: 'Import settings', guideline: 'Remediation deadline guidelines', nics: 'NICS vulnerability announcements',
  soon: 'Due within 7 days', ongoing: 'In progress', overdue: 'Overdue', completed: 'Done / not affected',
  synced: 'Last synced {date}', notSynced: 'Not yet synced', failed: 'Unable to load data',
  focus: 'Focus: {name}', focusTitle: 'Focus scope', custom: 'Custom ({n} categories)', hideDone: 'Hide done / not affected', close: 'Close',
  selectAll: 'Select all', selectNone: 'Clear all', hidden: '{n} items outside your focus',
  hiddenSoon: ' ({n} due within 7 days)', showAll: 'Temporarily show all', restore: 'Restore focus',
  later: 'Other deadlines', empty: 'No items match your filters.', results: '{n} results', titlesNote: 'Announcement titles are shown in the original Chinese.',
  open: 'In progress', not_affected: 'Not affected', done: 'Done', details: 'Details',
  noCve: 'No CVE ID', specified: 'Specified deadline', mismatch: 'Differs from Table 1; announcement takes precedence',
  noDeadline: 'No deadline specified', parseError: 'Parsing error', days: '{n} days', next: 'Next system update',
  estimated: ' (estimated)', estimateNeeded: 'Complete the assessment to estimate a deadline', deadline: 'Due {date}',
  remaining: '{days}d {time} left', expired: 'Overdue {days}d {time}',
  remainingShort: '{time} left', expiredShort: 'Overdue {time}',
  published: 'Published', kev: 'Known exploitation', automatable: 'Automatable', impact: 'Impact',
  yes: 'Yes', no: 'No', total: 'Total control', partial: 'Partial control', choose: 'Select',
  aware: 'Awareness date', awareHint: 'Defaults to the announcement date.', estimateType: 'Table 1 estimate · Type {n}',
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
  method3: 'An announcement’s specified deadline takes precedence over Table 1 estimates.',
  method4: 'The awareness date defaults to the announcement date and can be changed per item.',
  scopeTitle: 'Who this applies to',
  scopeIntro: 'These rules apply only in Taiwan. Section 2 of the guidelines (original text, Chinese only):',
  scopeQuote1: '（一）依資通安全管理法第 3 條第 5 款、第 6 款規定之公務機關、特定非公務機關。',
  scopeQuote2: '（二）特定非公務機關之中央目的事業主管機關就弱點處置期限認有另為規定之必要者，得自行訂定弱點處置期限，依其規定辦理。',
  scopeAfter: 'See the guidelines for the authoritative scope.', scopeGuideline: 'Guidelines (original)',
  scopeDisclaimer: 'This is not an official government website. The announcements and the guidelines are authoritative. All times are Taipei time (UTC+8).',
  legendDays: 'Remediate within {n} calendar days, counted from the day after the awareness date',
  legendNext: 'Remediate at the next scheduled system update',
  legendSource: 'The tier comes from Table 1 (internet exposure, known exploitation, automation, and impact) or the announcement.',
  disclaimer: "Sources: NICS vulnerability advisories and CVE.org. Not an official government website. The deadline rules apply only to entities covered by Taiwan's risk-based vulnerability remediation deadline guidelines; the announcements and the guidelines are authoritative.",
  invalidImport: 'Import failed: invalid file format.',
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
const KEY = 'vdc:v1:lang';
export function resolveLang(stored, languages = []) {
  if (stored === 'zh-Hant' || stored === 'en') return stored;
  return languages.some((language) => /^zh/i.test(language)) ? 'zh-Hant' : 'en';
}
let current = resolveLang(
  typeof window === 'undefined' ? null : window.localStorage.getItem(KEY),
  typeof navigator === 'undefined' ? [] : navigator.languages
);
export function getLang() { return current; }
export function setLang(lang) {
  current = lang === 'zh-Hant' ? 'zh-Hant' : 'en';
  if (typeof window !== 'undefined') window.localStorage.setItem(KEY, current);
}
export function t(key, params = {}) {
  return (MESSAGES[current][key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? `{${name}}`));
}
