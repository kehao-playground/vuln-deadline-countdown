// 定時同步：抓取 NICS 公告列表與詳情，寫入 D1。
import {
  extractNextData,
  listAnnouncements,
  parseDetail,
  NICS_ORIGIN,
  LIST_PATH_PREFIX,
  type ListedAnnouncement,
  type ParsedDetail,
} from './parse';
import { taipeiDateOf, addDaysYMD, toTaipeiIso } from '../public/rules.js';

const LIST_URL = NICS_ORIGIN + LIST_PATH_PREFIX;
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MAX_DETAIL_FETCHES = 40;
const REFETCH_WINDOW_DAYS = 10;

function log(event: string, fields: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ event, ts: new Date().toISOString(), ...fields }));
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
  } catch (err) {
    syncError = err instanceof Error ? err.message : String(err);
    log('sync.error', { error: syncError });
  }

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
  log('sync.done', { ...summary, error: syncError });
  return summary;
}
