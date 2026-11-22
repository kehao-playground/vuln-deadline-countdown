import { bucketOf, groupAndSort, taipeiDateOf } from './rules.js';
import { parseView, deadlineForView, migrateEntry } from './view.js';
import { GROUPS, PRESETS, OTHER_ID, matchesPrefs, migratePrefs } from './categories.js';
import { t, getLang, setLang } from './i18n.js';
import { applyTheme, getTheme, setTheme } from './theme.js';
import { el, button, taipei, icon } from './ui/dom.js';
import { renderCard, patchCountdown } from './ui/card.js';
import { renderStats } from './ui/stats.js';
import { renderLegend } from './ui/tier.js';

const STATE_KEY = 'vdc:v1:state', PREFS_KEY = 'vdc:v1:prefs', PREFS_MIGRATED_KEY = 'vdc:v1:prefs:migrated';
const $ = (id) => document.getElementById(id);
const itemKey = (item) => `${item.alias}|${item.cve ?? ''}`;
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
let state = loadState(), prefs = loadPrefs(), items = [], stats = null, metadata = null;
let view = parseView(location.search), hideDone = true, search = '', showAll = false, overdueOpen = true;
const openCards = new Set(), initializedCards = new Set();
const getEntry = (item) => state[itemKey(item)] ?? {};
const statusOf = (entry) => entry.status?.[view] ?? 'open';
function changeEntry(item, patch) {
  state[itemKey(item)] = { ...getEntry(item), ...patch };
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
  render();
}
function setSelection(categories) {
  prefs = { categories };
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  showAll = false; renderFocus(); render();
}
function sameSet(a, b) {
  return a === null || b === null ? a === b : a.length === b.length && a.every((id) => b.includes(id));
}
function currentPreset() {
  return PRESETS.find((preset) => sameSet(prefs.categories, preset.categories));
}
function updateSubtitle() {
  const guideline = el('a', '', t('subtitleGuideline'));
  const nics = el('a', '', t('subtitleNics'));
  guideline.href = $('guideline-link').href;
  nics.href = $('nics-link').href;
  for (const link of [guideline, nics]) { link.target = '_blank'; link.rel = 'noopener'; }
  $('subtitle').replaceChildren(t('subtitleBefore'), guideline, t('subtitleBetween'), nics, t('subtitleAfter'));
  $('scope-guideline').href = guideline.href;
}
function updateStaticText() {
  document.documentElement.lang = getLang() === 'en' ? 'en' : 'zh-Hant-TW';
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const node of document.querySelectorAll('[data-i18n-attr]')) {
    for (const pair of node.dataset.i18nAttr.split(',')) {
      const [attribute, key] = pair.split(':'); node.setAttribute(attribute, t(key));
    }
  }
  updateSubtitle();
  renderLegend($('method-legend'));
  $('language').textContent = getLang() === 'en' ? '中' : 'EN';
  document.title = `${t('title')}｜${t(view)}`;
  for (const name of ['public', 'internal']) $(`view-${name}`).setAttribute('aria-pressed', String(name === view));
  for (const node of document.querySelectorAll('[data-theme-option]')) node.setAttribute('aria-pressed', String(node.dataset.themeOption === getTheme()));
  $('titles-note').textContent = t('titlesNote');
  $('last-sync').textContent = metadata?.lastSyncAt ? t('synced', { date: taipei(metadata.lastSyncAt) }) : t('notSynced');
  if (metadata?.lastSyncError) {
    $('last-sync').append(' ', icon('warning'));
    $('last-sync').title = metadata.lastSyncError;
  } else $('last-sync').removeAttribute('title');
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
    const b = button('btn btn-outline', t(`preset.${p.id}`), () => setSelection(p.categories ? [...p.categories] : null));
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
      const selectAll = button('', t('selectAll'), () => updateGroup(ids, true));
      const selectNone = button('', t('selectNone'), () => updateGroup(ids, false));
      selectAll.dataset.focusKey = `select-all-${group.id}`;
      selectNone.dataset.focusKey = `select-none-${group.id}`;
      actions.append(selectAll, ' / ', selectNone);
      legend.append(actions);
    }
    fieldset.append(legend);
    const grid = el('div', 'category-grid');
    for (const topic of group.topics) {
      const label = el('label', 'category-option');
      const input = el('input', 'checkbox checkbox-primary checkbox-sm'); input.type = 'checkbox'; input.checked = chosen.has(topic.id);
      input.dataset.focusKey = `category-${topic.id}`;
      input.addEventListener('change', () => updateGroup([topic.id], input.checked));
      label.append(input, el('span', '', t(`cat.${topic.id}`))); grid.append(label);
    }
    fieldset.append(grid); $('cat-groups').append(fieldset);
  }
  if (focusKey) document.querySelector(`[data-focus-key="${focusKey}"]`)?.focus();
}
function section(id, key, rows, now, collapsible = false) {
  if (!rows.length) return null;
  const wrapper = el(collapsible ? 'details' : 'section', collapsible ? 'section section-details' : 'section');
  wrapper.id = `section-${id}`;
  if (collapsible) {
    wrapper.open = overdueOpen;
    wrapper.addEventListener('toggle', () => { overdueOpen = wrapper.open; });
  }
  const heading = el(collapsible ? 'summary' : 'h2', 'section-heading');
  if (collapsible) heading.append(icon('chevron'));
  heading.append(document.createTextNode(t(key)));
  heading.append(el('span', 'section-count', `(${rows.length})`)); wrapper.append(heading);
  const grid = el('div', 'card-grid');
  for (const row of rows) {
    const keyId = itemKey(row.item);
    if (!initializedCards.has(keyId)) {
      initializedCards.add(keyId);
      if (row.item.parseStatus === 'no_deadline') openCards.add(keyId);
    }
    const card = renderCard(row.item, row.entry, view, bucketOf(row.sortInstant, now), openCards.has(keyId),
      (patch) => changeEntry(row.item, patch),
      (open) => { open ? openCards.add(keyId) : openCards.delete(keyId); render(); });
    card.dataset.itemKey = keyId;
    grid.append(card);
  }
  wrapper.append(grid); return wrapper;
}
function render() {
  const focusedElement = document.activeElement;
  const focusedCard = focusedElement?.closest?.('.vuln-card');
  const focusedItemKey = focusedCard?.dataset.itemKey;
  const focusedControl = focusedElement?.dataset?.focusKey;
  const now = Date.now(), query = search.trim().toLowerCase();
  const searched = items.map((item) => {
    const entry = getEntry(item);
    return { item, entry, sortInstant: deadlineForView(item, entry, view)?.instant ?? null };
  }).filter(({ item }) => !query || `${item.cve ?? ''} ${item.title}`.toLowerCase().includes(query));
  const focused = searched.filter((row) => showAll || matchesPrefs(row.item.categories, prefs.categories));
  const done = focused.filter((row) => statusOf(row.entry) !== 'open');
  const shown = focused.filter((row) => !hideDone || statusOf(row.entry) === 'open');
  const groups = groupAndSort(shown, now);
  const openRows = focused.filter((row) => statusOf(row.entry) === 'open');
  const counts = {
    soon: openRows.filter((row) => bucketOf(row.sortInstant, now) === 'soon').length,
    ongoing: openRows.filter((row) => bucketOf(row.sortInstant, now) !== 'overdue').length,
    overdue: openRows.filter((row) => bucketOf(row.sortInstant, now) === 'overdue').length,
    completed: done.length,
  };
  $('overview').replaceChildren();
  for (const key of ['soon', 'ongoing', 'overdue', 'completed']) {
    const tile = key === 'completed' ? el('div', 'overview-tile') : button('overview-tile', '', () => {
      const id = key === 'ongoing' ? (groups.later.length || groups.none.length ? 'later' : 'soon') : key;
      $(`section-${id}`)?.scrollIntoView({ behavior: 'smooth' });
    });
    if (key === 'soon' && counts[key]) tile.classList.add('attention');
    tile.append(el('span', '', t(key)), el('strong', '', counts[key])); $('overview').append(tile);
  }
  const hidden = searched.filter((row) => (!hideDone || statusOf(row.entry) === 'open') && !matchesPrefs(row.item.categories, prefs.categories));
  const notice = $('focus-notice'); notice.replaceChildren();
  if (hidden.length || showAll) {
    const soon = hidden.filter((row) => bucketOf(row.sortInstant, now) === 'soon').length;
    const alert = el('div', 'focus-alert');
    if (soon) alert.classList.add('warning');
    alert.append(el('span', '', t('hidden', { n: hidden.length }) + (soon ? t('hiddenSoon', { n: soon }) : '')));
    alert.append(button('btn btn-sm btn-outline', t(showAll ? 'restore' : 'showAll'), () => { showAll = !showAll; render(); }));
    notice.append(alert);
  }
  const container = $('cards'); container.replaceChildren();
  for (const part of [
    section('soon', 'soon', groups.soon, now),
    section('later', 'later', [...groups.later, ...groups.none], now),
    section('overdue', 'overdue', groups.overdue, now, true),
  ]) if (part) container.append(part);
  if (!shown.length) container.append(el('div', 'empty', t('empty')));
  $('result-count').textContent = t('results', { n: shown.length });
  if (focusedItemKey && focusedControl) {
    const card = [...container.querySelectorAll('.vuln-card')].find((node) => node.dataset.itemKey === focusedItemKey);
    card?.querySelector(`[data-focus-key="${focusedControl}"]`)?.focus({ preventScroll: true });
  }
}
function tick() {
  const now = Date.now();
  let changed = false;
  for (const card of document.querySelectorAll('.vuln-card')) {
    if (bucketOf(card.dataset.sortInstant || null, now) !== card.dataset.bucket) changed = true;
    patchCountdown(card, now);
  }
  if (changed) render();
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
async function init() {
  applyTheme();
  for (const name of ['public', 'internal']) $(`view-${name}`).addEventListener('click', () => applyView(name));
  for (const input of [$('search'), $('search-mobile')]) input.addEventListener('input', () => {
    search = input.value; $('search').value = search; $('search-mobile').value = search; render();
  });
  $('search-toggle').addEventListener('click', () => {
    $('search-row').hidden = !$('search-row').hidden;
    $('search-toggle').setAttribute('aria-expanded', String(!$('search-row').hidden));
    if (!$('search-row').hidden) $('search-mobile').focus();
  });
  $('hide-done').addEventListener('change', (event) => { hideDone = event.target.checked; render(); });
  $('language').addEventListener('click', () => { setLang(getLang() === 'en' ? 'zh-Hant' : 'en'); updateStaticText(); renderFocus(); render(); renderStats(stats); });
  for (const node of document.querySelectorAll('[data-theme-option]')) node.addEventListener('click', () => { setTheme(node.dataset.themeOption); updateStaticText(); });
  $('focus-open').addEventListener('click', () => $('focus-dialog').showModal());
  $('method-open').addEventListener('click', () => $('method-dialog').showModal());
  for (const node of document.querySelectorAll('[data-close]')) node.addEventListener('click', () => $(node.dataset.close).close());
  $('export-btn').addEventListener('click', exportState);
  $('import-btn').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', (event) => { if (event.target.files?.[0]) importState(event.target.files[0]); event.target.value = ''; });
  updateStaticText(); renderFocus(); render(); renderStats(stats);
  try {
    const response = await fetch('/api/data');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json(); metadata = data.vulns; items = data.vulns.items ?? []; stats = data.stats;
    if (metadata.guidelineUrl) $('guideline-link').href = metadata.guidelineUrl;
    if (metadata.nicsListUrl) $('nics-link').href = metadata.nicsListUrl;
    updateStaticText(); render(); renderStats(stats);
  } catch {
    $('last-sync').textContent = t('failed');
  }
  setInterval(tick, 1000);
}
init();
