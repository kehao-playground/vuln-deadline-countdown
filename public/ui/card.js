import { countdownParts, taipeiDateOf, taipeiToday } from '../rules.js';
import { deadlineForView } from '../view.js';
import { t, getLang } from '../i18n.js';
import { el, button, taipei, icon } from './dom.js';
import { formatCountdown } from './format.js';
import { tierBadge } from './tier.js';

const countdownClasses = { red: 'countdown red', orange: 'countdown orange', amber: 'countdown amber', green: 'countdown green' };
const values = { '是': 'yes', '否': 'no', '完全控制': 'total', '部分控制': 'partial' };

function chip(id) { return el('span', 'category-chip', t(`cat.${id}`)); }
export function patchCountdown(card, now = Date.now()) {
  const countdown = card.querySelector('[data-instant]');
  if (!countdown) return;
  const instant = countdown.dataset.instant;
  const diff = new Date(instant).getTime() - now;
  const color = diff < 24 * 3600000 ? 'red' : diff < 72 * 3600000 ? 'orange' : diff <= 7 * 86400000 ? 'amber' : 'green';
  countdown.className = countdownClasses[color];
  countdown.textContent = formatCountdown(countdownParts(instant, now), getLang());
  card.classList.toggle('urgent', color === 'red');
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
export function renderCard(item, entry, view, bucket, isOpen, onChange, onOpen) {
  const deadline = deadlineForView(item, entry, view);
  const card = el('article', 'vuln-card card');
  card.classList.toggle('soon-card', bucket === 'soon');
  card.classList.toggle('overdue-card', bucket === 'overdue');
  card.dataset.sortInstant = deadline?.instant ?? '';
  card.dataset.bucket = bucket;
  const main = el('div', 'card-main');
  const head = el('div', 'card-head');
  if (deadline) head.append(tierBadge(deadline.days, deadline.estimated));
  if (item.cve) {
    const link = el('a', 'cve-link', item.cve);
    link.append(' ', icon('external'));
    link.href = `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(item.cve)}`;
    link.target = '_blank'; link.rel = 'noopener'; head.append(link);
  } else head.append(el('span', 'cve-link', t('noCve')));
  for (const [condition, key] of [[item.specified, 'specified'], [item.tableMismatch, 'mismatch'], [item.parseStatus === 'no_deadline', 'noDeadline'], [item.parseStatus === 'error', 'parseError']]) {
    if (condition) head.append(el('span', 'small-badge', t(key)));
  }
  main.append(head);
  const countdown = el('div', 'count-block');
  if (deadline?.instant) {
    const time = el('div', 'countdown');
    time.dataset.instant = deadline.instant;
    countdown.append(time, el('span', 'deadline-date', t('deadline', { date: taipei(deadline.instant) })));
  } else countdown.append(el('div', 'deadline-date', deadline?.days === null ? t('next') : t('estimateNeeded')));
  main.append(countdown);
  const title = el('a', 'card-title-link', item.title);
  title.href = item.url; title.title = item.title; title.target = '_blank'; title.rel = 'noopener';
  main.append(title);
  const chips = el('div', 'chips');
  for (const id of (item.categories ?? []).slice(0, 3)) chips.append(chip(id));
  if (item.categories?.length > 3) chips.append(el('span', 'category-chip', `+${item.categories.length - 3}`));
  main.append(chips);
  card.append(main);

  const footer = el('div', 'card-footer');
  const status = el('div', 'join status-controls');
  for (const name of ['open', 'not_affected', 'done']) {
    const active = (entry.status?.[view] ?? 'open') === name;
    const control = button('btn join-item', t(name), () => onChange({ status: { ...(entry.status ?? {}), [view]: name } }));
    control.dataset.focusKey = `status-${name}`;
    control.setAttribute('aria-pressed', String(active));
    status.append(control);
  }
  footer.append(status);
  const detailButton = button(isOpen ? 'details-button expanded' : 'details-button', t('details'), () => onOpen(!isOpen));
  detailButton.dataset.focusKey = 'details';
  detailButton.append(icon('chevron'));
  detailButton.setAttribute('aria-expanded', String(isOpen));
  footer.append(detailButton); card.append(footer);
  if (isOpen) {
    const details = el('div', 'details-body');
    const grid = el('dl', 'detail-grid');
    function field(key, value, className = '') {
      const item = el('div', `detail-field ${className}`);
      const content = el('dd', 'detail-value');
      content.append(value);
      item.append(el('dt', '', t(key)), content);
      grid.append(item);
      return content;
    }
    for (const key of ['kev', 'automatable', 'impact']) {
      if (item.parseStatus === 'no_deadline') {
        const select = el('select', 'select select-bordered select-sm detail-input');
        select.dataset.focusKey = `indicator-${key}`;
        select.setAttribute('aria-label', t(key));
        for (const value of ['', ...(key === 'impact' ? ['完全控制', '部分控制'] : ['是', '否'])]) {
          const option = el('option', '', t(values[value] ?? 'choose')); option.value = value;
          option.selected = (entry.indicators?.[key] ?? '') === value; select.append(option);
        }
        select.addEventListener('change', () => onChange({ indicators: { ...(entry.indicators ?? {}), [key]: select.value } }));
        field(key, select);
      } else field(key, item.indicators?.[key] ? t(values[item.indicators[key]] ?? item.indicators[key]) : '—');
    }
    field('published', taipei(item.publishedAt) || '—');
    if (item.cve) field('cveLabel', gapLine(item), 'detail-wide');
    const date = el('input', 'input input-bordered input-sm detail-input');
    date.dataset.focusKey = 'aware';
    date.setAttribute('aria-label', t('aware'));
    date.type = 'date'; date.value = entry.awareDate ?? deadline?.awareDate ?? (item.publishedAt ? taipeiDateOf(item.publishedAt) : taipeiToday());
    date.addEventListener('change', () => onChange({ awareDate: date.value || undefined }));
    field('aware', date).append(el('small', 'detail-hint', t('awareHint')));
    details.append(grid);
    if (deadline?.estimated) details.append(el('p', '', t('estimateType', { n: deadline.type })));
    if (item.categories?.length > 3) {
      const allChips = el('div', 'chips');
      for (const category of item.categories) allChips.append(chip(category));
      details.append(allChips);
    }
    card.append(details);
  }
  patchCountdown(card);
  return card;
}
