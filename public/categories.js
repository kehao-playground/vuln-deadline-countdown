// 弱點分類：依公告標題與「影響平台」文字比對主題。
// Worker（/api/vulns 回應時分類）與瀏覽器共用。

export const OTHER_ID = 'other';

/**
 * 群組 → 主題。terms 為字詞比對，patterns 為 regex 來源字串。
 * 字詞規則：含 ASCII 英數的字詞以 ASCII 邊界比對（\b 不適用，CJK 視為邊界）；
 * 長度 ≤4 區分大小寫，較長 ASCII 字詞不分大小寫；純 CJK 字詞為子字串比對。
 */
export const GROUPS = [
  {
    id: 'dev',
    label: '應用開發',
    topics: [
      {
        id: 'java',
        label: 'Java',
        terms: ['Java', 'GraalVM', 'JDK', 'OpenJDK', 'Spring', 'Struts', 'Log4j', 'Commons Text', 'Tomcat', 'WebLogic', 'Jackson'],
        patterns: ['Oracle釋出.*安全性更新'],
      },
      { id: 'php', label: 'PHP', terms: ['PHP', 'Laravel', 'Symfony', 'Composer'] },
      { id: 'go', label: 'Go', terms: ['Go', 'Golang'] },
      { id: 'nodejs', label: 'Node.js', terms: ['Node.js', 'npm', 'Next.js'] },
      { id: 'python', label: 'Python', terms: ['Python', 'Django', 'Flask', 'PyPI'] },
      { id: 'dotnet', label: '.NET', terms: ['.NET', 'ASP.NET'] },
      {
        id: 'webmw',
        label: 'Web 伺服器／中介軟體',
        terms: ['Apache HTTP', 'HTTP伺服器', 'Nginx', 'Tomcat', 'IIS', 'ActiveMQ', 'Kafka', 'Flink', 'RabbitMQ', 'OpenSSL', 'Brotli', 'NetWeaver', 'GeoServer', 'WebLogic', 'Fusion Middleware', 'E-Business Suite', 'Oracle Identity', 'Web Services Manager'],
        patterns: ['Oracle釋出.*安全性更新'],
      },
      {
        id: 'database',
        label: '資料庫',
        terms: ['PostgreSQL', 'pgAdmin', 'MongoDB', 'MySQL', 'MariaDB', 'Redis', 'Elasticsearch', 'SQL Server', 'Oracle Database'],
        patterns: ['Oracle釋出.*安全性更新'],
      },
      { id: 'devtools', label: '開發與 CI/CD 工具', terms: ['GitLab', 'Gitea', 'GitHub Enterprise', 'Jenkins', 'Visual Studio', 'JetBrains', 'TeamCity', 'Notepad++'] },
      { id: 'cms', label: '網站內容管理（CMS）', terms: ['WordPress', 'Drupal', 'Joomla'] },
    ],
  },
  {
    id: 'platform',
    label: '平台與基礎設施',
    topics: [
      { id: 'linux', label: 'Linux／開源系統元件', terms: ['Linux', 'Linux核心', 'APT', 'XZ', 'OpenSSH', 'Samba', 'CUPS', 'glibc', 'sudo', 'Inetutils', 'Telnetd', 'systemd', 'Ubuntu', 'Debian', 'Red Hat', 'RHEL'] },
      { id: 'k8s', label: 'Kubernetes／容器', terms: ['Kubernetes', 'K8s', 'Docker', 'containerd', 'runc', 'Helm', 'Rancher', 'OpenShift', 'Argo CD', 'ingress-nginx'] },
      { id: 'virt', label: '虛擬化', terms: ['VMware', 'vCenter', 'ESXi', 'vSphere', 'Hyper-V', 'Proxmox', 'Workspace ONE', 'Citrix Hypervisor'] },
      { id: 'backup', label: '備份', terms: ['Veeam', 'Commvault', 'RecoverPoint', 'Backup'] },
      {
        id: 'windows',
        label: 'Windows',
        terms: ['Windows', 'Microsoft作業系統', '微軟作業系統', 'Print Spooler', 'CLFS', 'SMB', 'SmartScreen', 'MSHTML', 'Hyper-V', '微軟支援診斷工具'],
        patterns: ['(微軟|Microsoft)釋出.*安全性更新'],
      },
      {
        id: 'msserver',
        label: 'Exchange／SharePoint',
        terms: ['Exchange', 'SharePoint'],
        patterns: ['(微軟|Microsoft)釋出.*安全性更新'],
      },
      { id: 'itops', label: 'IT 維運管理', terms: ['Nagios', 'SolarWinds', 'Serv-U', 'Endpoint Manager', 'EPM', 'OneView', 'Integrated Management Controller', 'IMC', 'Smart Software Manager', 'License On-Prem', 'Dell System Update', 'Ivanti Neurons', 'Catalyst Center', 'MXview', 'Zabbix', 'Grafana', 'PRTG'] },
      { id: 'mail', label: '郵件／通訊協作', terms: ['Zimbra', 'Exchange', 'Outlook', '郵件', 'NUMail', 'm@il', 'Webex', 'Unified Communications', '整合通訊', 'FreePBX', 'Meeting Management', 'SEG'] },
    ],
  },
  {
    id: 'network',
    label: '網路與資安',
    topics: [
      {
        id: 'firewall',
        label: '防火牆／VPN／資安閘道',
        terms: ['Fortinet', 'SonicWall', 'SonicOS', 'Palo Alto', 'PAN-OS', 'GlobalProtect', 'Check Point', 'Sophos', 'WatchGuard', '防火牆', 'Firewall', 'ASA', 'FTD', 'FMC', 'NetScaler', 'Citrix ADC', 'BIG-IP', 'F5', 'Pulse Secure', 'Connect Secure', 'Ivanti Sentry', 'EPMM', 'Endpoint Manager Mobile', 'VPN', 'Barracuda', 'ISE', 'Identity Services Engine', 'Secure Email Gateway', 'SEG', 'SEWM', 'SMA', 'AsyncOS'],
        patterns: ['(?<![A-Za-z0-9])Forti[A-Za-z]+'],
      },
      { id: 'secprod', label: '資安防護產品', terms: ['Splunk', 'Apex One', 'Apex Central', 'Trend Micro', '趨勢科技', 'ThreatSonar', 'BeyondTrust', 'Secure Workload', 'Defender', 'CrowdStrike', 'SentinelOne', 'Kaspersky', 'ESET', 'Symantec', 'McAfee', 'Trellix', 'FortiSIEM', 'FortiEDR', 'FortiSandbox'] },
      {
        id: 'router',
        label: '路由器／交換器／無線網路',
        terms: ['路由器', '交換器', '無線基地台', '無線網路控制器', 'RouterOS', 'MikroTik', 'DrayTek', 'DrayOS', 'IOS XE', 'IOS XR', 'Cisco IOS', 'Junos', 'Juniper', 'Aruba', 'ArubaOS', 'AOS-CX', 'AOS-10', 'AOS-8', 'SD-WAN', 'Instant On', 'Zyxel', 'D-Link', 'ASUS', 'TP-Link'],
        patterns: ['(?<![A-Za-z0-9])RV\\d{3}'],
      },
      { id: 'nas', label: 'NAS／網路儲存', terms: ['NAS', 'QNAP', 'Synology', 'DSM', 'Asustor', 'Western Digital'] },
      { id: 'iot', label: '物聯網／監視器／工控／印表機', terms: ['IP Camera', '攝影機', '監控', 'Dahua', 'GeoVision', 'Digiever', 'Hikvision', 'Moxa', '台達電', '研華', 'DIALink', 'WISE-DeviceOn', '印表機', '事務機', 'Justice AV'] },
    ],
  },
  {
    id: 'endpoint',
    label: '終端與桌面',
    topics: [
      { id: 'browser', label: '瀏覽器', terms: ['Chrome', 'Chromium', 'Edge', 'Firefox', 'Safari', 'Brave', 'Opera', 'Vivaldi', '瀏覽器'] },
      {
        id: 'office',
        label: 'Office／Microsoft 365',
        terms: ['Office', 'Excel', 'Outlook', 'Microsoft Word', 'PowerPoint', 'OneNote', 'Microsoft 365', 'Microsoft Teams'],
        patterns: ['(微軟|Microsoft)釋出.*安全性更新'],
      },
      { id: 'desktop', label: '桌面應用程式', terms: ['Acrobat', 'Adobe Reader', 'WinRAR', '7-Zip', 'Notepad++', 'Thunderbird', 'Zoom'] },
      { id: 'mobile', label: '行動裝置', terms: ['Android', 'iOS', 'iPadOS', '蘋果', 'iPhone'] },
    ],
  },
  {
    id: 'tw',
    label: '國內廠商系統',
    topics: [
      { id: 'twvendor', label: '國內廠商系統', terms: ['葳橋', '凱發', 'WebITR', '傑印', '全訊', '育碁', '網韻', '達煬', '哈瑪星', '杜浦', '桓基', '綠色運算', '利凌', '研華', '台達電'] },
    ],
  },
];

export const OTHER_LABEL = '其他／未分類';

/** 主題清單（依 GROUPS 順序，classify 依此序回傳）。 */
export const TOPIC_LIST = GROUPS.flatMap((g) =>
  g.topics.map((t) => ({ ...t, group: g.id }))
);

/** flat 主題表 id → {label, group}。 */
export const TOPICS = Object.fromEntries(TOPIC_LIST.map((t) => [t.id, { label: t.label, group: t.group }]));

export const PRESETS = [
  { id: 'all', label: '全部（資安窗口）', categories: null },
  { id: 'dev', label: '軟體工程師', categories: ['java', 'php', 'go', 'nodejs', 'python', 'dotnet', 'webmw', 'database', 'devtools', 'cms'] },
  { id: 'lang', label: '只看程式語言', categories: ['java', 'php', 'go', 'nodejs', 'python', 'dotnet'] },
  { id: 'platform', label: '平台工程師', categories: ['k8s', 'linux', 'devtools', 'virt', 'webmw', 'itops'] },
  { id: 'sysadmin', label: '系統管理員', categories: ['linux', 'windows', 'virt', 'backup', 'database', 'webmw', 'msserver', 'nas', 'itops'] },
  { id: 'network', label: '網路工程師', categories: ['firewall', 'router', 'nas', 'iot'] },
  { id: 'security', label: '資安設備管理者', categories: ['firewall', 'secprod', 'mail'] },
  { id: 'itsupport', label: '資訊室 IT 支援', categories: ['browser', 'desktop', 'mobile', 'windows', 'office'] },
  { id: 'bizsys', label: '業務系統管理者', categories: ['twvendor', 'cms', 'webmw', 'database'] },
];

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 編譯期產生每個主題的 matcher（字串 = 子字串比對；RegExp = 邊界或 pattern 比對）
const MATCHERS = TOPIC_LIST.map((t) => {
  const matchers = [];
  for (const term of t.terms ?? []) {
    if (/[A-Za-z0-9]/.test(term)) {
      const flags = term.length <= 4 ? '' : 'i';
      matchers.push(new RegExp(`(?<![A-Za-z0-9])${escapeRe(term)}(?![A-Za-z0-9])`, flags));
    } else {
      matchers.push(term);
    }
  }
  for (const p of t.patterns ?? []) {
    matchers.push(new RegExp(p, 'i'));
  }
  return matchers;
});

/**
 * 分類文字（標題 + 影響平台 或 CVE 受影響產品清單）。
 * 回傳主題 id 陣列（TOPIC_LIST 序、去重），無命中回傳 ['other']。
 * @param {string} text
 * @returns {string[]}
 */
export function classify(text) {
  const s = String(text ?? '');
  const hits = [];
  for (let i = 0; i < TOPIC_LIST.length; i++) {
    for (const m of MATCHERS[i]) {
      if (typeof m === 'string' ? s.includes(m) : m.test(s)) {
        hits.push(TOPIC_LIST[i].id);
        break;
      }
    }
  }
  return hits.length ? hits : [OTHER_ID];
}

/**
 * 關注範圍過濾：selected 為 null/undefined → 全部顯示；否則任一主題命中即顯示。
 * @param {string[]} itemCategories
 * @param {string[]|null} selected
 * @returns {boolean}
 */
export function matchesPrefs(itemCategories, selected) {
  if (selected === null || selected === undefined) return true;
  return (itemCategories ?? []).some((c) => selected.includes(c));
}

// 舊版分類 id → 拆分後的新 id
const PREFS_MIGRATION = {
  msapps: ['office', 'msserver'],
  itops: ['itops', 'secprod'],
};

/**
 * 遷移 localStorage 中的舊分類 id：msapps → office+msserver、itops → itops+secprod；
 * 未知 id 捨棄；去重保留順序。null 輸入原樣回傳。
 * @param {string[]|null|undefined} categories
 * @returns {string[]|null}
 */
export function migratePrefs(categories) {
  if (categories === null || categories === undefined) return null;
  const valid = new Set([...Object.keys(TOPICS), OTHER_ID]);
  const out = [];
  for (const c of categories) {
    const mapped = PREFS_MIGRATION[c] ?? [c];
    for (const id of mapped) {
      if (valid.has(id) && !out.includes(id)) out.push(id);
    }
  }
  return out;
}
