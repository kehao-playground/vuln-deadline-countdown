import { countdownParts, taipeiDateOf } from '../rules.js';
import { productName } from '../agenda.js';
import { t, getLang } from '../i18n.js';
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
function statusSelect(entry, view, onChange) {
  const wrap = el('label', 'status');
  const select = el('select');
  select.setAttribute('aria-label', t('status'));
  select.dataset.focusKey = 'status';
  const current = entry.status?.[view] ?? 'open';
  for (const name of ['open', 'not_affected', 'done']) {
    const option = el('option', '', t(name)); option.value = name; option.selected = name === current; select.append(option);
  }
  select.addEventListener('change', () => onChange({ status: { ...(entry.status ?? {}), [view]: select.value } }));
  wrap.classList.toggle('status-set', current !== 'open');
  wrap.append(select, icon('chevron'));
  return wrap;
}
/**
 * @param {{item:object, entry:object, deadline:object|null, diff?:number, isNew?:boolean}} row
 */
export function renderRow(row, view, isOpen, onChange, onOpen) {
  const { item, entry, deadline } = row;
  const li = el('li', 'row');
  li.classList.toggle('overdue', row.diff < 0);
  li.classList.toggle('open', isOpen);
  li.append(deadline ? tierBadge(deadline.days, deadline.estimated) : el('span', 'tier tier-none', '—'));
  const body = el('div', 'body');
  const line = el('div', 'line1');
  if (item.cve) {
    const link = el('a', 'cve', item.cve);
    link.href = `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(item.cve)}`; link.target = '_blank'; link.rel = 'noopener';
    line.append(link);
  } else line.append(el('span', 'cve', t('noCve')));
  if (row.isNew) { const badge = el('span', 'new', t('isNew')); badge.title = t('newTitle'); line.append(badge); }
  const product = el('a', 'product', productName(item.title));
  product.href = item.url; product.title = item.title; product.target = '_blank'; product.rel = 'noopener';
  line.append(product);
  const meta = el('div', 'meta');
  meta.append(el('span', '', t(`cat.${item.categories?.[0] ?? 'other'}`)));
  if (item.publishedAt) meta.append(el('span', '', t('nicsOn', { date: taipeiDateOf(item.publishedAt).slice(5).replace('-', '/') })));
  if (item.specified) meta.append(el('span', '', t('specified')));
  if (item.indicators?.kev === '是') meta.append(el('span', 'kev', t('kevShort')));
  for (const [condition, key] of [[item.tableMismatch, 'mismatch'], [item.parseStatus === 'no_deadline', 'noDeadline'], [item.parseStatus === 'error', 'parseError']]) {
    if (condition) meta.append(el('span', 'flag', t(key)));
  }
  const toggle = button('details-toggle', t(isOpen ? 'collapse' : 'details'), () => onOpen(!isOpen));
  toggle.dataset.focusKey = 'details'; toggle.setAttribute('aria-expanded', String(isOpen)); toggle.append(icon('chevron'));
  meta.append(toggle);
  body.append(line, meta);
  const right = el('div', 'right');
  right.append(dueCell(row, deadline), statusSelect(entry, view, onChange));
  li.append(body, right);
  if (isOpen) li.append(renderDetails(row, onChange));
  return li;
}
function renderDetails(row, onChange) {
  const { item, entry, deadline } = row;
  const details = el('div', 'details');
  const title = el('a', 'details-title', item.title);
  title.href = item.url; title.target = '_blank'; title.rel = 'noopener'; title.append(' ', icon('external'));
  details.append(title);
  const grid = el('dl', 'detail-grid');
  const field = (key, value, wide = false) => {
    const wrap = el('div', wide ? 'field wide' : 'field');
    const dd = el('dd'); dd.append(value);
    wrap.append(el('dt', '', t(key)), dd); grid.append(wrap); return dd;
  };
  for (const key of ['kev', 'automatable', 'impact']) {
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
  if (item.cve) field('cveLabel', gapLine(item), true);
  details.append(grid);
  return details;
}
