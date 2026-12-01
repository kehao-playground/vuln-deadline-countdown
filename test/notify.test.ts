import { describe, expect, it } from 'vitest';
import { buildTelegramMessage } from '../src/notify';

const base = {
  alias: 'a2', title: 'Veeam <Backup>存在高風險安全漏洞(CVE-2026-107238)，請儘速確認並進行處置', url: 'https://nics.example/a2',
  publishedAt: '2026-11-16T10:00:00+08:00', parseStatus: 'ok', firstNicsDate: '2026-11-16', cveRecord: null, gapDays: null,
  categories: ['backup'], categorySource: 'announcement', specified: false, tableMismatch: false,
};

describe('buildTelegramMessage', () => {
  it('同期限 CVE 合併、不同期限分段、HTML 跳脫、連回公告頁', () => {
    const text = buildTelegramMessage([
      { ...base, cve: 'CVE-2026-107238', exposed: { days: 14, label: '14天' }, unexposed: { days: null, label: '待下次系統更新' }, indicators: { kev: '否', automatable: '否', impact: '完全控制' } },
      { ...base, cve: 'CVE-2026-107240', exposed: { days: 14, label: '14天' }, unexposed: { days: null, label: '待下次系統更新' }, indicators: { kev: '否', automatable: '否', impact: '完全控制' } },
      { ...base, cve: 'CVE-2026-107239', exposed: { days: 60, label: '60天' }, unexposed: { days: null, label: '待下次系統更新' }, indicators: { kev: '否', automatable: '否', impact: '部分控制' }, tableMismatch: true },
    ] as any, 'https://x.test');
    expect(text).toContain('🟠 <b>14 天｜Veeam &lt;Backup&gt;</b>');
    expect(text).toContain('<a href="https://nvd.nist.gov/vuln/detail/CVE-2026-107238">CVE-2026-107238</a>、<a href="https://nvd.nist.gov/vuln/detail/CVE-2026-107240">CVE-2026-107240</a>\n曝露於公眾網路：14 天（期限 2026-11-30）\n內部網路：待下次系統更新');
    expect(text).toContain('CVE-2026-107239</a>\n曝露於公眾網路：60 天（期限 2027-01-15）');
    expect(text).toContain('與表一不符，以公告為準');
    expect(text).toContain('已知被利用：否 · 被自動化利用：否 · 影響：完全控制');
    expect(text).toContain('<a href="https://x.test/a/a2">本站頁面</a>');
    expect(text).toContain('NICS 2026-11-16 公告');
  });
  it('60 天與待下次系統更新的標記', () => {
    const d60 = buildTelegramMessage([{ ...base, cve: 'CVE-3', exposed: { days: 60, label: '60天' }, unexposed: { days: null, label: '待下次系統更新' }, indicators: null }] as any, 'https://x.test');
    expect(d60).toContain('🔵 <b>60 天｜');
    const next = buildTelegramMessage([{ ...base, cve: 'CVE-4', exposed: { days: null, label: '待下次系統更新' }, unexposed: { days: null, label: '待下次系統更新' }, indicators: null }] as any, 'https://x.test');
    expect(next).toContain('⚪ <b>待下次系統更新｜');
  });
  it('指定期限與未載明期限', () => {
    const specified = buildTelegramMessage([{ ...base, alias: 'a1', cve: 'CVE-1', specified: true, exposed: { days: 3, label: '3天' }, unexposed: { days: 3, label: '3天' }, indicators: null }] as any, 'https://x.test');
    expect(specified).toContain('🔴 <b>3 天｜');
    expect(specified).toContain('公告指定期限：3 天（期限 2026-11-19）');
    const none = buildTelegramMessage([{ ...base, alias: 'a3', cve: 'CVE-2', parseStatus: 'no_deadline', exposed: null, unexposed: null, indicators: null }] as any, 'https://x.test');
    expect(none).toContain('⚫ <b>未載明期限｜');
    expect(none).toContain('公告未載明期限，請依表一自行評估');
  });
});
