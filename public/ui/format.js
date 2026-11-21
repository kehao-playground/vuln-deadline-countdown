import { MESSAGES } from '../i18n.js';

export function formatCountdown({ days, hms, overdue }, lang) {
  const key = overdue ? (days === 0 ? 'expiredShort' : 'expired') : (days === 0 ? 'remainingShort' : 'remaining');
  return MESSAGES[lang][key].replace(/\{(\w+)\}/g, (_, name) => String({ days, time: hms }[name]));
}
