import { countdownParts, taipeiDateOf } from '../rules.js';
import { productName } from '../agenda.js';
import { t, getLang, pathForLang } from '../i18n.js';
import { el, button, taipei, icon } from './dom.js';
import { formatCountdown } from './format.js';
import { tierBadge } from './tier.js';

const values = { '是': 'yes', '否': 'no', '完全控制': 'totalControl', '部分控制': 'partial' };

/** 只有今天到期的列會每秒更新；其餘顯示「剩 N 天」，不需要 tick。 */
export function patchCountdown(row, now = Date.now()) {
  const node = row.querySelector('[data-instant]');
  if (!node) return;
  const parts = countdownParts(node.dataset.instant, now);
  node.textContent = formatCountdown(parts, getLang());
  node.classList.toggle('passed', parts.overdue);
}
export function gapLine(item) {
  const record = item.cveRecord;
  if (!record || record.status === 'error') return t('cvePending');
  if (record.status === 'not_found') return t('cveMissing');
  if (!record.datePublished) return t('cvePending');
  const published = taipeiDateOf(record.datePublished);
  if (!item.firstNicsDate || item.gapDays == null) return t('cvePublished', { published });
  return t(item.gapDays < 0 ? 'cveEarly' : item.gapDays === 0 ? 'cveSame' : 'cveGap', {
    published, first: item.firstNicsDate, gap: Math.abs(item.gapDays),
  });
}
function dueCell(row, deadline) {
  const due = el('div', 'due');
  if (!deadline) { due.append(el('span', 'due-soft', t('estimateNeeded'))); return due; }
  if (!deadline.instant) { due.append(el('span', 'due-soft', t('next'))); return due; }
  if (row.diff < 0) due.append(el('span', 'due-overdue', t('overdueDays', { n: -row.diff })));
  else if (row.diff === 0) { const time = el('span', 'due-today'); time.dataset.instant = deadline.instant; due.append(time); }
  else due.append(el('span', '', t('dueDays', { n: row.diff })));
  return due;
}
function cveLink(cve) {
  const link = el('a', 'cve', cve);
  link.href = `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(cve)}`; link.target = '_blank'; link.rel = 'noopener';
  return link;
}
/** 卡片內的 CVE 編號：最多列 3 個，其餘收成「+N」。 */
function cveChips(items) {
  const cves = items.map((item) => item.cve).filter(Boolean);
  if (!cves.length) return [el('span', 'cve', t('noCve'))];
  const shown = cves.length > 4 ? cves.slice(0, 3) : cves;
  const nodes = shown.map(cveLink);
  if (shown.length < cves.length) {
    const more = el('span', 'cve cve-more', `+${cves.length - shown.length}`);
    more.title = cves.slice(shown.length).join(', ');
    nodes.push(more);
  }
  return nodes;
}
function statusSelect(current, view, onChange) {
  const wrap = el('label', 'status');
  const select = el('select');
  select.setAttribute('aria-label', t('status'));
  select.dataset.focusKey = 'status';
  for (const name of [...(current === 'mixed' ? ['mixed'] : []), 'open', 'not_affected', 'done']) {
    const option = el('option', '', t(name)); option.value = name; option.selected = name === current; option.disabled = name === 'mixed'; select.append(option);
  }
  select.addEventListener('change', () => onChange({ status: { [view]: select.value } }));
  wrap.classList.toggle('status-set', current !== 'open');
  wrap.append(select, icon('chevron'));
  return wrap;
}
/**
 * 一張卡片：同公告、同期限的一組 CVE（見 agenda.js mergeCards）。
 * @param {{item:object, items:object[], entry:object, status:string, deadline:object|null, diff?:number, isNew?:boolean, siblings?:number}} row
 */
export function renderRow(row, view, isOpen, onChange, onOpen) {
  const { item, items, deadline } = row;
  const li = el('li', 'row');
  li.classList.toggle('overdue', row.diff < 0);
  li.classList.toggle('open', isOpen);
  li.append(deadline ? tierBadge(deadline.days, deadline.estimated) : el('span', 'tier tier-none', '—'));
  const body = el('div', 'body');
  const line = el('div', 'line1');
  line.append(...cveChips(items));
  if (row.isNew) { const badge = el('span', 'new', t('isNew')); badge.title = t('newTitle'); line.append(badge); }
  const product = el('a', 'product', productName(item.title));
  product.href = item.url; product.title = item.title; product.target = '_blank'; product.rel = 'noopener';
  line.append(product);
  const meta = el('div', 'meta');
  meta.append(el('span', '', t(`cat.${item.categories?.[0] ?? 'other'}`)));
  if (item.publishedAt) meta.append(el('span', '', t('nicsOn', { date: taipeiDateOf(item.publishedAt).slice(5).replace('-', '/') })));
  if (items.some((i) => i.specified)) meta.append(el('span', '', t('specified')));
  if (items.some((i) => i.indicators?.kev === '是')) meta.append(el('span', 'kev', t('kevShort')));
  for (const [condition, key] of [[items.some((i) => i.tableMismatch), 'mismatch'], [item.parseStatus === 'no_deadline', 'noDeadline'], [item.parseStatus === 'error', 'parseError']]) {
    if (condition) meta.append(el('span', 'flag', t(key)));
  }
  if (row.siblings) meta.append(el('span', 'siblings', t('siblings', { n: row.siblings })));
  const toggle = button('details-toggle', t(isOpen ? 'collapse' : 'details'), () => onOpen(!isOpen));
  toggle.dataset.focusKey = 'details'; toggle.setAttribute('aria-expanded', String(isOpen)); toggle.append(icon('chevron'));
  meta.append(toggle);
  body.append(line, meta);
  const right = el('div', 'right');
  right.append(dueCell(row, deadline), statusSelect(row.status, view, onChange));
  li.append(body, right);
  if (isOpen) li.append(renderDetails(row, onChange));
  return li;
}
function indicatorLine(item) {
  return ['kev', 'automatable', 'impact'].map((key) => `${t(key)}：${item.indicators?.[key] ? t(values[item.indicators[key]] ?? item.indicators[key]) : '—'}`).join(' · ');
}
function renderDetails(row, onChange) {
  const { item, items, entry, deadline } = row;
  const single = items.length === 1;
  const details = el('div', 'details');
  const title = el('a', 'details-title', item.title);
  title.href = item.url; title.target = '_blank'; title.rel = 'noopener'; title.append(' ', icon('external'));
  const permalink = el('a', 'permalink', t('permalink')); permalink.href = pathForLang(getLang(), `/a/${encodeURIComponent(item.alias)}`);
  details.append(title, permalink);
  const grid = el('dl', 'detail-grid');
  const field = (key, value, wide = false) => {
    const wrap = el('div', wide ? 'field wide' : 'field');
    const dd = el('dd'); dd.append(value);
    wrap.append(el('dt', '', t(key)), dd); grid.append(wrap); return dd;
  };
  for (const key of single ? ['kev', 'automatable', 'impact'] : []) {
    if (item.parseStatus === 'no_deadline') {
      const select = el('select', 'input');
      select.dataset.focusKey = `indicator-${key}`; select.setAttribute('aria-label', t(key));
      for (const value of ['', ...(key === 'impact' ? ['完全控制', '部分控制'] : ['是', '否'])]) {
        const option = el('option', '', t(values[value] ?? 'choose')); option.value = value;
        option.selected = (entry.indicators?.[key] ?? '') === value; select.append(option);
      }
      select.addEventListener('change', () => onChange({ indicators: { ...(entry.indicators ?? {}), [key]: select.value } }));
      field(key, select);
    } else field(key, item.indicators?.[key] ? t(values[item.indicators[key]] ?? item.indicators[key]) : '—');
  }
  field('published', taipei(item.publishedAt) || '—');
  const aware = el('input', 'input'); aware.type = 'date'; aware.value = deadline?.awareDate ?? entry.awareDate ?? taipeiDateOf(item.publishedAt);
  aware.dataset.focusKey = 'aware'; aware.setAttribute('aria-label', t('aware'));
  aware.addEventListener('change', () => onChange({ awareDate: aware.value || undefined }));
  const awareCell = field('aware', aware); awareCell.append(el('small', '', t('awareHint')));
  if (deadline?.instant) {
    const dl = field('deadlineLabel', taipei(deadline.instant));
    if (deadline.estimated) dl.append(' ', el('small', '', t('estimateType', { n: deadline.type })));
  }
  if (single && item.cve) field('cveLabel', gapLine(item), true);
  details.append(grid);
  if (!single) {
    const list = el('ul', 'cve-list');
    for (const member of items) {
      const entryNode = el('li');
      entryNode.append(cveLink(member.cve), el('span', 'cve-indicators', indicatorLine(member)), el('span', 'cve-gap', gapLine(member)));
      if (member.tableMismatch) entryNode.append(el('span', 'flag', t('mismatch')));
      list.append(entryNode);
    }
    details.append(list);
  }
  return details;
}
