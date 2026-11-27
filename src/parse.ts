// NICS 漏洞警訊公告解析（純函式，可在 Node/vitest 與 Worker 內執行）
import {
  table1,
  parseDeadlineLabel,
  parsePublishUp,
  parseListDate,
} from '../public/rules.js';

export const NICS_ORIGIN = 'https://www.nics.nat.gov.tw';
export const LIST_PATH_PREFIX =
  '/core_business/information_security_information_sharing/Vulnerability_Alert_Announcements/';
export const LIST_TAG = '漏洞警訊公告';
export const MIN_LIST_DATE = '2026-11-06';

export interface ListedAnnouncement {
  alias: string;
  title: string;
  link: string;
  url: string;
  date: string; // YYYY-MM-DD
}

export interface ListResult {
  items: ListedAnnouncement[];
  totalWalked: number;
}

export interface ParsedIndicators {
  kev: string; // 是/否
  automatable: string; // 是/否
  impact: string; // 完全控制/部分控制
}

export interface DeadlineSide {
  days: number | null;
  label: string;
}

export interface ParsedCve {
  cve: string;
  specified: boolean;
  exposed: DeadlineSide | null;
  unexposed: DeadlineSide | null;
  indicators: ParsedIndicators | null;
  tableMismatch: boolean;
}

export interface ParsedDetail {
  alias: string;
  title: string;
  publishUp: string | null; // ISO instant
  status: 'ok' | 'no_deadline';
  platforms: string; // 「影響平台」區段文字；缺章節時為 ''
  cves: ParsedCve[];
}

/** 取出 <script id="__NEXT_DATA__"> 內的 JSON，失敗回傳 null。 */
export function extractNextData(html: string): unknown {
  const m = html.match(
    /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/
  );
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

interface RawListItem {
  label?: unknown;
  link?: unknown;
  date?: unknown;
  tag?: unknown;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** 遞迴走訪 __NEXT_DATA__，收集含 label/link/date 的物件。 */
function walkListItems(node: unknown, out: RawListItem[]): void {
  if (Array.isArray(node)) {
    for (const v of node) walkListItems(v, out);
    return;
  }
  if (isRecord(node)) {
    if ('label' in node && 'link' in node && 'date' in node) {
      out.push(node as RawListItem);
    }
    for (const v of Object.values(node)) walkListItems(v, out);
  }
}

export interface WalkedListItem {
  title: string;
  link: string;
  date: string;
}

/**
 * 走訪 __NEXT_DATA__ 中所有 tag=漏洞警訊公告、link 位於公告路徑下的項目。
 * 不做日期篩選（供涵蓋率統計等用途）；依 link 末段 alias 去重。
 */
export function walkAllListItems(nextData: unknown): { items: WalkedListItem[]; totalWalked: number } {
  const raw: RawListItem[] = [];
  walkListItems(nextData, raw);
  const items: WalkedListItem[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    if (r.tag !== LIST_TAG) continue;
    if (typeof r.link !== 'string' || !r.link.includes(LIST_PATH_PREFIX.replace(/\/$/, ''))) {
      continue;
    }
    const alias = r.link.split('/').filter(Boolean).pop() || '';
    if (!alias || seen.has(alias)) continue;
    seen.add(alias);
    items.push({
      title: typeof r.label === 'string' ? r.label : '',
      link: r.link,
      date: typeof r.date === 'string' ? r.date : '',
    });
  }
  return { items, totalWalked: raw.length };
}

/**
 * 由列表頁 __NEXT_DATA__ 取出符合條件的公告。
 * 過濾：tag=漏洞警訊公告、link 位於公告路徑下、日期 >= 2026/11/06。
 */
export function listAnnouncements(nextData: unknown): ListResult {
  const { items: walked, totalWalked } = walkAllListItems(nextData);
  const items: ListedAnnouncement[] = [];
  for (const r of walked) {
    const date = parseListDate(r.date);
    if (!date || date < MIN_LIST_DATE) continue;
    const alias = r.link.split('/').filter(Boolean).pop() || '';
    items.push({
      alias,
      title: r.title,
      link: r.link,
      url: NICS_ORIGIN + r.link,
      date,
    });
  }
  items.sort((a, b) => b.date.localeCompare(a.date));
  return { items, totalWalked };
}

export interface FirstSeenRow {
  cve: string;
  firstNicsDate: string;
  firstAlias: string;
  firstTitle: string;
  titleCount: number;
}

/**
 * 由全部清單項目建立每個 CVE 的「NICS 首次公告」紀錄。
 * first_nics_date = 出現該 CVE 的最小清單日期（同日取最先列出的 alias）；
 * title_count = 標題含該 CVE 的公告數。僅採標題 CVE，日期無法解析的項目略過。
 */
export function buildFirstSeen(items: WalkedListItem[]): FirstSeenRow[] {
  const byCve = new Map<string, FirstSeenRow & { order: number }>();
  items.forEach((it, order) => {
    const date = parseListDate(it.date);
    if (!date) return;
    const alias = it.link.split('/').filter(Boolean).pop() || '';
    for (const cve of titleCves(it.title)) {
      const cur = byCve.get(cve);
      if (!cur) {
        byCve.set(cve, {
          cve,
          firstNicsDate: date,
          firstAlias: alias,
          firstTitle: it.title,
          titleCount: 1,
          order,
        });
      } else {
        cur.titleCount += 1;
        if (date < cur.firstNicsDate) {
          cur.firstNicsDate = date;
          cur.firstAlias = alias;
          cur.firstTitle = it.title;
          cur.order = order;
        }
      }
    }
  });
  return [...byCve.values()].map(({ order: _order, ...row }) => row);
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** 解碼具名基本實體與數值實體。 */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, body: string) => {
    if (body[0] === '#') {
      const code =
        body[1] === 'x' || body[1] === 'X'
          ? parseInt(body.slice(2), 16)
          : parseInt(body.slice(1), 10);
      return Number.isNaN(code) ? whole : String.fromCodePoint(code);
    }
    return NAMED_ENTITIES[body] ?? whole;
  });
}

/** HTML → 純文字：<br>、</p> 換行，去除標籤，解碼實體。 */
export function htmlToText(html: string): string {
  let t = html.replace(/<br\s*\/?>/gi, '\n');
  t = t.replace(/<\/p\s*>/gi, '\n');
  t = t.replace(/<[^>]+>/g, '');
  return decodeEntities(t);
}

const CVE_BLOCK_RE = /【([^】]*)】/g;
const TITLE_CVE_RE = /CVE-\d{4}-\d{4,}/g;
const CVE_RANGE_RE = /CVE-(\d{4})-(\d{4,})\s*(?:至|~|－|—|-)\s*CVE-\1-(\d{4,})/g;
const CVE_RANGE_MAX = 200;
/** 「上述 N 項…漏洞」式標題：CVE 列於前文而非【】內。 */
const REFER_ABOVE_RE = /上述/;

function yn(value: string): 'Y' | 'N' | null {
  const t = value.trim();
  if (t === '是') return 'Y';
  if (t === '否') return 'N';
  return null;
}

function parseIndicators(block: string): ParsedIndicators | null {
  const kev = block.match(/已知被利用\[([^\]]+)\]/);
  const auto = block.match(/被自動化利用\[([^\]]+)\]/);
  const impact = block.match(/遭利用後之影響\[([^\]]+)\]/);
  if (!kev && !auto && !impact) return null;
  return {
    kev: kev ? kev[1].trim() : '',
    automatable: auto ? auto[1].trim() : '',
    impact: impact ? impact[1].trim() : '',
  };
}

function parseTwoTier(block: string): { exposed: DeadlineSide; unexposed: DeadlineSide } | null {
  const ex = block.match(/(?<!未)曝露於公眾網路\s*=>\s*([^|\n]+)/);
  const un = block.match(/未曝露於公眾網路\s*=>\s*([^|\n]+)/);
  if (!ex || !un) return null;
  const exposed = parseDeadlineLabel(ex[1]);
  const unexposed = parseDeadlineLabel(un[1]);
  if (!exposed || !unexposed) return null;
  return { exposed, unexposed };
}

function parseSpecified(block: string): DeadlineSide | null {
  const m = block.match(/弱點處置期限[:：]\s*([^\n|]+)/);
  if (!m) return null;
  // 兩層格式的殘缺行（含「曝露於公眾網路」）不視為指定期限
  if (/曝露於公眾網路/.test(m[1])) return null;
  return parseDeadlineLabel(m[1]);
}

/**
 * 解析公告內容文字為 CVE 期限清單。
 * 以【…】標題切塊（一個【】內可列多個 CVE，如「【CVE-A、CVE-B及CVE-C】」，共用同組期限）；
 * 標題為「【上述 N 項…漏洞】」時，CVE 取自該標題之前的內文（含「至」範圍寫法）；
 * 只計入含期限或指標行的區塊；同 CVE 去重。
 */
export function parseCveBlocks(text: string): ParsedCve[] {
  const matches = [...text.matchAll(CVE_BLOCK_RE)];
  const out: ParsedCve[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index! + matches[i][0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index! : text.length;
    const block = text.slice(start, end);
    const hasDeadline = /弱點處置期限/.test(block);
    const indicators = parseIndicators(block);
    if (!hasDeadline && !indicators) continue;
    let heading = matches[i][1];
    if (!TITLE_CVE_RE.test(heading) && REFER_ABOVE_RE.test(heading)) {
      heading = text.slice(0, matches[i].index!);
    }
    TITLE_CVE_RE.lastIndex = 0;
    const cves = titleCves(heading).filter((c) => !seen.has(c));
    if (cves.length === 0) continue;
    for (const c of cves) seen.add(c);

    let specified = false;
    let exposed: DeadlineSide | null = null;
    let unexposed: DeadlineSide | null = null;

    const twoTier = parseTwoTier(block);
    if (twoTier) {
      exposed = twoTier.exposed;
      unexposed = twoTier.unexposed;
    } else {
      const single = parseSpecified(block);
      if (single) {
        specified = true;
        exposed = single;
        unexposed = single;
      }
    }

    let tableMismatch = false;
    if (!specified && twoTier && indicators) {
      const kev = yn(indicators.kev);
      const auto = yn(indicators.automatable);
      if (kev && auto && indicators.impact) {
        const tY = table1({ exposed: 'Y', kev, automatable: auto, impact: indicators.impact });
        const tN = table1({ exposed: 'N', kev, automatable: auto, impact: indicators.impact });
        if (
          (tY && tY.days !== exposed!.days) ||
          (tN && tN.days !== unexposed!.days)
        ) {
          tableMismatch = true;
        }
      }
    }

    for (const cve of cves) {
      out.push({ cve, specified, exposed, unexposed, indicators, tableMismatch });
    }
  }
  return out;
}

/**
 * 從文字擷取 CVE 編號（去重、保留出現順序）。
 * 支援「CVE-2026-116314至CVE-2026-116320」範圍寫法（同年份、遞增、上限 200 個）。
 */
export function titleCves(title: string): string[] {
  const out = new Set<string>();
  const expanded = title.replace(CVE_RANGE_RE, (whole, year: string, a: string, b: string) => {
    const from = Number(a);
    const to = Number(b);
    if (!(to > from) || to - from >= CVE_RANGE_MAX || a.length !== b.length) return whole;
    const list: string[] = [];
    for (let n = from; n <= to; n++) list.push(`CVE-${year}-${String(n).padStart(a.length, '0')}`);
    return list.join('、');
  });
  for (const c of expanded.match(TITLE_CVE_RE) ?? []) out.add(c);
  return [...out];
}

const PLATFORM_SECTION_HEADINGS = new Set(['處置建議', '參考資料']);
const PLATFORMS_MAX = 4000;

/** 擷取「影響平台」區段：標題列到下一節標題（處置建議／參考資料）之間，逐行收合空白。 */
export function extractPlatforms(text: string): string {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.trim() === '影響平台');
  if (start === -1) return '';
  const collected: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const t = lines[i].trim();
    if (PLATFORM_SECTION_HEADINGS.has(t)) break;
    const collapsed = t.replace(/\s+/g, ' ');
    if (collapsed) collected.push(collapsed);
  }
  return collected.join('\n').slice(0, PLATFORMS_MAX);
}

/** 解析公告詳情頁 HTML。失敗（非預期結構）會拋出例外，由呼叫端記錄。 */
export function parseDetail(html: string): ParsedDetail {
  const nextData = extractNextData(html);
  if (!isRecord(nextData)) throw new Error('缺少 __NEXT_DATA__');
  const props = nextData['props'];
  if (!isRecord(props) || !isRecord(props['pageProps']) || !isRecord(props['pageProps']['data'])) {
    throw new Error('__NEXT_DATA__ 結構不符預期');
  }
  const data = props['pageProps']['data'] as Record<string, unknown>;
  const head = isRecord(data['head']) ? (data['head'] as Record<string, unknown>) : {};
  const alias = String(data['alias'] ?? '');
  const title = String(head['title'] ?? '');
  const publishUp = parsePublishUp(String(data['publishUp'] ?? ''));

  const parts: string[] = [];
  if (Array.isArray(data['content'])) {
    for (const c of data['content']) {
      if (isRecord(c) && isRecord(c['data'])) {
        const code = (c['data'] as Record<string, unknown>)['code'];
        if (typeof code === 'string' && code) parts.push(code);
      }
    }
  }
  const text = htmlToText(parts.join('\n'));
  const platforms = extractPlatforms(text);

  const cves = parseCveBlocks(text);
  if (cves.length === 0) {
    return {
      alias,
      title,
      publishUp,
      status: 'no_deadline',
      platforms,
      cves: titleCves(title).map((cve) => ({
        cve,
        specified: false,
        exposed: null,
        unexposed: null,
        indicators: null,
        tableMismatch: false,
      })),
    };
  }
  return { alias, title, publishUp, status: 'ok', platforms, cves };
}
