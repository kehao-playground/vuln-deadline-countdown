import { runSync, runCveFetch } from './sync';
import { readSnapshot, SNAPSHOT_VERSION } from './snapshot';
import { buildFeed, feedCacheKey, parseFeedParams } from './feed';

function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(data), { ...init, headers });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/api/health') return json({ ok: true });
      if (['/api/data', '/api/vulns', '/api/stats'].includes(url.pathname)) {
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          return json({ error: 'method_not_allowed' }, { status: 405, headers: { allow: 'GET, HEAD' } });
        }
        const key = new Request(`${url.origin}${url.pathname}?v=${SNAPSHOT_VERSION}`);
        const cached = await caches.default.match(key);
        if (cached) {
          const headers = new Headers(cached.headers);
          headers.set('x-vdc-cache', 'hit');
          return new Response(request.method === 'HEAD' ? null : cached.body, { status: cached.status, headers });
        }
        const snapshot = await readSnapshot(env);
        const payload = url.pathname === '/api/data' ? snapshot : url.pathname === '/api/vulns' ? snapshot.vulns : snapshot.stats;
        const response = json(payload, { headers: { 'cache-control': 'public, max-age=300' } });
        ctx.waitUntil(caches.default.put(key, response.clone()));
        const headers = new Headers(response.headers);
        headers.set('x-vdc-cache', 'miss');
        return new Response(request.method === 'HEAD' ? null : response.body, { status: response.status, headers });
      }
      if (url.pathname === '/feed.xml') {
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          return new Response('method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
        }
        const options = parseFeedParams(url);
        const key = new Request(feedCacheKey(url.origin, options, SNAPSHOT_VERSION));
        const cached = await caches.default.match(key);
        if (cached) {
          const headers = new Headers(cached.headers);
          headers.set('x-vdc-cache', 'hit');
          return new Response(request.method === 'HEAD' ? null : cached.body, { status: cached.status, headers });
        }
        const snapshot = await readSnapshot(env);
        const xml = buildFeed(snapshot.vulns.items, options, `${url.origin}/`, url.href, snapshot.builtAt);
        const response = new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=300' } });
        ctx.waitUntil(caches.default.put(key, response.clone()));
        const headers = new Headers(response.headers);
        headers.set('x-vdc-cache', 'miss');
        return new Response(request.method === 'HEAD' ? null : response.body, { status: response.status, headers });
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
