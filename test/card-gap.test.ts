import { describe, expect, it } from 'vitest';
import { setLang } from '../public/i18n.js';
import { gapLine } from '../public/ui/card.js';

describe('CVE 紀錄與 NICS 公告時間差', () => {
  const record = { status: 'ok', datePublished: '2026-11-10T00:00:00Z' };
  const item = { cveRecord: record, firstNicsDate: '2026-11-18', gapDays: 8 };
  it('正差距、同日與紀錄較晚均依實際時間順序顯示', () => {
    setLang('zh-Hant');
    expect(gapLine(item)).toBe('CVE 紀錄發布 2026-11-10 → NICS 首次公告 2026-11-18（相差 8 天）');
    expect(gapLine({ ...item, firstNicsDate: '2026-11-10', gapDays: 0 }))
      .toBe('CVE 紀錄發布 2026-11-10 → NICS 首次公告 2026-11-10（同日）');
    expect(gapLine({ ...item, firstNicsDate: '2026-11-05', gapDays: -5 }))
      .toBe('NICS 首次公告 2026-11-05 → CVE 紀錄發布 2026-11-10（CVE 紀錄晚 5 天發布）');
    expect(gapLine({ ...item, cveRecord: null })).toBe('CVE 紀錄發布日：尚未取得');
    expect(gapLine({ ...item, cveRecord: { status: 'not_found', datePublished: null } })).toBe('CVE 紀錄發布日：查無資料');
  });
  it('英文依照相同順序區分正差距、同日與紀錄較晚', () => {
    setLang('en');
    expect(gapLine(item)).toBe('CVE record published 2026-11-10 → NICS first advisory 2026-11-18 (8 days later)');
    expect(gapLine({ ...item, firstNicsDate: '2026-11-10', gapDays: 0 }))
      .toBe('CVE record published 2026-11-10 → NICS first advisory 2026-11-10 (same day)');
    expect(gapLine({ ...item, firstNicsDate: '2026-11-05', gapDays: -5 }))
      .toBe('NICS first advisory 2026-11-05 → CVE record published 2026-11-10 (record published 5 days later)');
  });
});
