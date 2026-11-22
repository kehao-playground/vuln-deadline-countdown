import { describe, expect, it } from 'vitest';
import { GROUPS, TOPICS, PRESETS } from '../public/categories.js';
import { MESSAGES, resolveLang, setLang, t } from '../public/i18n.js';

describe('i18n', () => {
  it('語系鍵值一致，並包含每個分類、群組及預設', () => {
    expect(Object.keys(MESSAGES.en).sort()).toEqual(Object.keys(MESSAGES['zh-Hant']).sort());
    for (const locale of Object.values(MESSAGES) as Record<string, string>[]) {
      for (const id of [...Object.keys(TOPICS), 'other']) expect(locale[`cat.${id}`]).toBeTruthy();
      for (const group of GROUPS) expect(locale[`group.${group.id}`]).toBeTruthy();
      for (const preset of PRESETS) expect(locale[`preset.${preset.id}`]).toBeTruthy();
    }
  });
  it('插入參數', () => {
    setLang('en');
    expect(t('results', { n: 3 })).toBe('3 results');
    setLang('zh-Hant');
    expect(t('results', { n: 3 })).toBe('顯示 3 項');
  });
  it('偏好優先，否則偵測中文', () => {
    expect(resolveLang('en', ['zh-TW'])).toBe('en');
    expect(resolveLang('zh-Hant', ['en-US'])).toBe('zh-Hant');
    expect(resolveLang(null, ['en-US', 'zh-TW'])).toBe('zh-Hant');
    expect(resolveLang('invalid', ['fr', 'en-US'])).toBe('en');
    expect(resolveLang(null, [])).toBe('en');
  });
  it('標題、臺灣適用範圍與中文原文依語系顯示', () => {
    expect(MESSAGES['zh-Hant'].title).toBe('臺灣資安弱點處置期限倒數');
    expect(MESSAGES['zh-Hant'].titleShort).toBe('弱點處置期限倒數（臺灣）');
    expect(MESSAGES.en.title).toBe('Taiwan Vulnerability Remediation Deadline Countdown');
    expect(MESSAGES.en.titleShort).toBe('TW Vuln Deadlines');
    expect(MESSAGES.en.scopeQuote1).toBe(MESSAGES['zh-Hant'].scopeQuote1);
    expect(MESSAGES.en.scopeQuote2).toBe(MESSAGES['zh-Hant'].scopeQuote2);
    expect(MESSAGES.en.scopeDisclaimer).toContain('Taipei time (UTC+8)');
    expect(MESSAGES.en.method2).not.toContain('Taipei');
  });
});
