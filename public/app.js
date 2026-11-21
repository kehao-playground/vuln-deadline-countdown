import {
  deadlineInstant,
  taipeiDateOf,
  toTaipeiIso,
  countdownParts,
  countdownLevel,
  taipeiToday,
  bucketOf,
  groupAndSort,
  deadlineTier,
} from '/rules.js';
import { parseView, deadlineForView, migrateEntry, VIEW_LABELS, VIEW_SIDE_LABELS } from '/view.js';
import { GROUPS, TOPICS, OTHER_ID, OTHER_LABEL, PRESETS, matchesPrefs, migratePrefs } from '/categories.js';

const STATE_KEY = 'vdc:v1:state';
const PREFS_KEY = 'vdc:v1:prefs';
const YN_OPTIONS = ['', '是', '否'];
const IMPACT_OPTIONS = ['', '完全控制', '部分控制'];
const VIEW_DESCS = {
  public: '顯示「曝露於公眾網路」情境下的處置期限。',
  internal: '顯示「內部網路（未曝露於公眾網路）」情境下的處置期限。',
};

/** @type {Record<string, {awareDate?:string, indicators?:{kev:string,automatable:string,impact:string}, status?:{public?:string,internal?:string}}>} */
let state = loadState();
let items = [];
let view = parseView(location.search);
let hideDone = true;
let searchText = '';
let prefs = loadPrefs();
let showAll = false; // 「暫時顯示全部」session-only，不持久化

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { categories: null };
    const data = JSON.parse(raw);
    if (data === null || typeof data !== 'object') return { categories: null };
    if (data.categories === null || data.categories === undefined) return { categories: null };
    if (!Array.isArray(data.categories)) return { categories: null };
    // 舊 id 遷移（msapps→office+msserver、itops→itops+secprod）並忽略未知 id
    return { categories: migratePrefs(data.categories) };
  } catch {
    return { categories: null };
  }
}

function savePrefs() {
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

function sameSet(a, b) {
  if (a === null || b === null) return a === b;
  if (a.length !== b.length) return false;
  return a.every((x) => b.includes(x));
}

function activePresetId() {
  for (const p of PRESETS) {
    if (sameSet(prefs.categories, p.categories)) return p.id;
  }
  return null;
}

function setSelection(categories) {
  prefs = { categories };
  showAll = false;
  savePrefs();
  syncPrefsUI();
  render();
}

/** 建立關注範圍 UI（preset 按鈕列 + 分組核取方塊），僅執行一次。 */
function buildPrefsUI() {
  const row = document.getElementById('preset-row');
  for (const p of PRESETS) {
    const btn = el('button', 'preset-btn', p.label);
    btn.type = 'button';
    btn.dataset.preset = p.id;
    btn.addEventListener('click', () => setSelection(p.categories ? [...p.categories] : null));
    row.appendChild(btn);
  }
  const custom = el('button', 'preset-btn custom', '自訂');
  custom.type = 'button';
  custom.dataset.preset = '__custom';
  custom.addEventListener('click', () => {
    document.getElementById('cat-details').open = true;
  });
  row.appendChild(custom);

  const groupsEl = document.getElementById('cat-groups');
  for (const g of GROUPS) {
    const fs = el('fieldset', 'cat-group');
    const legend = el('legend', '', g.label + ' ');
    const mkAction = (text, check) => {
      const a = el('a', 'group-action', text);
      a.href = '#';
      a.addEventListener('click', (e) => {
        e.preventDefault();
        for (const cb of fs.querySelectorAll('input[type=checkbox]')) cb.checked = check;
        onCategoryChange();
      });
      return a;
    };
    legend.appendChild(mkAction('全選', true));
    legend.appendChild(document.createTextNode('／'));
    legend.appendChild(mkAction('全不選', false));
    fs.appendChild(legend);
    for (const t of g.topics) {
      fs.appendChild(catCheckbox(t.id, t.label));
    }
    groupsEl.appendChild(fs);
  }
  // other 置底
  const otherFs = el('fieldset', 'cat-group');
  otherFs.appendChild(el('legend', '', '未分類'));
  otherFs.appendChild(catCheckbox(OTHER_ID, OTHER_LABEL));
  groupsEl.appendChild(otherFs);
}

function catCheckbox(id, label) {
  const wrap = el('label', 'cat-item');
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.value = id;
  cb.addEventListener('change', onCategoryChange);
  wrap.appendChild(cb);
  wrap.appendChild(document.createTextNode(' ' + label));
  return wrap;
}

function onCategoryChange() {
  const checked = [
    ...document.querySelectorAll('#cat-groups input[type=checkbox]:checked'),
  ].map((cb) => cb.value);
  setSelection(checked);
}

/** 依目前 prefs 更新 preset 按鈕高亮與核取方塊勾選狀態。 */
function syncPrefsUI() {
  const active = activePresetId();
  for (const btn of document.querySelectorAll('.preset-btn')) {
    const isCustom = btn.dataset.preset === '__custom';
    btn.classList.toggle('active', isCustom ? active === null && prefs.categories !== null : btn.dataset.preset === active);
  }
  const sel = prefs.categories;
  for (const cb of document.querySelectorAll('#cat-groups input[type=checkbox]')) {
    cb.checked = sel === null ? true : sel.includes(cb.value);
  }
}

function migrateState(data) {
  const out = {};
  for (const [k, v] of Object.entries(data)) {
    const m = migrateEntry(v);
    if (Object.keys(m).length) out[k] = m;
  }
  return out;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return {};
    const data = JSON.parse(raw);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return {};
    const migrated = migrateState(data);
    if (JSON.stringify(migrated) !== JSON.stringify(data)) {
      localStorage.setItem(STATE_KEY, JSON.stringify(migrated));
    }
    return migrated;
  } catch {
    return {};
  }
}

function saveState() {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

function itemKey(item) {
  return `${item.alias}|${item.cve ?? ''}`;
}

function getEntry(item) {
  return state[itemKey(item)] ?? {};
}

function patchEntry(item, patch) {
  const key = itemKey(item);
  const next = { ...(state[key] ?? {}), ...patch };
  for (const k of Object.keys(next)) {
    if (next[k] === undefined || next[k] === '' || next[k] === null) delete next[k];
  }
  if (next.status) {
    for (const v of Object.keys(next.status)) {
      if (!next.status[v] || next.status[v] === 'open') delete next.status[v];
    }
    if (Object.keys(next.status).length === 0) delete next.status;
  }
  if (Object.keys(next).length === 0) delete state[key];
  else state[key] = next;
  saveState();
}

function currentStatus(entry) {
  return entry.status?.[view] ?? 'open';
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function fmtInstant(iso) {
  if (!iso) return '';
  return toTaipeiIso(iso).replace('T', ' ').replace('+08:00', '');
}

function countdownText(iso, now) {
  const p = countdownParts(iso, now);
  const base = `${p.days} 天 ${p.hms}`;
  return p.overdue ? `已逾期 ${base}` : `剩 ${base}`;
}

function selectEl(options, current, onChange, labels) {
  const sel = document.createElement('select');
  for (const v of options) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = labels?.[v] ?? (v === '' ? '（未填）' : v);
    if (v === current) o.selected = true;
    sel.appendChild(o);
  }
  sel.addEventListener('change', () => onChange(sel.value));
  return sel;
}

function buildSideBlock(d, labelText) {
  const block = el('div', 'side');
  block.appendChild(el('div', 'side-label', labelText));
  if (!d) {
    block.appendChild(el('div', 'countdown level-none', '無期限資料'));
    return { block, instant: null };
  }
  if (d.instant === null) {
    block.appendChild(el('div', 'countdown level-none', d.label));
  } else {
    const cd = el('div', 'countdown');
    cd.dataset.instant = d.instant;
    block.appendChild(cd);
  }
  const sub = el('div', 'deadline-abs');
  if (d.instant) {
    sub.textContent = `期限 ${fmtInstant(d.instant)}（知悉日 ${d.awareDate}）`;
  } else {
    sub.textContent = d.label;
  }
  if (d.estimated && d.type !== null) {
    sub.textContent += `｜表一推估・類型 ${d.type}`;
  }
  block.appendChild(sub);
  return { block, instant: d.instant };
}

const NEXT_UPDATE_TIER_LABEL = '下次系統更新';

function renderCard(item, opts = {}) {
  const { prominent = false, muted = false, sortInstant = null, bucket = 'none' } = opts;
  const entry = getEntry(item);
  const card = el('article', 'card');
  if (prominent) card.classList.add('prominent');
  if (muted) card.classList.add('muted');

  const head = el('div', 'card-head');
  if (item.cve) {
    const a = el('a', 'cve', item.cve);
    a.href = `https://nvd.nist.gov/vuln/detail/${item.cve}`;
    a.target = '_blank';
    a.rel = 'noopener';
    head.appendChild(a);
  } else {
    head.appendChild(el('span', 'cve none', '無 CVE 編號'));
  }
  const d = deadlineForView(item, entry, view);
  if (d) {
    const tier = deadlineTier(d.days);
    const tierText = tier === 'next' ? NEXT_UPDATE_TIER_LABEL : `${d.days} 天`;
    const tierBadge = el('span', `tier tier-${tier}${d.estimated ? ' estimated' : ''}`, d.estimated ? `${tierText}（推估）` : tierText);
    tierBadge.title = `處置期限等級：${tierText}（${d.sideLabel}）`;
    head.appendChild(tierBadge);
  }
  if (item.specified) head.appendChild(el('span', 'badge specified', '指定期限'));
  if (item.tableMismatch) head.appendChild(el('span', 'badge mismatch', '與表一不符，以公告為準'));
  if (item.parseStatus === 'no_deadline') head.appendChild(el('span', 'badge nodeadline', '公告未載明期限'));
  if (item.parseStatus === 'error') head.appendChild(el('span', 'badge error', '解析失敗'));
  card.appendChild(head);

  const title = el('a', 'title', item.title);
  title.href = item.url;
  title.target = '_blank';
  title.rel = 'noopener';
  card.appendChild(title);
  card.appendChild(el('div', 'published', `發布 ${fmtInstant(item.publishedAt)}`));

  // CVE 公開 → NICS 首次公告 時間差
  if (item.cve) {
    const rec = item.cveRecord;
    let text;
    if (!rec || rec.status === 'error') {
      text = 'CVE 公開日：尚未取得';
    } else if (rec.status === 'not_found') {
      text = 'CVE 公開日：查無資料';
    } else if (rec.datePublished && item.firstNicsDate) {
      const pub = taipeiDateOf(rec.datePublished);
      const gap = item.gapDays;
      const gapText = gap === null ? '' : gap < 0 ? `（NICS 早 ${-gap} 天）` : `（相差 ${gap} 天）`;
      text = `CVE 公開 ${pub} → NICS 首次公告 ${item.firstNicsDate}${gapText}`;
    } else if (rec.datePublished) {
      text = `CVE 公開 ${taipeiDateOf(rec.datePublished)}`;
    } else {
      text = 'CVE 公開日：尚未取得';
    }
    card.appendChild(el('div', 'cve-meta', text));
  }

  if (item.indicators) {
    const chips = el('div', 'chips');
    for (const [label, val] of [
      ['已知被利用', item.indicators.kev],
      ['被自動化利用', item.indicators.automatable],
      ['遭利用後之影響', item.indicators.impact],
    ]) {
      if (val) chips.appendChild(el('span', 'chip', `${label}：${val}`));
    }
    card.appendChild(chips);
  }

  if (item.categories?.length) {
    const catChips = el('div', 'cat-chips');
    for (const c of item.categories) {
      catChips.appendChild(el('span', 'cat-chip', c === OTHER_ID ? OTHER_LABEL : (TOPICS[c]?.label ?? c)));
    }
    card.appendChild(catChips);
  }

  // 期限區塊：只顯示目前檢視的一側
  const sides = el('div', 'sides');
  const fallbackLabel = item.specified ? '指定期限' : VIEW_SIDE_LABELS[view];
  const { block } = buildSideBlock(d, d?.sideLabel ?? fallbackLabel);
  if (prominent) block.classList.add('big');
  sides.appendChild(block);
  card.appendChild(sides);

  // 控制區
  const controls = el('div', 'controls');

  const stWrap = el('label', 'ctl', '處置狀態 ');
  stWrap.appendChild(
    selectEl(
      ['open', 'not_affected', 'done'],
      currentStatus(entry),
      (v) => {
        patchEntry(item, { status: { ...(entry.status ?? {}), [view]: v } });
        render();
      },
      { open: '處理中', not_affected: '不受影響', done: '已完成' }
    )
  );
  controls.appendChild(stWrap);

  const awareWrap = el('label', 'ctl', '知悉日 ');
  const awareInput = document.createElement('input');
  awareInput.type = 'date';
  awareInput.value = entry.awareDate ?? d?.awareDate ?? taipeiToday();
  awareInput.addEventListener('change', () => {
    patchEntry(item, { awareDate: awareInput.value || undefined });
    render();
  });
  awareWrap.appendChild(awareInput);
  controls.appendChild(awareWrap);

  // 公告未載明期限：讓使用者填評估指標
  if (item.parseStatus === 'no_deadline') {
    const ind = entry.indicators ?? {};
    const mk = (label, key, options) => {
      const wrap = el('label', 'ctl', `${label} `);
      wrap.appendChild(
        selectEl(options, ind[key] ?? '', (v) => {
          const next = { ...(entry.indicators ?? {}), [key]: v };
          patchEntry(item, { indicators: next });
          render();
        })
      );
      return wrap;
    };
    controls.appendChild(mk('已知被利用', 'kev', YN_OPTIONS));
    controls.appendChild(mk('被自動化利用', 'automatable', YN_OPTIONS));
    controls.appendChild(mk('遭利用後之影響', 'impact', IMPACT_OPTIONS));
  }
  card.appendChild(controls);

  card.dataset.sortInstant = sortInstant ?? '';
  card.dataset.bucket = bucket;
  return card;
}

function render() {
  const main = document.getElementById('cards');
  main.textContent = '';
  const q = searchText.trim().toLowerCase();
  const rows = items
    .map((item) => {
      const entry = getEntry(item);
      const d = deadlineForView(item, entry, view);
      return { item, entry, sortInstant: d ? d.instant : null };
    })
    .filter(({ item, entry }) => {
      const st = currentStatus(entry);
      if (hideDone && (st === 'done' || st === 'not_affected')) return false;
      if (q) {
        const hay = `${item.cve ?? ''} ${item.title}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  // 關注範圍過濾（在分桶之前）
  const now = Date.now();
  const shown = showAll ? rows : rows.filter((r) => matchesPrefs(r.item.categories, prefs.categories));
  const hidden = showAll ? [] : rows.filter((r) => !matchesPrefs(r.item.categories, prefs.categories));
  if (hidden.length > 0) {
    const hiddenSoon = hidden.filter((r) => bucketOf(r.sortInstant, now) === 'soon').length;
    const note = el('p', 'hidden-note');
    note.appendChild(
      document.createTextNode(
        `另有 ${hidden.length} 項不在你的關注範圍${hiddenSoon ? `（其中 ${hiddenSoon} 項 7 天內到期）` : ''}`
      )
    );
    const btn = el('button', 'show-all-btn', showAll ? '恢復關注範圍' : '暫時顯示全部');
    btn.type = 'button';
    btn.addEventListener('click', () => {
      showAll = !showAll;
      render();
    });
    note.appendChild(btn);
    main.appendChild(note);
  } else if (showAll) {
    // 全部都在範圍內時仍提供恢復按鈕
    const note = el('p', 'hidden-note');
    const btn = el('button', 'show-all-btn', '恢復關注範圍');
    btn.type = 'button';
    btn.addEventListener('click', () => {
      showAll = false;
      render();
    });
    note.appendChild(btn);
    main.appendChild(note);
  }

  const groups = groupAndSort(shown, now);

  if (groups.soon.length) {
    main.appendChild(el('h2', 'section-banner soon', `7 天內到期（${groups.soon.length} 項）`));
    for (const r of groups.soon) {
      main.appendChild(renderCard(r.item, { prominent: true, sortInstant: r.sortInstant, bucket: 'soon' }));
    }
  }

  const rest = [...groups.later, ...groups.none];
  if (rest.length) {
    main.appendChild(el('h2', 'section-title', '其他期限'));
    for (const r of rest) {
      main.appendChild(renderCard(r.item, { sortInstant: r.sortInstant, bucket: r.bucket }));
    }
  }

  if (groups.overdue.length) {
    main.appendChild(el('h2', 'section-title overdue', `已逾期（${groups.overdue.length} 項）`));
    for (const r of groups.overdue) {
      main.appendChild(renderCard(r.item, { muted: true, sortInstant: r.sortInstant, bucket: 'overdue' }));
    }
  }

  if (rows.length === 0) main.appendChild(el('p', 'empty', '沒有符合條件的項目。'));
  tick();
}

function tick() {
  const now = Date.now();
  let bucketChanged = false;
  for (const card of document.querySelectorAll('.card')) {
    const b = bucketOf(card.dataset.sortInstant || null, now);
    if (b !== card.dataset.bucket) bucketChanged = true;
  }
  for (const cd of document.querySelectorAll('.countdown[data-instant]')) {
    const iso = cd.dataset.instant;
    const p = countdownParts(iso, now);
    cd.textContent = countdownText(iso, now);
    cd.className = `countdown level-${countdownLevel(p.totalMs)}`;
  }
  if (bucketChanged) render();
}

function applyView(v) {
  view = v;
  const url = new URL(location.href);
  if (v === 'internal') url.searchParams.set('view', 'internal');
  else url.searchParams.delete('view');
  history.replaceState(null, '', url);
  syncViewUI();
  render();
}

function syncViewUI() {
  for (const v of ['public', 'internal']) {
    const btn = document.getElementById(`view-${v}`);
    btn.classList.toggle('active', view === v);
    btn.setAttribute('aria-pressed', String(view === v));
  }
  document.getElementById('view-desc').textContent = VIEW_DESCS[view];
  document.title = `弱點處置期限倒數｜${VIEW_LABELS[view]}`;
}

function exportState() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `vuln-deadline-state-${taipeiDateOf(Date.now())}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function importState(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error('bad');
      state = migrateState(data);
      saveState();
      render();
    } catch {
      alert('匯入失敗：檔案格式不正確。');
    }
  };
  reader.readAsText(file);
}

async function init() {
  document.getElementById('view-public').addEventListener('click', () => applyView('public'));
  document.getElementById('view-internal').addEventListener('click', () => applyView('internal'));
  document.getElementById('hide-done').addEventListener('change', (e) => {
    hideDone = e.target.checked;
    render();
  });
  document.getElementById('search').addEventListener('input', (e) => {
    searchText = e.target.value;
    render();
  });
  document.getElementById('export-btn').addEventListener('click', exportState);
  document.getElementById('import-btn').addEventListener('click', () => {
    document.getElementById('import-file').click();
  });
  document.getElementById('import-file').addEventListener('change', (e) => {
    if (e.target.files?.[0]) importState(e.target.files[0]);
    e.target.value = '';
  });
  syncViewUI();
  buildPrefsUI();
  syncPrefsUI();

  try {
    const [res, statsRes] = await Promise.all([fetch('/api/vulns'), fetch('/api/stats')]);
    const data = await res.json();
    items = data.items ?? [];
    if (statsRes.ok) renderStats(await statsRes.json());
    document.getElementById('last-sync').textContent = data.lastSyncAt
      ? `上次同步 ${fmtInstant(data.lastSyncAt)}${data.lastSyncError ? `（前次同步錯誤：${data.lastSyncError}）` : ''}`
      : '尚未同步';
    if (data.guidelineUrl) document.getElementById('guideline-link').href = data.guidelineUrl;
    if (data.nicsListUrl) document.getElementById('nics-link').href = data.nicsListUrl;
  } catch {
    document.getElementById('last-sync').textContent = '無法載入資料';
  }
  render();
  setInterval(tick, 1000);
}

/** 時間差統計區塊（/api/stats）。 */
function renderStats(data) {
  const s = data?.stats;
  const line = document.getElementById('stats-line');
  const body = document.getElementById('stats-body');
  if (!s || !s.n) {
    line.textContent = '時間差統計：尚無 CVE 紀錄資料';
    return;
  }
  const fmt = (x) => (x === null || x === undefined ? '—' : x);
  line.textContent =
    `CVE 公開到 NICS 首次公告：中位數 ${fmt(s.median)} 天（P25–P75：${fmt(s.p25)}–${fmt(s.p75)} 天，n=${s.n}）`;

  body.textContent = '';
  const cov = data.coverage ?? {};
  if (cov.pending > 0) {
    body.appendChild(el('p', 'stats-cov', `已取得 ${cov.withRecord ?? 0}／${cov.total ?? 0} 個 CVE 紀錄（持續補齊中）`));
  }

  const maxCount = Math.max(1, ...(s.histogram ?? []).map((b) => b.count));
  const hist = el('div', 'stats-hist');
  for (const b of s.histogram ?? []) {
    const row = el('div', 'hist-row');
    row.appendChild(el('span', 'hist-label', b.label));
    const bar = el('div', 'hist-bar');
    const fill = el('div', 'hist-fill');
    fill.style.width = `${(b.count / maxCount) * 100}%`;
    bar.appendChild(fill);
    row.appendChild(bar);
    row.appendChild(el('span', 'hist-count', String(b.count)));
    hist.appendChild(row);
  }
  body.appendChild(hist);

  if (s.byYear?.length) {
    const table = el('table', 'stats-years');
    const thead = el('tr', '');
    for (const h of ['年度', '筆數', '中位數（天）']) thead.appendChild(el('th', '', h));
    table.appendChild(thead);
    for (const y of s.byYear) {
      const tr = el('tr', '');
      tr.appendChild(el('td', '', y.year));
      tr.appendChild(el('td', '', String(y.n)));
      tr.appendChild(el('td', '', fmt(y.median)));
      table.appendChild(tr);
    }
    body.appendChild(table);
  }

  body.appendChild(
    el('p', 'stats-note',
      `時間差＝NICS 首次公告日 − CVE 公開日（cve.org datePublished，換算臺北日期）；` +
      `排除公開超過一年後才公告的舊 CVE（${s.excludedOld} 筆）。`)
  );
}

init();
