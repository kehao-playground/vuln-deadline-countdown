import { describe, expect, it } from 'vitest';
import { formatCountdown } from '../public/ui/format.js';

describe('formatCountdown', () => {
  it.each([
    ['zh-Hant', 0, false, '剩 00:41:08'],
    ['zh-Hant', 2, false, '剩 2 天 00:41:08'],
    ['zh-Hant', 0, true, '已逾期 00:41:08'],
    ['zh-Hant', 2, true, '已逾期 2 天 00:41:08'],
    ['en', 0, false, '00:41:08 left'],
    ['en', 2, false, '2d 00:41:08 left'],
    ['en', 0, true, 'Overdue 00:41:08'],
    ['en', 2, true, 'Overdue 2d 00:41:08'],
  ])('%s days=%s overdue=%s', (lang, days, overdue, expected) => {
    expect(formatCountdown({ days, overdue, hms: '00:41:08' }, lang)).toBe(expected);
  });
});
