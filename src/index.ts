import { runSync, runCveFetch } from './sync';
import { readSnapshot, SNAPSHOT_VERSION } from './snapshot';
import { buildFeed, feedCacheKey, parseFeedParams } from './feed';
import { renderHomePage, renderAnnouncementPage, buildSitemap, aliasForCve, pagePath, announcementPath, type Lang } from './ssr';

const CACHE_CONTROL = 'public, max-age=300';
// Google Search Console 網站驗證檔（靜態資產會把 .html 去掉，故由 Worker 直接回應）
const GOOGLE_SITE_VERIFICATION = 'google092b7a703509aa46';

function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(data), { ...init, headers });
}

function withCacheHeader(response: Response, method: string, state: 'hit' | 'miss'): Response {
  const headers = new Headers(response.headers);
  headers.set('x-vdc-cache', state);
  return new Response(method === 'HEAD' ? null : response.body, { status: response.status, headers });
}

/** Cache API 包裝：命中直接回；未命中則產生、寫入快取（5 分鐘，與快照同步週期一致）。 */
async function cached(request: Request, key: string, ctx: ExecutionContext, produce: () => Promise<Response>): Promise<Response> {
  const cacheKey = new Request(key);
  const hit = await caches.default.match(cacheKey);
  if (hit) return withCacheHeader(hit, request.method, 'hit');
  const response = await produce();
  if (response.ok) ctx.waitUntil(caches.default.put(cacheKey, response.clone()));
  return withCacheHeader(response, request.method, 'miss');
}

const html = (body: string, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': CACHE_CONTROL } });

async function loadTemplate(env: Env, origin: string): Promise<{ html: string; etag: string }> {
  const response = await env.ASSETS.fetch(new Request(`${origin}/`));
  if (!response.ok) throw new Error(`template HTTP ${response.status}`);
  return { html: await response.text(), etag: (response.headers.get('etag') ?? '').replace(/\W/g, '') };
}

/** 解析頁面路徑：語言前綴與種類。 */
function parsePage(pathname: string): { lang: Lang; kind: 'home' | 'announcement' | 'cve'; id?: string } | null {
  const match = /^(\/en)?(\/|\/a\/([^/]+)|\/cve\/([^/]+))$/i.exec(pathname);
  if (!match) return null;
  const lang: Lang = match[1] ? 'en' : 'zh-Hant';
  if (match[3]) return { lang, kind: 'announcement', id: decodeURIComponent(match[3]) };
  if (match[4]) return { lang, kind: 'cve', id: decodeURIComponent(match[4]) };
  return { lang, kind: 'home' };
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    // canonical／sitemap 一律用 https（本機 wrangler dev 會是 http）
    const canonicalOrigin = `https://${url.host}`;
    try {
      if (url.pathname === '/api/health') return json({ ok: true });
      if (url.pathname === `/${GOOGLE_SITE_VERIFICATION}.html`) return new Response(`google-site-verification: ${GOOGLE_SITE_VERIFICATION}.html`, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      // IndexNow 金鑰檔
      if (env.INDEXNOW_KEY && url.pathname === `/${env.INDEXNOW_KEY}.txt`) return new Response(env.INDEXNOW_KEY, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
      const isRead = request.method === 'GET' || request.method === 'HEAD';
      if (['/api/data', '/api/vulns', '/api/stats'].includes(url.pathname)) {
        if (!isRead) return json({ error: 'method_not_allowed' }, { status: 405, headers: { allow: 'GET, HEAD' } });
        return cached(request, `${url.origin}${url.pathname}?v=${SNAPSHOT_VERSION}`, ctx, async () => {
          const snapshot = await readSnapshot(env);
          const payload = url.pathname === '/api/data' ? snapshot : url.pathname === '/api/vulns' ? snapshot.vulns : snapshot.stats;
          return json(payload, { headers: { 'cache-control': CACHE_CONTROL } });
        });
      }
      if (url.pathname === '/feed.xml') {
        if (!isRead) return new Response('method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
        const options = parseFeedParams(url);
        return cached(request, feedCacheKey(url.origin, options, SNAPSHOT_VERSION), ctx, async () => {
          const snapshot = await readSnapshot(env);
          const xml = buildFeed(snapshot.vulns.items, options, `${url.origin}/`, url.href, snapshot.builtAt);
          return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': CACHE_CONTROL } });
        });
      }
      if (url.pathname === '/sitemap.xml') {
        if (!isRead) return new Response('method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
        return cached(request, `${url.origin}/sitemap.xml?v=${SNAPSHOT_VERSION}`, ctx, async () => {
          const snapshot = await readSnapshot(env);
          return new Response(buildSitemap(snapshot, canonicalOrigin), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': CACHE_CONTROL } });
        });
      }
      if (url.pathname === '/en') return Response.redirect(`${url.origin}/en/${url.search}`, 301);
      const page = isRead ? parsePage(url.pathname) : null;
      if (page?.kind === 'cve') {
        const snapshot = await readSnapshot(env);
        const alias = aliasForCve(snapshot, page.id!);
        return alias ? Response.redirect(`${url.origin}${pagePath(page.lang, announcementPath(alias))}`, 302) : html('not found', 404);
      }
      if (page) {
        // SSR 不看 query（?view= 由瀏覽器端處理）；快取鍵含路徑、語言與模板 ETag，部署新 index.html 後立即失效
        const template = await loadTemplate(env, url.origin);
        return cached(request, `${url.origin}/__page${url.pathname}?v=${SNAPSHOT_VERSION}&t=${template.etag}`, ctx, async () => {
          const snapshot = await readSnapshot(env);
          if (page.kind === 'home') return html(renderHomePage(template.html, snapshot, page.lang, canonicalOrigin));
          const body = renderAnnouncementPage(template.html, snapshot, page.id!, page.lang, canonicalOrigin);
          return body ? html(body) : html('not found', 404);
        });
      }
      if (url.pathname.startsWith('/api/')) return json({ error: 'not_found' }, { status: 404 });
      return await env.ASSETS.fetch(request);
    } catch (err) {
      console.log(JSON.stringify({ event: 'api.error', path: url.pathname, error: err instanceof Error ? err.message : String(err) }));
      return json({ error: 'internal_error' }, { status: 500 });
    }
  },
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(controller.cron === '*/10 * * * *' ? runCveFetch(env) : runSync(env));
  },
} satisfies ExportedHandler<Env>;
