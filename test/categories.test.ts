import { describe, it, expect } from 'vitest';
import { classify, matchesPrefs, migratePrefs, TOPICS, OTHER_ID } from '../public/categories.js';
import { extractNextData, walkAllListItems } from '../src/parse';
import listFixture from './fixtures/page.html?raw';

describe('classify', () => {
  const cases: Array<[string, string[]]> = [
    ['PHP存在高風險安全漏洞(CVE-2024-4577)，請儘速確認並進行修補', ['php']],
    ['Go存在高風險安全漏洞(CVE-2026-111943)，請儘速確認並進行處置', ['go']],
    ['Google Android存在高風險安全漏洞(CVE-2026-58882)，請儘速確認並進行處置', ['mobile']],
    ['Linux Kernel存在高風險安全漏洞(CVE-2026-98432)，請儘速確認並進行處置', ['linux']],
    ['Fortinet FortiOS與FortiSASE存在高風險安全漏洞(CVE-2026-126253)，請儘速確認並進行處置', ['firewall']],
    ['Synology DSM存在高風險安全漏洞(CVE-2026-76954)，請儘速確認並進行處置', ['nas']],
    ['Oracle Java SE與Oracle GraalVM存在高風險安全漏洞(CVE-2026-114938)，請儘速確認並進行處置', ['java']],
    ['Broadcom VMWare存在高風險安全漏洞(CVE-2025-41244)，請儘速確認並進行修補', ['virt']],
    ['Cisco Secure FMC存在高風險安全漏洞(CVE-2025-20265)，請儘速確認並進行修補', ['firewall']],
    ['Google Chrome、Microsoft Edge及Brave瀏覽器存在高風險安全漏洞', ['browser']],
    ['Veeam Management Pack for Microsoft System Center存在3項高風險安全漏洞', ['backup']],
    ['Apache HTTP Server存在高風險安全漏洞(CVE-2026-119618)，請儘速確認並進行處置', ['webmw']],
    ['Splunk Enterprise存在高風險安全漏洞', ['secprod']],
    ['Trend Micro Apex One管理主控台存在高風險安全漏洞', ['secprod']],
    ['Microsoft Office存在高風險安全漏洞', ['office']],
    ['Nagios XI存在高風險安全漏洞', ['itops']],
    ['Microsoft Microsoft 365 Apps for Enterprise\nMicrosoft Microsoft Office LTSC 2021', ['office']],
    ['PHP Group PHP', ['php']],
    ['Barracuda Networks Barracuda Email Security Gateway (ESG)', ['firewall']],
    ['ivanti Endpoint Manager', ['itops']],
    ['115年第三季警訊漏洞風險預測報告', ['other']],
    ['葳橋資訊單一簽入暨電子目錄服務系統存在高風險安全漏洞', ['twvendor']],
    ['HPE之Networking Instant On無線基地台存在高風險安全漏洞', ['router']],
  ];
  for (const [title, expected] of cases) {
    it(title, () => {
      expect(classify(title)).toEqual(expected);
    });
  }

  it('微軟每月安全更新 → windows + msserver + office（集合比對）', () => {
    expect(new Set(classify('微軟釋出115年11月份安全性更新'))).toEqual(
      new Set(['windows', 'msserver', 'office'])
    );
  });

  it('Microsoft Exchange Server → msserver + mail（集合比對）', () => {
    expect(new Set(classify('Microsoft Exchange Server存在高風險安全漏洞'))).toEqual(
      new Set(['msserver', 'mail'])
    );
  });

  it('ISE 不比對到 Enterprise 內的子字串', () => {
    expect(classify('Splunk Enterprise存在高風險安全漏洞')).toEqual(['secprod']);
    expect(classify('ISE存在高風險安全漏洞')).toEqual(['firewall']);
    expect(classify('Enterprise存在高風險安全漏洞')).toEqual(['other']);
  });

  it('短字詞區分大小寫、長 ASCII 字詞不分大小寫', () => {
    // Go (≤4 chars，區分大小寫) — 'google' 中不該命中；Golang (>4) 不分大小寫
    expect(classify('google存在高風險安全漏洞')).toEqual(['other']);
    expect(classify('GOLANG存在高風險安全漏洞')).toEqual(['go']);
  });

  it('平台文字中的 GitHub 發行管道不誤判 devtools', () => {
    expect(classify('Apache HTTP Server 2.4.55至2.4.70版本\nGitHub獨立發行之mod_h2模組')).toEqual(['webmw']);
  });

  it('Oracle Diameter Signaling Router 不誤判 router', () => {
    expect(classify('Oracle Communications Diameter Signaling Router 8.6.0版本')).toEqual(['other']);
  });

  it('MikroTik RouterOS → router', () => {
    expect(classify('MikroTik RouterOS存在高風險安全漏洞')).toEqual(['router']);
  });

  it('Cisco RV340 系列 → router', () => {
    expect(classify('Cisco RV340、RV340W、RV345及RV345P Dual WAN Gigabit VPN路由器')).toContain('router');
  });

  it('classify 結果依 TOPICS 順序且去重', () => {
    // windows → msserver → office 依 TOPIC_LIST 序
    const cats = classify('微軟釋出115年11月份安全性更新 Microsoft Office');
    expect(cats).toEqual(['windows', 'msserver', 'office']);
    expect(Object.keys(TOPICS)).toContain(cats[0]);
  });
});

describe('classify coverage：公告清單全部 380 則標題', () => {
  it('other 數量 ≤ 12', () => {
    const nextData = extractNextData(listFixture);
    const { items, totalWalked } = walkAllListItems(nextData);
    expect(totalWalked).toBe(380);
    expect(items.length).toBe(380);
    const unmatched: string[] = [];
    for (const it of items) {
      if (classify(it.title).includes(OTHER_ID)) unmatched.push(`${it.date} ${it.title}`);
    }
    console.log(`unmatched (${unmatched.length}):\n${unmatched.map((t) => '  ' + t).join('\n')}`);
    expect(unmatched.length).toBeLessThanOrEqual(12);
  });
});

describe('matchesPrefs', () => {
  it('selected 為 null → 全部顯示', () => {
    expect(matchesPrefs(['php'], null)).toBe(true);
    expect(matchesPrefs(['other'], null)).toBe(true);
    expect(matchesPrefs([], null)).toBe(true);
  });
  it('selected 為空陣列 → 全部隱藏', () => {
    expect(matchesPrefs(['php'], [])).toBe(false);
    expect(matchesPrefs([], [])).toBe(false);
  });
  it('任一主題重疊 → 顯示', () => {
    expect(matchesPrefs(['windows', 'office'], ['office', 'linux'])).toBe(true);
  });
  it('無重疊 → 隱藏', () => {
    expect(matchesPrefs(['php'], ['linux', 'k8s'])).toBe(false);
  });
});

describe('migratePrefs', () => {
  it('null → null', () => {
    expect(migratePrefs(null)).toBeNull();
    expect(migratePrefs(undefined)).toBeNull();
  });
  it('msapps → office + msserver', () => {
    expect(migratePrefs(['msapps'])).toEqual(['office', 'msserver']);
  });
  it('itops → itops + secprod', () => {
    expect(migratePrefs(['itops'])).toEqual(['itops', 'secprod']);
  });
  it('混合：舊 id 遷移、新 id 保留、未知 id 捨棄並去重', () => {
    expect(migratePrefs(['msapps', 'itops', 'php', 'nonsense', 'office'])).toEqual([
      'office', 'msserver', 'itops', 'secprod', 'php',
    ]);
  });
  it('空陣列 → 空陣列', () => {
    expect(migratePrefs([])).toEqual([]);
  });
});
