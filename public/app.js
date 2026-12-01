import { taipeiDateOf, taipeiToday } from './rules.js';
import { parseView, deadlineForView, migrateEntry } from './view.js';
import { GROUPS, PRESETS, OTHER_ID, matchesPrefs, migratePrefs } from './categories.js';
import { groupByDue, summarize, nextBoundary, mergeCards, cardStatus, cardCategories, productName } from './agenda.js';
import { t, getLang, pathForLang, formatDay } from './i18n.js';
import { applyTheme, getTheme, setTheme } from './theme.js';
import { el, button, taipei, icon } from './ui/dom.js';
import { renderRow, patchCountdown } from './ui/row.js';
import { renderStats } from './ui/stats.js';
import { renderLegend } from './ui/tier.js';

const STATE_KEY = 'vdc:v1:state', PREFS_KEY = 'vdc:v1:prefs', PREFS_MIGRATED_KEY = 'vdc:v1:prefs:migrated', VISIT_KEY = 'vdc:v1:lastVisit';
const $ = (id) => document.getElementById(id);
const itemKey = (item) => `${item.alias}|${item.cve ?? ''}`;
const cardKey = (card) => `${card.item.alias}|${card.items.map((item) => item.cve ?? '').join(',')}`;
function migrateState(data) {
  const result = {};
  for (const [key, value] of Object.entries(data)) {
    const migrated = migrateEntry(value);
    if (Object.keys(migrated).length) result[key] = migrated;
  }
  return result;
}
function loadState() {
  try {
    const data = JSON.parse(localStorage.getItem(STATE_KEY) || '{}');
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    const result = migrateState(data);
    if (JSON.stringify(data) !== JSON.stringify(result)) localStorage.setItem(STATE_KEY, JSON.stringify(result));
    return result;
  } catch { return {}; }
}
function loadPrefs() {
  try {
    const data = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    const categories = Array.isArray(data.categories) ? data.categories : null;
    if (localStorage.getItem(PREFS_MIGRATED_KEY) !== '1') {
      const migrated = { categories: migratePrefs(categories) };
      if (localStorage.getItem(PREFS_KEY)) localStorage.setItem(PREFS_KEY, JSON.stringify(migrated));
      localStorage.setItem(PREFS_MIGRATED_KEY, '1');
      return migrated;
    }
    const valid = new Set([...GROUPS.flatMap((group) => group.topics.map((topic) => topic.id)), OTHER_ID]);
    return { categories: categories === null ? null : [...new Set(categories.filter((id) => valid.has(id)))] };
  } catch { return { categories: null }; }
}
// 上次造訪時間：用來標示「新」公告。首次造訪不標示。
const lastVisit = localStorage.getItem(VISIT_KEY);
localStorage.setItem(VISIT_KEY, new Date().toISOString());
const lastVisitMs = lastVisit ? Date.parse(lastVisit) : NaN;

let state = loadState(), prefs = loadPrefs(), items = [], allItems = [], stats = null, metadata = null;
// 公告頁（/a/:alias、/en/a/:alias）只顯示該公告的卡片，不套用關注範圍。
const pageAlias = (() => { const m = /^(?:\/en)?\/a\/([^/]+)\/?$/.exec(location.pathname); return m ? decodeURIComponent(m[1]) : null; })();
let view = parseView(location.search), showDone = false, search = '', showAll = Boolean(pageAlias), overdueOpen = false, boundary = Infinity, loadFailed = false;
const openRows = new Set(), initializedRows = new Set();
const getEntry = (item) => state[itemKey(item)] ?? {};
// 'mixed'（同卡片 CVE 狀態不一致）視同處理中，直到使用者再次設定使其一致。
const isOpenStatus = (status) => status === 'open' || status === 'mixed';
// 套用到卡片內全部 CVE；status／indicators 為逐 key 合併，其餘欄位整個覆寫。
function changeEntry(card, patch) {
  for (const item of card.items) {
    const entry = getEntry(item), next = { ...entry, ...patch };
    if (patch.status) next.status = { ...(entry.status ?? {}), ...patch.status };
    if (patch.indicators) next.indicators = { ...(entry.indicators ?? {}), ...patch.indicators };
    state[itemKey(item)] = next;
  }
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
  render();
}
function setSelection(categories) {
  prefs = { categories };
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  showAll = Boolean(pageAlias); renderFocus(); render(); updateFeed();
}
function sameSet(a, b) {
  return a === null || b === null ? a === b : a.length === b.length && a.every((id) => b.includes(id));
}
function currentPreset() {
  return PRESETS.find((preset) => sameSet(prefs.categories, preset.categories));
}
function updateStaticText() {
  document.documentElement.lang = getLang() === 'en' ? 'en' : 'zh-Hant-TW';
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const node of document.querySelectorAll('[data-i18n-attr]')) {
    for (const pair of node.dataset.i18nAttr.split(',')) {
      const [attribute, key] = pair.split(':'); node.setAttribute(attribute, t(key));
    }
  }
  renderLegend($('method-legend'));
  updateFeed();
  $('language').textContent = getLang() === 'en' ? '中' : 'EN';
  if (!pageAlias) document.title = `${t('title')}｜${t(view)}`; // 公告頁標題由 SSR 產生（含 CVE 與期限），不覆寫
  document.querySelector('a.brand').href = pathForLang(getLang(), '/');
  const back = $('back'); back.hidden = !pageAlias;
  if (pageAlias) { const link = el('a', '', `← ${t('back')}`); link.href = pathForLang(getLang(), '/'); back.replaceChildren(link); }
  for (const name of ['public', 'internal']) $(`view-${name}`).setAttribute('aria-pressed', String(name === view));
  for (const node of document.querySelectorAll('[data-theme-option]')) node.setAttribute('aria-pressed', String(node.dataset.themeOption === getTheme()));
  $('view-hint').textContent = [t(view === 'public' ? 'viewHintPublic' : 'viewHintInternal'), t('viewHintAware')].join(getLang() === 'en' ? ' ' : '');
  $('scope-guideline').href = $('guideline-link').href;
  $('foot-nics').href = $('nics-link').href;
  const guideline = el('a', '', t('guideline')); guideline.href = $('guideline-link').href; guideline.target = '_blank'; guideline.rel = 'noopener';
  const [before, after] = t('footRules', { guideline: '\u0000' }).split('\u0000');
  $('foot-rules').replaceChildren(before, guideline, after + (getLang() === 'en' ? ' ' : ''));
  const sync = $('last-sync');
  sync.textContent = loadFailed ? t('failed') : metadata?.lastSyncAt ? t('synced', { date: taipei(metadata.lastSyncAt).slice(5).replace('-', '/') }) : t('notSynced');
  sync.classList.toggle('error', loadFailed);
  if (metadata?.lastSyncError) { sync.append(' ', icon('warning')); sync.title = metadata.lastSyncError; } else sync.removeAttribute('title');
}
function renderFocus() {
  const focusKey = document.activeElement?.dataset?.focusKey;
  const preset = currentPreset();
  $('focus-open').replaceChildren(
    document.createTextNode(t('focus', { name: preset ? t(`preset.${preset.id}`) : t('custom', { n: prefs.categories?.length ?? 0 }) })),
    icon('chevron')
  );
  $('preset-row').replaceChildren();
  for (const p of PRESETS) {
    const b = button('chip', t(`preset.${p.id}`), () => setSelection(p.categories ? [...p.categories] : null));
    b.dataset.focusKey = `preset-${p.id}`;
    b.setAttribute('aria-pressed', String(p.id === preset?.id));
    $('preset-row').append(b);
  }
  $('cat-groups').replaceChildren();
  const chosen = new Set(prefs.categories ?? [...GROUPS.flatMap((group) => group.topics.map((topic) => topic.id)), OTHER_ID]);
  const updateGroup = (ids, add) => {
    const next = new Set(chosen);
    for (const id of ids) add ? next.add(id) : next.delete(id);
    setSelection([...next]);
  };
  for (const group of [...GROUPS, { id: 'other', topics: [{ id: OTHER_ID }] }]) {
    const fieldset = el('fieldset', 'cat-group');
    const legend = el('legend', '', group.id === 'other' ? t('cat.other') : t(`group.${group.id}`));
    if (group.id !== 'other') {
      const actions = el('span', 'group-actions');
      const ids = group.topics.map((topic) => topic.id);
      const selectAll = button('link-button', t('selectAll'), () => updateGroup(ids, true));
      const selectNone = button('link-button', t('selectNone'), () => updateGroup(ids, false));
      selectAll.dataset.focusKey = `select-all-${group.id}`;
      selectNone.dataset.focusKey = `select-none-${group.id}`;
      actions.append(selectAll, ' / ', selectNone);
      legend.append(actions);
    }
    fieldset.append(legend);
    const grid = el('div', 'category-grid');
    for (const topic of group.topics) {
      const label = el('label', 'category-option');
      const input = el('input'); input.type = 'checkbox'; input.checked = chosen.has(topic.id);
      input.dataset.focusKey = `category-${topic.id}`;
      input.addEventListener('change', () => updateGroup([topic.id], input.checked));
      label.append(input, el('span', '', t(`cat.${topic.id}`))); grid.append(label);
    }
    fieldset.append(grid); $('cat-groups').append(fieldset);
  }
  if (focusKey) document.querySelector(`[data-focus-key="${focusKey}"]`)?.focus();
}
function heading(dateText, relText, count, accent = false) {
  const h = el('h2', 'day-heading');
  const date = el('span', 'day-date', dateText); if (accent) date.classList.add('accent');
  h.append(date);
  if (relText) h.append(el('span', 'day-rel', relText));
  h.append(el('span', 'day-count', t('items', { n: count })));
  return h;
}
function list(rows) {
  const ul = el('ul', 'rows');
  for (const row of rows) {
    const key = cardKey(row);
    if (!initializedRows.has(key)) {
      initializedRows.add(key);
      if (row.item.parseStatus === 'no_deadline' || pageAlias) openRows.add(key);
    }
    const li = renderRow(row, view, openRows.has(key), (patch) => changeEntry(row, patch),
      (open) => { open ? openRows.add(key) : openRows.delete(key); render(); });
    li.dataset.itemKey = key;
    ul.append(li);
  }
  return ul;
}
function render() {
  const focusedElement = document.activeElement;
  const focusedKey = focusedElement?.closest?.('.row')?.dataset.itemKey, focusedControl = focusedElement?.dataset?.focusKey;
  const now = Date.now(), today = taipeiToday(), query = search.trim().toLowerCase();
  // 一張卡 = 同公告、同期限的一組 CVE；之後的分組、計數、狀態皆以卡片為單位。
  const all = mergeCards(items.map((item) => {
    const entry = getEntry(item);
    return { item, entry, deadline: deadlineForView(item, entry, view), isNew: Number.isFinite(lastVisitMs) && Date.parse(item.publishedAt) > lastVisitMs };
  }));
  for (const card of all) card.status = cardStatus(card, view);
  const searched = all.filter((card) => !query || `${card.items.map((item) => item.cve ?? '').join(' ')} ${card.item.title}`.toLowerCase().includes(query));
  const inFocus = searched.filter((card) => showAll || matchesPrefs(cardCategories(card), prefs.categories));
  const doneRows = inFocus.filter((card) => !isOpenStatus(card.status));
  const shown = showDone ? inFocus : inFocus.filter((card) => isOpenStatus(card.status));
  const groups = groupByDue(shown, today);
  const sums = summarize(groupByDue(inFocus.filter((card) => isOpenStatus(card.status)), today));
  const newCount = inFocus.filter((row) => row.isNew).length;

  const parts = [];
  if (sums.today) parts.push({ key: 'sumToday', n: sums.today, accent: true });
  if (sums.soon) parts.push({ key: 'sumSoon', n: sums.soon });
  if (sums.overdue) parts.push({ key: 'sumOverdue', n: sums.overdue });
  if (newCount) parts.push({ key: 'sumNew', n: newCount });
  const summary = $('summary'); summary.replaceChildren();
  if (pageAlias) { summary.textContent = items.length ? productName(items[0].title) : ''; parts.length = 0; }
  else if (!parts.length) {
    const nextDay = groups.days[0];
    summary.textContent = !items.length ? '' : nextDay ? t('sumLater', { n: groups.days.reduce((sum, day) => sum + day.rows.length, 0), date: formatDay(nextDay.date) }) : t('sumNone');
  }
  parts.forEach((part, index) => {
    if (index) summary.append(t('sumJoin'));
    summary.append(part.accent ? el('em', '', t(part.key, { n: part.n })) : t(part.key, { n: part.n }));
  });

  $('total').textContent = t('total', { n: shown.length });
  const hidden = searched.filter((card) => (showDone || isOpenStatus(card.status)) && !matchesPrefs(cardCategories(card), prefs.categories));
  const notice = $('focus-notice'); notice.replaceChildren();
  if (hidden.length || showAll) {
    const hiddenSoon = summarize(groupByDue(hidden, today));
    const soon = hiddenSoon.today + hiddenSoon.soon;
    if (hidden.length) notice.append(t('hidden', { n: hidden.length }) + (soon ? t('hiddenSoon', { n: soon }) : ''), ' · ');
    notice.append(button('link-button', t(showAll ? 'restore' : 'showAll'), () => { showAll = !showAll; render(); }));
    notice.classList.toggle('warn', soon > 0);
  }
  const doneToggle = $('done-toggle'); doneToggle.replaceChildren();
  if (doneRows.length) {
    doneToggle.append(t(showDone ? 'doneShown' : 'doneHidden', { n: doneRows.length }), ' · ', button('link-button', t(showDone ? 'hide' : 'show'), () => { showDone = !showDone; render(); }));
  }

  const agenda = $('agenda'); agenda.replaceChildren();
  for (const day of groups.days) {
    const section = el('section', 'day');
    const prefix = day.diff === 0 ? `${t('today')} · ` : day.diff === 1 ? `${t('tomorrow')} · ` : '';
    section.classList.toggle('today', day.diff === 0);
    section.append(heading(prefix + formatDay(day.date), day.diff > 1 ? t('inDays', { n: day.diff }) : '', day.rows.length, day.diff === 0), list(day.rows));
    agenda.append(section);
  }
  if (groups.none.length) {
    const section = el('section', 'day');
    section.append(heading(t('noneGroup'), '', groups.none.length), list(groups.none));
    agenda.append(section);
  }
  if (groups.overdue.length) {
    const details = el('details', 'day overdue-group'); details.open = overdueOpen;
    details.addEventListener('toggle', () => { overdueOpen = details.open; });
    const summaryNode = el('summary');
    summaryNode.append(heading(t('overdue'), t('overdueSince', { date: formatDay(groups.overdue[groups.overdue.length - 1].due) }), groups.overdue.length));
    details.append(summaryNode, list(groups.overdue));
    agenda.append(details);
  }
  if (!shown.length && items.length) agenda.append(el('p', 'empty', t('empty')));
  if (pageAlias && !items.length && allItems.length) agenda.append(el('p', 'empty', t('empty')));
  $('result-count').textContent = t('results', { n: shown.length });
  boundary = nextBoundary(all, now);
  for (const li of agenda.querySelectorAll('.row')) patchCountdown(li, now);
  if (focusedKey && focusedControl) {
    const li = [...agenda.querySelectorAll('.row')].find((node) => node.dataset.itemKey === focusedKey);
    li?.querySelector(`[data-focus-key="${focusedControl}"]`)?.focus({ preventScroll: true });
  }
}
function tick() {
  const now = Date.now();
  if (now >= boundary) { render(); return; }
  for (const li of document.querySelectorAll('.row')) patchCountdown(li, now);
}
function applyView(next) {
  view = next;
  const url = new URL(location.href);
  next === 'internal' ? url.searchParams.set('view', 'internal') : url.searchParams.delete('view');
  history.replaceState(null, '', url); updateStaticText(); render();
}
function exportState() {
  const link = el('a'); link.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  link.download = `vuln-deadline-state-${taipeiDateOf(Date.now())}.json`; link.click(); URL.revokeObjectURL(link.href);
}
function importState(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('invalid');
      state = migrateState(data); localStorage.setItem(STATE_KEY, JSON.stringify(state)); render();
    } catch { alert(t('invalidImport')); }
  };
  reader.readAsText(file);
}
function feedUrl() {
  const params = [];
  if (view === 'internal') params.push('view=internal');
  if (prefs.categories) params.push(`cat=${[...prefs.categories].sort().join(',')}`);
  if (getLang() === 'en') params.push('lang=en');
  return `${location.origin}/feed.xml${params.length ? `?${params.join('&')}` : ''}`;
}
function updateFeed() {
  const href = feedUrl();
  $('feed-link').href = href;
  $('rss-url').value = href;
  const preset = currentPreset();
  $('rss-scope').textContent = `${t(view)} · ${preset ? t(`preset.${preset.id}`) : t('custom', { n: prefs.categories?.length ?? 0 })}`;
}
function closeMenu() { document.querySelector('details.menu')?.removeAttribute('open'); }
async function init() {
  applyTheme();
  document.body.classList.toggle('detail', Boolean(pageAlias));
  for (const name of ['public', 'internal']) $(`view-${name}`).addEventListener('click', () => applyView(name));
  for (const input of [$('search'), $('search-mobile')]) input.addEventListener('input', () => {
    search = input.value; $('search').value = search; $('search-mobile').value = search; render();
  });
  $('search-toggle').addEventListener('click', () => {
    $('search-row').hidden = !$('search-row').hidden;
    $('search-toggle').setAttribute('aria-expanded', String(!$('search-row').hidden));
    if (!$('search-row').hidden) $('search-mobile').focus();
  });
  $('language').addEventListener('click', () => { location.href = pathForLang(getLang() === 'en' ? 'zh-Hant' : 'en', location.pathname, location.search, location.hash); });
  for (const node of document.querySelectorAll('[data-theme-option]')) node.addEventListener('click', () => { setTheme(node.dataset.themeOption); updateStaticText(); });
  $('focus-open').addEventListener('click', () => $('focus-dialog').showModal());
  $('method-open').addEventListener('click', () => { closeMenu(); $('method-dialog').showModal(); });
  $('stats-open').addEventListener('click', () => { closeMenu(); $('stats-dialog').showModal(); });
  $('rss-open').addEventListener('click', () => { closeMenu(); $('rss-dialog').showModal(); });
  $('rss-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('rss-url').value); } catch { $('rss-url').select(); document.execCommand('copy'); }
    $('rss-copy').textContent = t('copied'); setTimeout(() => { $('rss-copy').textContent = t('copy'); }, 1500);
  });
  for (const node of document.querySelectorAll('[data-open]')) node.addEventListener('click', () => $(node.dataset.open).showModal());
  for (const node of document.querySelectorAll('[data-close]')) node.addEventListener('click', () => $(node.dataset.close).close());
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  for (const id of ['export-btn', 'export-foot']) $(id).addEventListener('click', () => { closeMenu(); exportState(); });
  for (const id of ['import-btn', 'import-foot']) $(id).addEventListener('click', () => { closeMenu(); $('import-file').click(); });
  $('import-file').addEventListener('change', (event) => { if (event.target.files?.[0]) importState(event.target.files[0]); event.target.value = ''; });
  document.addEventListener('click', (event) => { if (!event.target.closest('details.menu')) closeMenu(); });
  const applyData = (data) => {
    metadata = data.vulns; allItems = data.vulns.items ?? []; stats = data.stats;
    items = pageAlias ? allItems.filter((item) => item.alias === pageAlias) : allItems;
    if (metadata.guidelineUrl) $('guideline-link').href = metadata.guidelineUrl;
    if (metadata.nicsListUrl) $('nics-link').href = metadata.nicsListUrl;
  };
  // SSR 頁面已內嵌快照，直接水合；否則（純靜態環境）再向 API 取。
  const embedded = document.getElementById('vdc-data');
  if (embedded) {
    try { applyData(JSON.parse(embedded.textContent)); } catch { loadFailed = true; }
  } else {
    updateStaticText(); renderFocus(); render(); renderStats(stats);
    try {
      const response = await fetch('/api/data');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      applyData(await response.json());
    } catch { loadFailed = true; }
  }
  updateStaticText(); renderFocus(); render(); renderStats(stats);
  setInterval(tick, 1000);
}
init();
