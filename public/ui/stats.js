import { t } from '../i18n.js';
import { el } from './dom.js';

export function renderStats(data) {
  const summary = document.getElementById('stats-summary');
  const body = document.getElementById('stats-body');
  body.replaceChildren();
  const stats = data?.stats;
  if (!stats) { summary.textContent = t('statsEmpty'); return; }
  summary.textContent = stats.n ? t('statsSummary', stats) : t('statsEmpty');
  if (data.coverage.pending > 0) body.append(el('p', '', t('coverage', data.coverage)));
  const max = Math.max(1, ...stats.histogram.map((bucket) => bucket.count));
  for (const bucket of stats.histogram) {
    const row = el('div', 'hist-row');
    const bar = el('div', 'hist-bar'), fill = el('div', 'hist-fill');
    fill.style.width = `${100 * bucket.count / max}%`; bar.append(fill);
    row.append(el('span', '', t(`hist.${bucket.key}`)), bar, el('span', '', bucket.count));
    body.append(row);
  }
  const table = el('table', 'stats-table'), header = el('tr');
  for (const key of ['year', 'count', 'median', 'recordLater']) header.append(el('th', '', t(key)));
  table.append(header);
  for (const year of stats.byYear) {
    const row = el('tr');
    for (const value of [year.year, year.n, year.median ?? '—', year.recordLater ?? 0]) row.append(el('td', '', value));
    table.append(row);
  }
  body.append(table, el('p', '', t('definition', { later: stats.recordLater ?? 0, old: stats.excludedOld })));
}
