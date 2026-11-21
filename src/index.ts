// Worker 進入點：/api/* 由 Worker 處理，其餘交由靜態資產。
import { runSync } from './sync';
import { GUIDELINE_URL, NICS_LIST_URL } from '../public/rules.js';
import { classify } from '../public/categories.js';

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

function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(data), { ...init, headers });
}

async function handleVulns(env: Env): Promise<Response> {
  const db = env.DB;
  const [meta, announcements, cves] = await db.batch([
    db.prepare(`SELECT key, value FROM meta WHERE key IN ('last_sync_at','last_sync_error')`),
    db.prepare(
      `SELECT alias, title, url, published_at, parse_status, platforms FROM announcements ORDER BY published_at DESC`
    ),
    db.prepare(`SELECT * FROM cve_deadlines ORDER BY rowid`),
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

  const items = [];
  for (const a of (announcements.results ?? []) as unknown as AnnouncementRow[]) {
    const categories = classify(`${a.title}\n${a.platforms ?? ''}`);
    const rows = cvesByAlias.get(a.alias) ?? [];
    if (rows.length === 0) {
      items.push({
        alias: a.alias,
        title: a.title,
        url: a.url,
        publishedAt: a.published_at,
        parseStatus: a.parse_status,
        categories,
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
        alias: a.alias,
        title: a.title,
        url: a.url,
        publishedAt: a.published_at,
        parseStatus: a.parse_status,
        categories,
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

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runSync(env));
  },
} satisfies ExportedHandler<Env>;
