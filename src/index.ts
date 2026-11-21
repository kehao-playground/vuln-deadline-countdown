// Worker 進入點：/api/* 由 Worker 處理，其餘交由靜態資產。
import { runSync, runCveFetch } from './sync';
import { GUIDELINE_URL, NICS_LIST_URL, taipeiDateOf, gapDays, earliestYMD } from '../public/rules.js';
import { classify } from '../public/categories.js';
import { gapStats } from '../public/stats.js';

interface AnnouncementRow {
  alias: string;
  title: string;
  url: string;
  published_at: string;
  parse_status: string;
  platforms: string | null;
}

interface CveRow {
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

interface CveRecordRow {
  cve: string;
  status: string;
  date_published: string | null;
  assigner: string | null;
  affected: string | null;
}

interface FirstSeenDbRow {
  cve: string;
  first_nics_date: string;
}

function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(data), { ...init, headers });
}

/** CVE 紀錄（ok）→ 依 affected vendor/product 分類；['other'] 視為無法分類。 */
function cveCategories(rec: CveRecordRow | undefined): string[] | null {
  if (!rec || rec.status !== 'ok' || !rec.affected) return null;
  let affected: { vendor?: string; product?: string }[] = [];
  try {
    affected = JSON.parse(rec.affected);
  } catch {
    return null;
  }
  if (!Array.isArray(affected) || affected.length === 0) return null;
  const text = affected.map((a) => `${a.vendor ?? ''} ${a.product ?? ''}`).join('\n');
  const cats = classify(text);
  return cats.length === 1 && cats[0] === 'other' ? null : cats;
}

async function handleVulns(env: Env): Promise<Response> {
  const db = env.DB;
  const [meta, announcements, cves, records, firstSeen] = await db.batch([
    db.prepare(`SELECT key, value FROM meta WHERE key IN ('last_sync_at','last_sync_error')`),
    db.prepare(
      `SELECT alias, title, url, published_at, parse_status, platforms FROM announcements ORDER BY published_at DESC`
    ),
    db.prepare(`SELECT * FROM cve_deadlines ORDER BY rowid`),
    db.prepare(`SELECT cve, status, date_published, assigner, affected FROM cve_records`),
    db.prepare(`SELECT cve, first_nics_date FROM cve_first_seen`),
  ]);

  const metaMap = new Map<string, string | null>();
  for (const r of (meta.results ?? []) as { key: string; value: string | null }[]) {
    metaMap.set(r.key, r.value);
  }

  const cvesByAlias = new Map<string, CveRow[]>();
  for (const c of (cves.results ?? []) as unknown as CveRow[]) {
    const list = cvesByAlias.get(c.alias) ?? [];
    list.push(c);
    cvesByAlias.set(c.alias, list);
  }

  const recordByCve = new Map<string, CveRecordRow>();
  for (const r of (records.results ?? []) as unknown as CveRecordRow[]) {
    recordByCve.set(r.cve, r);
  }
  const firstSeenByCve = new Map<string, string>();
  for (const r of (firstSeen.results ?? []) as unknown as FirstSeenDbRow[]) {
    firstSeenByCve.set(r.cve, r.first_nics_date);
  }

  const items = [];
  for (const a of (announcements.results ?? []) as unknown as AnnouncementRow[]) {
    const annCategories = classify(`${a.title}\n${a.platforms ?? ''}`);
    const annPubYmd = a.published_at ? taipeiDateOf(a.published_at) : null;
    const rows = cvesByAlias.get(a.alias) ?? [];

    const base = {
      alias: a.alias,
      title: a.title,
      url: a.url,
      publishedAt: a.published_at,
      parseStatus: a.parse_status,
    };

    const cveFields = (cve: string | null) => {
      const rec = cve ? recordByCve.get(cve) : undefined;
      const firstNicsDate = earliestYMD(
        cve ? firstSeenByCve.get(cve) : null,
        annPubYmd
      );
      const cveCats = cve ? cveCategories(rec) : null;
      return {
        firstNicsDate,
        cveRecord: rec
          ? { status: rec.status, datePublished: rec.date_published, assigner: rec.assigner }
          : null,
        gapDays: gapDays(firstNicsDate, rec?.date_published ?? null),
        categories: cveCats ?? annCategories,
        categorySource: cveCats ? 'cve' : 'announcement',
      };
    };

    if (rows.length === 0) {
      items.push({
        ...base,
        ...cveFields(null),
        cve: null,
        exposed: null,
        unexposed: null,
        specified: false,
        indicators: null,
        tableMismatch: false,
      });
      continue;
    }
    for (const c of rows) {
      items.push({
        ...base,
        ...cveFields(c.cve),
        cve: c.cve,
        exposed:
          c.exposed_label !== null
            ? { days: c.exposed_days, label: c.exposed_label }
            : null,
        unexposed:
          c.unexposed_label !== null
            ? { days: c.unexposed_days, label: c.unexposed_label }
            : null,
        specified: c.specified === 1,
        indicators:
          c.kev || c.automatable || c.impact
            ? { kev: c.kev, automatable: c.automatable, impact: c.impact }
            : null,
        tableMismatch: c.table_mismatch === 1,
      });
    }
  }

  return json(
    {
      lastSyncAt: metaMap.get('last_sync_at') ?? null,
      lastSyncError: metaMap.get('last_sync_error') ?? null,
      guidelineUrl: GUIDELINE_URL,
      nicsListUrl: NICS_LIST_URL,
      items,
    },
    { headers: { 'cache-control': 'public, max-age=300' } }
  );
}

async function handleStats(env: Env): Promise<Response> {
  const db = env.DB;
  const [records, firstSeen, pubMin] = await db.batch([
    db.prepare(`SELECT cve, status, date_published FROM cve_records`),
    db.prepare(`SELECT cve, first_nics_date FROM cve_first_seen`),
    db.prepare(
      `SELECT cd.cve, MIN(a.published_at) AS min_pub
       FROM cve_deadlines cd JOIN announcements a ON a.alias = cd.alias
       GROUP BY cd.cve`
    ),
  ]);

  const recordByCve = new Map<string, { status: string; date_published: string | null }>();
  for (const r of (records.results ?? []) as unknown as {
    cve: string;
    status: string;
    date_published: string | null;
  }[]) {
    recordByCve.set(r.cve, r);
  }
  const firstSeenByCve = new Map<string, string>();
  for (const r of (firstSeen.results ?? []) as unknown as FirstSeenDbRow[]) {
    firstSeenByCve.set(r.cve, r.first_nics_date);
  }
  const minPubByCve = new Map<string, string>();
  for (const r of (pubMin.results ?? []) as unknown as { cve: string; min_pub: string | null }[]) {
    if (r.min_pub) minPubByCve.set(r.cve, r.min_pub);
  }

  const universe = new Set<string>([...firstSeenByCve.keys(), ...minPubByCve.keys()]);

  const coverage = { total: universe.size, withRecord: 0, pending: 0, notFound: 0 };
  const gaps: { gap: number; year: string }[] = [];
  for (const cve of universe) {
    const rec = recordByCve.get(cve);
    if (rec?.status === 'ok') coverage.withRecord++;
    else if (rec?.status === 'not_found') coverage.notFound++;
    else coverage.pending++;

    if (rec?.status !== 'ok' || !rec.date_published) continue;
    const firstNicsDate = earliestYMD(
      firstSeenByCve.get(cve) ?? null,
      minPubByCve.has(cve) ? taipeiDateOf(minPubByCve.get(cve)!) : null
    );
    const gap = gapDays(firstNicsDate, rec.date_published);
    if (gap !== null && firstNicsDate) {
      gaps.push({ gap, year: firstNicsDate.slice(0, 4) });
    }
  }

  return json(
    {
      generatedAt: new Date().toISOString(),
      coverage,
      stats: gapStats(gaps),
    },
    { headers: { 'cache-control': 'public, max-age=300' } }
  );
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/api/health') {
        return json({ ok: true });
      }
      if (url.pathname === '/api/vulns') {
        return await handleVulns(env);
      }
      if (url.pathname === '/api/stats') {
        return await handleStats(env);
      }
      if (url.pathname.startsWith('/api/')) {
        return json({ error: 'not_found' }, { status: 404 });
      }
      // 非 /api/* 理論上由 assets 直接處理，這裡保底轉交
      return await env.ASSETS.fetch(request);
    } catch (err) {
      console.log(
        JSON.stringify({
          event: 'api.error',
          path: url.pathname,
          error: err instanceof Error ? err.message : String(err),
        })
      );
      return json({ error: 'internal_error' }, { status: 500 });
    }
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const work = controller.cron === '*/10 * * * *' ? runCveFetch(env) : runSync(env);
    ctx.waitUntil(work);
  },
} satisfies ExportedHandler<Env>;
