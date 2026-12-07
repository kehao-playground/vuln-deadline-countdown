// 定時同步：抓取 NICS 公告列表與詳情，寫入 D1。
import {
  extractNextData,
  listAnnouncements,
  walkAllListItems,
  buildFirstSeen,
  parseDetail,
  NICS_ORIGIN,
  LIST_PATH_PREFIX,
  type ListedAnnouncement,
  type ParsedDetail,
  type FirstSeenRow,
} from './parse';
import { parseCveRecord, type ParsedCveRecord } from './cve';
import { writeSnapshot } from './snapshot';
import { notifyPending } from './notify';
import { submitPendingIndexNow } from './indexnow';
import { taipeiDateOf, addDaysYMD, toTaipeiIso } from '../public/rules.js';

const LIST_URL = NICS_ORIGIN + LIST_PATH_PREFIX;
const SITE_ORIGIN = 'https://vuln-deadline.happyhacking.ninja';
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MAX_DETAIL_FETCHES = 20;
const REFETCH_WINDOW_DAYS = 10;
const CVE_API_BASE = 'https://cveawg.mitre.org/api/cve/';
const CVE_FETCH_BUDGET = 45; // Workers Free 單次 invoked subrequest 上限 50
const NOT_FOUND_RETRY_MS = 24 * 3600 * 1000;
const NOT_FOUND_MAX_AGE_DAYS = 60;
const FIRST_SEEN_BATCH = 50;

interface StoredFirstSeen {
  cve: string;
  first_nics_date: string;
  first_alias: string | null;
  first_title: string | null;
  title_count: number;
}

export function selectChangedFirstSeen(rows: FirstSeenRow[], stored: StoredFirstSeen[]): FirstSeenRow[] {
  const previous = new Map(stored.map((row) => [row.cve, row]));
  return rows.filter((row) => {
    const old = previous.get(row.cve);
    return !old || old.first_nics_date !== row.firstNicsDate || old.first_alias !== row.firstAlias ||
      old.first_title !== row.firstTitle || old.title_count !== row.titleCount;
  });
}

function log(event: string, fields: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ event, ts: new Date().toISOString(), ...fields }));
}

async function refreshSnapshot(env: Env): Promise<void> {
  try {
    await writeSnapshot(env);
  } catch (err) {
    log('snapshot.error', { error: err instanceof Error ? err.message : String(err) });
  }
}

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.text();
}

async function upsertParsed(db: D1Database, detail: ParsedDetail, item: ListedAnnouncement, fetchedAt: string): Promise<void> {
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO announcements (alias, title, url, published_at, fetched_at, parse_status, platforms, error)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, NULL)
         ON CONFLICT(alias) DO UPDATE SET
           title=excluded.title, url=excluded.url, published_at=excluded.published_at,
           fetched_at=excluded.fetched_at, parse_status=excluded.parse_status,
           platforms=excluded.platforms, error=NULL`
      )
      .bind(
        detail.alias,
        detail.title,
        item.url,
        detail.publishUp ? toTaipeiIso(detail.publishUp) : `${item.date}T00:00:00+08:00`,
        fetchedAt,
        detail.status,
        detail.platforms
      ),
    db.prepare(`DELETE FROM cve_deadlines WHERE alias = ?1`).bind(detail.alias),
  ];
  for (const c of detail.cves) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO cve_deadlines
             (alias, cve, exposed_days, exposed_label, unexposed_days, unexposed_label,
              specified, kev, automatable, impact, table_mismatch)
           VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)`
        )
        .bind(
          detail.alias,
          c.cve,
          c.exposed?.days ?? null,
          c.exposed?.label ?? null,
          c.unexposed?.days ?? null,
          c.unexposed?.label ?? null,
          c.specified ? 1 : 0,
          c.indicators?.kev ?? null,
          c.indicators?.automatable ?? null,
          c.indicators?.impact ?? null,
          c.tableMismatch ? 1 : 0
        )
    );
  }
  await db.batch(stmts);
}

async function recordError(db: D1Database, alias: string, title: string, url: string, dateIso: string, fetchedAt: string, err: unknown): Promise<void> {
  const message = err instanceof Error ? err.message : String(err);
  await db
    .prepare(
      `INSERT INTO announcements (alias, title, url, published_at, fetched_at, parse_status, error)
       VALUES (?1, ?2, ?3, ?4, ?5, 'error', ?6)
       ON CONFLICT(alias) DO UPDATE SET
         title=excluded.title, url=excluded.url,
         fetched_at=excluded.fetched_at, parse_status='error', error=excluded.error`
    )
    .bind(alias, title, url, dateIso, fetchedAt, message)
    .run();
}

export interface SyncSummary {
  listed: number;
  candidates: number;
  fetched: number;
  ok: number;
  noDeadline: number;
  errors: number;
}

export async function runSync(env: Env): Promise<SyncSummary> {
  const db = env.DB;
  const fetchedAt = new Date().toISOString();
  const summary: SyncSummary = {
    listed: 0,
    candidates: 0,
    fetched: 0,
    ok: 0,
    noDeadline: 0,
    errors: 0,
  };

  let syncError: string | null = null;
  try {
    const listHtml = await fetchHtml(LIST_URL);
    const nextData = extractNextData(listHtml);
    const { items, totalWalked } = listAnnouncements(nextData);
    summary.listed = items.length;
    log('sync.list', { listed: items.length, totalWalked });

    const existing = await db
      .prepare(`SELECT alias, parse_status, platforms FROM announcements`)
      .all<{ alias: string; parse_status: string; platforms: string | null }>();
    const statusByAlias = new Map(
      (existing.results ?? []).map((r) => [r.alias, r.parse_status])
    );
    // platforms IS NULL 代表尚未回填（舊資料），一併重抓
    const platformsMissing = new Set(
      (existing.results ?? []).filter((r) => r.platforms === null).map((r) => r.alias)
    );

    const cutoff = addDaysYMD(taipeiDateOf(fetchedAt), -REFETCH_WINDOW_DAYS);
    const candidates = items.filter(
      (it) =>
        !statusByAlias.has(it.alias) ||
        it.date >= cutoff ||
        statusByAlias.get(it.alias) === 'error' ||
        platformsMissing.has(it.alias)
    );
    const targets = candidates.slice(0, MAX_DETAIL_FETCHES);
    summary.candidates = candidates.length;
    log('sync.plan', {
      candidates: candidates.length,
      fetching: targets.length,
      cap: MAX_DETAIL_FETCHES,
    });

    for (const item of targets) {
      summary.fetched++;
      try {
        const html = await fetchHtml(item.url);
        const detail = parseDetail(html);
        if (!detail.alias) detail.alias = item.alias;
        await upsertParsed(db, detail, item, fetchedAt);
        if (detail.status === 'ok') summary.ok++;
        else summary.noDeadline++;
        log('sync.announcement', {
          alias: detail.alias,
          status: detail.status,
          cves: detail.cves.length,
          mismatch: detail.cves.filter((c) => c.tableMismatch).map((c) => c.cve),
        });
      } catch (err) {
        summary.errors++;
        const dateIso = `${item.date}T00:00:00+08:00`;
        await recordError(db, item.alias, item.title, item.url, dateIso, fetchedAt, err);
        log('sync.announcement_error', {
          alias: item.alias,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    // 重建 cve_first_seen：全部清單項目標題中的 CVE → 最早公告日
    const firstSeen = buildFirstSeen(walkAllListItems(nextData).items);
    const storedFirstSeen = await db.prepare(
      `SELECT cve, first_nics_date, first_alias, first_title, title_count FROM cve_first_seen`
    ).all<StoredFirstSeen>();
    const changed = selectChangedFirstSeen(firstSeen, storedFirstSeen.results);
    for (let i = 0; i < changed.length; i += FIRST_SEEN_BATCH) {
      await db.batch(
        changed.slice(i, i + FIRST_SEEN_BATCH).map((r) =>
          db
            .prepare(
              `INSERT INTO cve_first_seen (cve, first_nics_date, first_alias, first_title, title_count)
               VALUES (?1, ?2, ?3, ?4, ?5)
               ON CONFLICT(cve) DO UPDATE SET
                 first_nics_date=excluded.first_nics_date,
                 first_alias=excluded.first_alias,
                 first_title=excluded.first_title,
                 title_count=excluded.title_count`
            )
            .bind(r.cve, r.firstNicsDate, r.firstAlias, r.firstTitle, r.titleCount)
        )
      );
    }
    log('sync.first_seen', { rows: firstSeen.length, changed: changed.length });
  } catch (err) {
    syncError = err instanceof Error ? err.message : String(err);
    log('sync.error', { error: syncError });
  }

  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO meta (key, value) VALUES ('last_sync_at', ?1)
           ON CONFLICT(key) DO UPDATE SET value=excluded.value`
        )
        .bind(fetchedAt),
      db
        .prepare(
          `INSERT INTO meta (key, value) VALUES ('last_sync_error', ?1)
           ON CONFLICT(key) DO UPDATE SET value=excluded.value`
        )
        .bind(syncError),
    ]);
  } finally {
    await refreshSnapshot(env);
  }
  try {
    await notifyPending(env, SITE_ORIGIN);
  } catch (err) {
    log('notify.error', { error: err instanceof Error ? err.message : String(err) });
  }
  try {
    await submitPendingIndexNow(env, SITE_ORIGIN);
  } catch (err) {
    log('indexnow.error', { error: err instanceof Error ? err.message : String(err) });
  }
  log('sync.done', { ...summary, error: syncError });
  return summary;
}

// ── CVE 紀錄抓取（*/10 cron）───────────────────────────────────────────

export interface CveFetchSummary {
  fetched: number;
  ok: number;
  notFound: number;
  errors: number;
  pendingLeft: number;
}

interface DeadlineRow { cve: string; min_pub: string | null }
interface FirstSeenDateRow { cve: string; first_nics_date: string }
interface CveRecordStatusRow { cve: string; status: string; fetched_at: string | null }
interface PendingRow {
  cve: string;
  status: string | null;
  rec_fetched_at: string | null;
  first_nics_date: string | null;
  min_pub: string | null;
  in_deadlines: number;
}

export function selectPendingCves(
  deadlineRows: DeadlineRow[],
  firstSeenRows: FirstSeenDateRow[],
  recordRows: CveRecordStatusRow[],
  nowMs: number
): PendingRow[] {
  const deadlines = new Map(deadlineRows.map((row) => [row.cve, row.min_pub]));
  const firstSeen = new Map(firstSeenRows.map((row) => [row.cve, row.first_nics_date]));
  const records = new Map(recordRows.map((row) => [row.cve, row]));
  const recentCutoff = addDaysYMD(taipeiDateOf(nowMs), -NOT_FOUND_MAX_AGE_DAYS);
  const staleCutoffIso = new Date(nowMs - NOT_FOUND_RETRY_MS).toISOString();
  const universe = new Set([...deadlines.keys(), ...firstSeen.keys()]);
  const pending: PendingRow[] = [];
  for (const cve of universe) {
    const record = records.get(cve);
    const firstDate = firstSeen.get(cve) ?? null;
    const minPub = deadlines.get(cve) ?? null;
    const dateForRetry = firstDate ?? (minPub ? taipeiDateOf(minPub) : null);
    if (record && record.status !== 'error' &&
      !(record.status === 'not_found' && record.fetched_at !== null &&
        record.fetched_at < staleCutoffIso && dateForRetry !== null && dateForRetry >= recentCutoff)) continue;
    pending.push({
      cve, status: record?.status ?? null, rec_fetched_at: record?.fetched_at ?? null,
      first_nics_date: firstDate, min_pub: minPub, in_deadlines: deadlines.has(cve) ? 1 : 0,
    });
  }
  return pending.sort((a, b) =>
    b.in_deadlines - a.in_deadlines ||
    (b.first_nics_date ?? '').localeCompare(a.first_nics_date ?? '') ||
    a.cve.localeCompare(b.cve)
  );
}

/**
 * 每 10 分鐘抓 CVE 紀錄，單次最多 45 筆外部請求。
 * 優先序：(1) cve_deadlines 中無 ok 紀錄者；(2) cve_first_seen 中無紀錄者（新→舊）。
 * 重試：error 每輪重試；not_found 需 fetched_at 超過 24h 且首次公告於 60 天內；ok 不重抓。
 */
export async function runCveFetch(env: Env): Promise<CveFetchSummary> {
  const db = env.DB;
  const fetchedAt = new Date().toISOString();
  const nowMs = Date.now();
  const [deadlines, firstSeen, records] = await db.batch<DeadlineRow | FirstSeenDateRow | CveRecordStatusRow>([
    db.prepare(`SELECT cd.cve, MIN(a.published_at) AS min_pub
      FROM cve_deadlines cd JOIN announcements a ON a.alias = cd.alias GROUP BY cd.cve`),
    db.prepare(`SELECT cve, first_nics_date FROM cve_first_seen`),
    db.prepare(`SELECT cve, status, fetched_at FROM cve_records`),
  ]);
  const pending = selectPendingCves(
    deadlines.results as DeadlineRow[],
    firstSeen.results as FirstSeenDateRow[],
    records.results as CveRecordStatusRow[],
    nowMs
  );

  const targets = pending.slice(0, CVE_FETCH_BUDGET);
  const summary: CveFetchSummary = { fetched: 0, ok: 0, notFound: 0, errors: 0, pendingLeft: 0 };
  if (targets.length === 0) {
    log('cve.fetch.done', { ...summary });
    return summary;
  }

  let wroteRecords = false;
  try {
    for (const t of targets) {
      summary.fetched++;
      let status: 'ok' | 'not_found' | 'error' = 'error';
      let rec: ParsedCveRecord | null = null;
      let errMsg: string | null = null;
      try {
        const resp = await fetch(CVE_API_BASE + t.cve, {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        });
        if (resp.status === 404) {
          status = 'not_found';
        } else if (!resp.ok) {
          errMsg = `HTTP ${resp.status}`;
        } else {
          rec = parseCveRecord(await resp.json());
          status = 'ok';
        }
      } catch (err) {
        errMsg = err instanceof Error ? err.message : String(err);
      }
      if (status === 'ok') summary.ok++;
      else if (status === 'not_found') summary.notFound++;
      else summary.errors++;

      await db
        .prepare(
          `INSERT INTO cve_records
             (cve, status, date_published, date_reserved, assigner, state, affected, error, fetched_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
           ON CONFLICT(cve) DO UPDATE SET
             status=excluded.status, date_published=excluded.date_published,
             date_reserved=excluded.date_reserved, assigner=excluded.assigner,
             state=excluded.state, affected=excluded.affected,
             error=excluded.error, fetched_at=excluded.fetched_at`
        )
        .bind(
          t.cve,
          status,
          rec?.datePublished ?? null,
          rec?.dateReserved ?? null,
          rec?.assigner ?? null,
          rec?.state ?? null,
          rec ? JSON.stringify(rec.affected) : null,
          errMsg,
          fetchedAt
        )
        .run();
      wroteRecords = true;
    }
  } finally {
    if (wroteRecords) await refreshSnapshot(env);
  }

  summary.pendingLeft = pending.length - targets.length;
  log('cve.fetch.done', { ...summary });
  return summary;
}
