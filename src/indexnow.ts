// IndexNow：同步後把尚未推送的公告頁 URL（中英文）連同首頁一次 POST 給 api.indexnow.org，
// Bing／Yandex／Naver／Seznam 共享。未設定 INDEXNOW_KEY 即略過；金鑰檔由 Worker 回應 /<key>.txt。
import { pagePath, announcementPath, type Lang } from './ssr';

const ENDPOINT = 'https://api.indexnow.org/indexnow';
const LANGS: Lang[] = ['zh-Hant', 'en'];
export const MAX_URLS_PER_POST = 10_000;

/** 公告別名 → 要推送的 URL 清單（首頁兩種語言 + 每則公告兩種語言），去重並保序。 */
export function buildIndexNowUrls(aliases: string[], origin: string): string[] {
  const urls = LANGS.map((lang) => origin + pagePath(lang));
  for (const alias of aliases) for (const lang of LANGS) urls.push(origin + pagePath(lang, announcementPath(alias)));
  return [...new Set(urls)].slice(0, MAX_URLS_PER_POST);
}

export function buildIndexNowBody(urls: string[], origin: string, key: string): { host: string; key: string; keyLocation: string; urlList: string[] } {
  const host = new URL(origin).host;
  return { host, key, keyLocation: `${origin}/${key}.txt`, urlList: urls };
}

export async function submitIndexNow(urls: string[], origin: string, key: string): Promise<void> {
  const response = await fetch(ENDPOINT, {
    method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(buildIndexNowBody(urls, origin, key)),
  });
  // 200 已接收、202 已接收待驗證金鑰；其餘視為失敗，下輪重送
  if (response.status !== 200 && response.status !== 202) throw new Error(`indexnow HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`);
}

/** 推送 announcements.indexnow_at IS NULL 的公告頁，成功後記 indexnow_at。 */
export async function submitPendingIndexNow(env: Env, origin: string): Promise<{ submitted: number }> {
  if (!env.INDEXNOW_KEY) return { submitted: 0 };
  const pending = await env.DB.prepare(`SELECT alias FROM announcements WHERE indexnow_at IS NULL AND parse_status != 'error'`).all<{ alias: string }>();
  const aliases = pending.results.map((row) => row.alias);
  if (!aliases.length) return { submitted: 0 };
  const urls = buildIndexNowUrls(aliases, origin);
  await submitIndexNow(urls, origin, env.INDEXNOW_KEY);
  const now = new Date().toISOString();
  await env.DB.prepare(`UPDATE announcements SET indexnow_at = ?1 WHERE indexnow_at IS NULL AND parse_status != 'error'`).bind(now).run();
  console.log(JSON.stringify({ event: 'indexnow.done', announcements: aliases.length, urls: urls.length }));
  return { submitted: urls.length };
}
