import { describe, it, expect } from 'vitest';
import { parseView, deadlineForView, migrateEntry } from '../public/view.js';

// Ivanti 公告值（fixture d2.html）：曝露 3 天／未曝露 60 天
const ivanti = {
  parseStatus: 'ok',
  specified: false,
  exposed: { days: 3, label: '3天' },
  unexposed: { days: 60, label: '60天' },
  publishedAt: '2026-11-18T14:07:44+08:00',
};

const oracle = {
  parseStatus: 'ok',
  specified: true,
  exposed: { days: 3, label: '3天' },
  unexposed: { days: 3, label: '3天' },
  publishedAt: '2026-11-19T14:45:39+08:00',
};

const noDeadline = {
  parseStatus: 'no_deadline',
  specified: false,
  exposed: null,
  unexposed: null,
  publishedAt: '2026-11-04T10:41:27+08:00',
};

describe('parseView', () => {
  it('空 query → public', () => expect(parseView('')).toBe('public'));
  it('?view=internal → internal', () => expect(parseView('?view=internal')).toBe('internal'));
  it('無效值 → public', () => expect(parseView('?view=foo')).toBe('public'));
});

describe('deadlineForView', () => {
  it('兩層：public → 曝露 3 天', () => {
    const d = deadlineForView(ivanti, {}, 'public');
    expect(d).not.toBeNull();
    expect(d!.days).toBe(3);
    expect(d!.sideLabel).toBe('曝露於公眾網路');
    expect(d!.estimated).toBe(false);
    // 知悉日 2026-11-18 + 3 天 → 2026-11-21T23:59:59.999+08:00
    expect(d!.instant).toBe('2026-11-21T15:59:59.999Z');
  });

  it('兩層：internal → 未曝露 60 天', () => {
    const d = deadlineForView(ivanti, {}, 'internal');
    expect(d!.days).toBe(60);
    expect(d!.sideLabel).toBe('未曝露於公眾網路');
    expect(d!.instant).toBe('2027-01-17T15:59:59.999Z');
  });

  it('指定期限兩檢視相同', () => {
    const p = deadlineForView(oracle, {}, 'public');
    const i = deadlineForView(oracle, {}, 'internal');
    expect(p!.days).toBe(3);
    expect(i!.days).toBe(3);
    expect(p!.sideLabel).toBe('指定期限');
    expect(i!.sideLabel).toBe('指定期限');
    expect(p!.instant).toBe(i!.instant);
  });

  it('internal 為待下次系統更新 → instant null', () => {
    const item = {
      ...ivanti,
      unexposed: { days: null, label: '待下次系統更新' },
    };
    const d = deadlineForView(item, {}, 'internal');
    expect(d).not.toBeNull();
    expect(d!.days).toBeNull();
    expect(d!.instant).toBeNull();
  });

  it('no_deadline + 完整指標 → 表一推估', () => {
    const ind = { kev: '否', automatable: '是', impact: '完全控制' };
    const p = deadlineForView(noDeadline, { indicators: ind }, 'public');
    // 曝露 Y/N/Y/完全 → 類型 5 = 3 天
    expect(p!.days).toBe(3);
    expect(p!.type).toBe(5);
    expect(p!.estimated).toBe(true);
    const i = deadlineForView(noDeadline, { indicators: ind }, 'internal');
    // 未曝露 N/N/Y/完全 → 類型 13 = 60 天
    expect(i!.days).toBe(60);
    expect(i!.type).toBe(13);
  });

  it('no_deadline + 指標不完整 → null', () => {
    expect(deadlineForView(noDeadline, {}, 'public')).toBeNull();
    expect(
      deadlineForView(noDeadline, { indicators: { kev: '否', automatable: '', impact: '' } }, 'public')
    ).toBeNull();
  });

  it('知悉日覆寫', () => {
    const d = deadlineForView(ivanti, { awareDate: '2026-11-20' }, 'public');
    expect(d!.awareDate).toBe('2026-11-20');
    expect(d!.instant).toBe('2026-11-23T15:59:59.999Z');
  });
});

describe('migrateEntry', () => {
  it('舊 exposure=exposed → status.public', () => {
    expect(migrateEntry({ exposure: 'exposed', status: 'done' })).toEqual({
      status: { public: 'done' },
    });
  });
  it('舊 exposure=unexposed → status.internal', () => {
    expect(migrateEntry({ exposure: 'unexposed', status: 'not_affected' })).toEqual({
      status: { internal: 'not_affected' },
    });
  });
  it('舊 exposure 未知／缺省 → 兩側皆設', () => {
    expect(migrateEntry({ status: 'done' })).toEqual({
      status: { public: 'done', internal: 'done' },
    });
    expect(migrateEntry({ exposure: 'unknown', status: 'done' })).toEqual({
      status: { public: 'done', internal: 'done' },
    });
  });
  it('已是新格式 → 不變', () => {
    const entry = { awareDate: '2026-11-20', status: { public: 'done' } };
    expect(migrateEntry(entry)).toEqual(entry);
  });
  it('舊格式保留 awareDate 與 indicators，丟棄 exposure', () => {
    const ind = { kev: '否', automatable: '是', impact: '完全控制' };
    expect(
      migrateEntry({ exposure: 'exposed', status: 'open', awareDate: '2026-11-19', indicators: ind })
    ).toEqual({ awareDate: '2026-11-19', indicators: ind, status: { public: 'open' } });
  });
});
