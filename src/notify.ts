// Telegram 推播：同步後把尚未通知的公告（announcements.notified_at IS NULL）發到頻道（或論壇群組的 topic）。
// 訊息組裝為純函式；未設定 TELEGRAM_BOT_TOKEN／TELEGRAM_CHAT_ID 時整段略過。
import { deadlineForView } from '../public/view.js';
import { productName } from '../public/agenda.js';
import { taipeiDateOf, deadlineTier } from '../public/rules.js';
import { readSnapshot, type SnapshotItem } from './snapshot';
import { pagePath, announcementPath, escape } from './ssr';

const MAX_PER_RUN = 10;
// 期限等級標記，顏色對應網站 tier 色階（3 天紅、14 天橘、60 天藍、下次更新灰、其他白）
const TIER_MARK: Record<string, string> = { d3: '🔴', d14: '🟠', d60: '🔵', next: '⚪', custom: '🟣' };
const NO_TIER_MARK = '⚫';
const indicatorText: Record<string, string> = { '是': '是', '否': '否', '完全控制': '完全控制', '部分控制': '部分控制' };

function deadlineLine(item: SnapshotItem): string {
  const side = (view: 'public' | 'internal') => {
    const deadline = deadlineForView(item, {}, view);
    if (!deadline) return null;
    const label = deadline.days === null ? '待下次系統更新' : `${deadline.days} 天`;
    return deadline.instant ? `${label}（期限 ${taipeiDateOf(deadline.instant)}）` : label;
  };
  if (item.parseStatus === 'no_deadline') return '公告未載明期限，請依表一自行評估';
  if (item.specified) return `公告指定期限：${side('public') ?? '—'}`;
  return `曝露於公眾網路：${side('public') ?? '—'}\n內部網路：${side('internal') ?? '—'}`;
}

/** 一則公告（可能含多個 CVE）的 Telegram HTML 訊息。 */
export function buildTelegramMessage(items: SnapshotItem[], origin: string): string {
  const first = items[0];
  const product = productName(first.title);
  const primary = deadlineForView(first, {}, 'public');
  const tier = first.parseStatus === 'no_deadline' ? '未載明期限' : !primary ? '待評估' : primary.days === null ? '待下次系統更新' : `${primary.days} 天`;
  const mark = primary ? TIER_MARK[deadlineTier(primary.days)] ?? NO_TIER_MARK : NO_TIER_MARK;
  const lines = [`${mark} <b>${escape(tier)}｜${escape(product)}</b>`];
  // 期限相同的 CVE 合併成一段，不同期限各自列出
  const groups = new Map<string, SnapshotItem[]>();
  for (const item of items) {
    const key = deadlineLine(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  for (const [line, members] of groups) {
    const cves = members.map((m) => m.cve).filter(Boolean) as string[];
    lines.push('', cves.length ? cves.map((cve) => `<a href="https://nvd.nist.gov/vuln/detail/${encodeURIComponent(cve)}">${escape(cve)}</a>`).join('、') : '（無 CVE 編號）', escape(line));
    const ind = members.find((m) => m.indicators)?.indicators;
    if (ind) lines.push(`已知被利用：${escape(indicatorText[ind.kev ?? ''] ?? '—')} · 被自動化利用：${escape(indicatorText[ind.automatable ?? ''] ?? '—')} · 影響：${escape(indicatorText[ind.impact ?? ''] ?? '—')}`);
    if (members.some((m) => m.tableMismatch)) lines.push('與表一不符，以公告為準');
  }
  lines.push('', `NICS ${taipeiDateOf(first.publishedAt)} 公告 · <a href="${escape(first.url)}">公告原文</a> · <a href="${escape(origin + pagePath('zh-Hant', announcementPath(first.alias)))}">本站頁面</a>`);
  lines.push('<i>期限自知悉日（預設公告日）次日起算，到期日 23:59:59 臺北時間；非官方網站。</i>');
  return lines.join('\n');
}

export async function sendTelegram(env: Env, text: string): Promise<void> {
  const body: Record<string, unknown> = { chat_id: env.TELEGRAM_CHAT_ID, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } };
  if (env.TELEGRAM_THREAD_ID) body.message_thread_id = Number(env.TELEGRAM_THREAD_ID);
  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`telegram HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`);
}

/** 把尚未通知的公告（最新在前、每輪最多 10 則）推到 Telegram，成功後記 notified_at。 */
export async function notifyPending(env: Env, origin: string): Promise<{ sent: number; failed: number }> {
  const summary = { sent: 0, failed: 0 };
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return summary;
  const pending = await env.DB.prepare(
    `SELECT alias FROM announcements WHERE notified_at IS NULL AND parse_status != 'error' ORDER BY published_at DESC LIMIT ?1`
  ).bind(MAX_PER_RUN).all<{ alias: string }>();
  if (!pending.results.length) return summary;
  const snapshot = await readSnapshot(env);
  const byAlias = new Map<string, SnapshotItem[]>();
  for (const item of snapshot.vulns.items as SnapshotItem[]) byAlias.set(item.alias, [...(byAlias.get(item.alias) ?? []), item]);
  // 由舊到新發送，群組裡順序才和公告順序一致
  for (const { alias } of [...pending.results].reverse()) {
    const items = byAlias.get(alias);
    if (!items) continue;
    try {
      await sendTelegram(env, buildTelegramMessage(items, origin));
      await env.DB.prepare(`UPDATE announcements SET notified_at = ?1 WHERE alias = ?2`).bind(new Date().toISOString(), alias).run();
      summary.sent++;
    } catch (err) {
      summary.failed++;
      console.log(JSON.stringify({ event: 'notify.error', alias, error: err instanceof Error ? err.message : String(err) }));
    }
  }
  console.log(JSON.stringify({ event: 'notify.done', ...summary }));
  return summary;
}
