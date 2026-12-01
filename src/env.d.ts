// 以 `wrangler secret put` 設定的 secret 不會出現在 wrangler types 產生的 Env（除非本機有 .dev.vars），在此補宣告。
interface Env {
  TELEGRAM_BOT_TOKEN: string;
}
