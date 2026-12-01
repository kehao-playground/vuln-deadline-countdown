import { GUIDELINE_URL, NICS_LIST_URL, taipeiDateOf, gapDays, earliestYMD } from '../public/rules.js';
import { classify } from '../public/categories.js';
import { gapStats } from '../public/stats.js';

export const SNAPSHOT_VERSION = 2;

interface Announcement {
  alias: string;
  title: string;
  url: string;
  published_at: string;
  parse_status: string;
  platforms: string | null;
}
interface Deadline {
  alias: string;
  cve: string;
  exposed_days: number | null;
  exposed_label: string | null;
  unexposed_days: number | null;
  unexposed_label: string | null;
  specified: number;
  kev: string | null;
  automatable: string | null;
  impact: string | null;
  table_mismatch: number;
}
interface RecordRow {
  cve: string;
  status: string;
  date_published: string | null;
  assigner: string | null;
  affected: string | null;
}
interface FirstSeen { cve: string; first_nics_date: string }
interface SnapshotRows {
  meta: { key: string; value: string | null }[];
  announcements: Announcement[];
  deadlines: Deadline[];
  records: RecordRow[];
  firstSeen: FirstSeen[];
}
export interface SnapshotItem {
  alias: string;
  title: string;
  url: string;
  publishedAt: string;
  parseStatus: string;
  firstNicsDate: string | null;
  cveRecord: { status: string; datePublished: string | null; assigner: string | null } | null;
  gapDays: number | null;
  categories: string[];
  categorySource: string;
  cve: string | null;
  exposed: { days: number | null; label: string } | null;
  unexposed: { days: number | null; label: string } | null;
  specified: boolean;
  indicators: { kev: string | null; automatable: string | null; impact: string | null } | null;
  tableMismatch: boolean;
}

function cveCategories(record: RecordRow | undefined): string[] | null {
  if (record?.status !== 'ok' || !record.affected) return null;
  try {
    const affected: unknown = JSON.parse(record.affected);
    if (!Array.isArray(affected) || affected.length === 0) return null;
    const text = affected.map((a) => `${a?.vendor ?? ''} ${a?.product ?? ''}`).join('\n');
    const categories = classify(text);
    return categories.length === 1 && categories[0] === 'other' ? null : categories;
  } catch {
    return null;
  }
}

export function assembleSnapshot(rows: SnapshotRows, generatedAt = new Date().toISOString()) {
  const meta = new Map(rows.meta.map((r) => [r.key, r.value]));
  const records = new Map(rows.records.map((r) => [r.cve, r]));
  const firstSeen = new Map(rows.firstSeen.map((r) => [r.cve, r.first_nics_date]));
  const deadlines = new Map<string, Deadline[]>();
  const minPublished = new Map<string, string>();
  const announcements = new Map(rows.announcements.map((a) => [a.alias, a]));
  for (const row of rows.deadlines) {
    const group = deadlines.get(row.alias) ?? [];
    group.push(row);
    deadlines.set(row.alias, group);
    const published = announcements.get(row.alias)?.published_at;
    if (published && (!minPublished.has(row.cve) || published < minPublished.get(row.cve)!)) {
      minPublished.set(row.cve, published);
    }
  }
  const items = rows.announcements.flatMap<SnapshotItem>((a) => {
    const announcementCategories = classify(`${a.title}\n${a.platforms ?? ''}`);
    const publishedDate = a.published_at ? taipeiDateOf(a.published_at) : null;
    const base = { alias: a.alias, title: a.title, url: a.url, publishedAt: a.published_at, parseStatus: a.parse_status };
    const fields = (cve: string | null) => {
      const record = cve ? records.get(cve) : undefined;
      const firstNicsDate = earliestYMD(cve ? firstSeen.get(cve) : null, publishedDate);
      const categories = cveCategories(record);
      return {
        firstNicsDate,
        cveRecord: record ? { status: record.status, datePublished: record.date_published, assigner: record.assigner } : null,
        gapDays: gapDays(firstNicsDate, record?.date_published ?? null),
        categories: categories ?? announcementCategories,
        categorySource: categories ? 'cve' : 'announcement',
      };
    };
    const group = deadlines.get(a.alias) ?? [];
    if (!group.length) return [{
      ...base, ...fields(null), cve: null, exposed: null, unexposed: null,
      specified: false, indicators: null, tableMismatch: false,
    }];
    return group.map((c) => ({
      ...base, ...fields(c.cve), cve: c.cve,
      exposed: c.exposed_label !== null ? { days: c.exposed_days, label: c.exposed_label } : null,
      unexposed: c.unexposed_label !== null ? { days: c.unexposed_days, label: c.unexposed_label } : null,
      specified: c.specified === 1,
      indicators: c.kev || c.automatable || c.impact ? { kev: c.kev, automatable: c.automatable, impact: c.impact } : null,
      tableMismatch: c.table_mismatch === 1,
    }));
  });
  const universe = new Set([...firstSeen.keys(), ...rows.deadlines.map((d) => d.cve)]);
  const coverage = { total: universe.size, withRecord: 0, pending: 0, notFound: 0 };
  const gaps: { gap: number; year: string }[] = [];
  for (const cve of universe) {
    const record = records.get(cve);
    if (record?.status === 'ok') coverage.withRecord++;
    else if (record?.status === 'not_found') coverage.notFound++;
    else coverage.pending++;
    if (record?.status !== 'ok' || !record.date_published) continue;
    const pub = minPublished.get(cve);
    const date = earliestYMD(firstSeen.get(cve), pub ? taipeiDateOf(pub) : null);
    const gap = gapDays(date, record.date_published);
    if (gap !== null && date) gaps.push({ gap, year: date.slice(0, 4) });
  }
  return {
    vulns: {
      lastSyncAt: meta.get('last_sync_at') ?? null,
      lastSyncError: meta.get('last_sync_error') ?? null,
      guidelineUrl: GUIDELINE_URL,
      nicsListUrl: NICS_LIST_URL,
      items,
    },
    stats: { generatedAt, coverage, stats: gapStats(gaps) },
  };
}

export async function buildSnapshot(db: D1Database) {
  const [meta, announcements, deadlines, records, firstSeen] = await db.batch([
    db.prepare("SELECT key, value FROM meta WHERE key IN ('last_sync_at','last_sync_error')"),
    db.prepare('SELECT alias, title, url, published_at, parse_status, platforms FROM announcements ORDER BY published_at DESC'),
    db.prepare('SELECT * FROM cve_deadlines ORDER BY rowid'),
    db.prepare('SELECT cve, status, date_published, assigner, affected FROM cve_records'),
    db.prepare('SELECT cve, first_nics_date FROM cve_first_seen'),
  ]);
  return assembleSnapshot({
    meta: meta.results as SnapshotRows['meta'],
    announcements: announcements.results as unknown as Announcement[],
    deadlines: deadlines.results as unknown as Deadline[],
    records: records.results as unknown as RecordRow[],
    firstSeen: firstSeen.results as unknown as FirstSeen[],
  });
}

export type Snapshot = Awaited<ReturnType<typeof writeSnapshot>>;

export async function writeSnapshot(env: Env) {
  const snapshot = { version: SNAPSHOT_VERSION, builtAt: new Date().toISOString(), ...await buildSnapshot(env.DB) };
  await env.DB.prepare("INSERT INTO meta (key,value) VALUES ('snapshot',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
    .bind(JSON.stringify(snapshot)).run();
  return snapshot;
}

export function isCurrentSnapshot(value: unknown): value is Snapshot {
  if (!value || typeof value !== 'object') return false;
  const snapshot = value as Partial<Snapshot>;
  return snapshot.version === SNAPSHOT_VERSION && typeof snapshot.builtAt === 'string' &&
    Boolean(snapshot.vulns && snapshot.stats);
}

export async function readSnapshot(env: Env) {
  const row = await env.DB.prepare("SELECT value FROM meta WHERE key='snapshot'").first<{ value: string | null }>();
  if (row?.value) {
    try {
      const snapshot = JSON.parse(row.value);
      if (isCurrentSnapshot(snapshot)) return snapshot;
    } catch {
      // 無效快照重新建立
    }
  }
  return writeSnapshot(env);
}
