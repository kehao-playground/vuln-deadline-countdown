import { describe, expect, it } from 'vitest';
import { GROUPS, TOPICS, PRESETS } from '../public/categories.js';
import { MESSAGES, langFromPath, pathForLang, setLang, t, formatDay } from '../public/i18n.js';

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
  it('語言由路徑決定，並可換算另一語言的路徑', () => {
    expect(langFromPath('/')).toBe('zh-Hant');
    expect(langFromPath('/en')).toBe('en');
    expect(langFromPath('/en/')).toBe('en');
    expect(langFromPath('/en/a/x')).toBe('en');
    expect(langFromPath('/english')).toBe('zh-Hant');
    expect(pathForLang('en', '/', '?view=internal')).toBe('/en/?view=internal');
    expect(pathForLang('zh-Hant', '/en/')).toBe('/');
    expect(pathForLang('zh-Hant', '/en/a/x')).toBe('/a/x');
    expect(pathForLang('en', '/a/x')).toBe('/en/a/x');
  });
  it('formatDay 可指定語系', () => {
    expect(formatDay('2026-11-22', 'en')).toBe('Sun, Nov 22');
    expect(formatDay('2026-11-22', 'zh-Hant')).toBe('11月22日（日）');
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
