import { deadlineTier } from '../rules.js';
import { t } from '../i18n.js';
import { el } from './dom.js';

const tierClasses = { d3: 'tier tier-3', d14: 'tier tier-14', d60: 'tier tier-60', next: 'tier tier-next', custom: 'tier tier-other' };
/** 期限等級對應的 CSS class；Worker 端 SSR 與瀏覽器共用。 */
export const tierClass = (days) => tierClasses[deadlineTier(days)];

export function tierBadge(days, estimated = false) {
  const badge = el('span', tierClass(days), days === null ? t('next') : t('days', { n: days }));
  if (estimated) { badge.classList.add('estimated'); badge.title = t('estimated').trim(); }
  return badge;
}

export function renderLegend(container) {
  container.replaceChildren();
  for (const days of [3, 14, 60, null]) {
    const line = el('p', 'legend-line');
    line.append(tierBadge(days), el('span', '', days === null ? t('legendNext') : t('legendDays', { n: days })));
    container.append(line);
  }
  container.append(el('p', 'legend-source', t('legendSource')));
}
