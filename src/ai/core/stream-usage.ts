// Tarif publik per sejuta token, acuan 22 Desember 2026.
// https://api-docs.deepseek.com/quick_start/pricing
// Estimasi operasional. Rekonsiliasi hari libur Tiongkok, diskon, dan perubahan tarif dengan tagihan.
export type NaraUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cacheHitTokens?: number;
};

function count(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= 2147483647;
}

export function readStreamUsage(value: unknown): NaraUsage | undefined {
  if (!value || typeof value !== "object") return;
  const data = value as Record<string, unknown>;
  const { prompt_tokens: p, completion_tokens: c, total_tokens: t,
    prompt_cache_hit_tokens: hit, prompt_cache_miss_tokens: miss } = data;
  if (!count(p) || !count(c) || !count(t) || t === 0 || p + c !== t) return;
  const usage: NaraUsage = { promptTokens: p, completionTokens: c, totalTokens: t };
  if (count(hit) && hit <= p && (miss === undefined || miss === p - hit)) usage.cacheHitTokens = hit;
  else if (hit === undefined && count(miss) && miss <= p) usage.cacheHitTokens = p - miss;
  return usage;
}

export function naraEstimateUSD(model: string, usage: NaraUsage, startedAt: number): number | null {
  const hit = usage.cacheHitTokens;
  if (hit === undefined || !usage.totalTokens || !Number.isFinite(startedAt)) return null;
  const time = new Date(startedAt);
  const day = time.getUTCDay();
  const hour = time.getUTCHours();
  const peak = day >= 1 && day <= 5 && ((hour >= 1 && hour < 4) || (hour >= 6 && hour < 10));
  const rates = ["deepseek-flash", "deepseek-v4-flash", "deepseek-v4-flash-vision-exp"].includes(model)
    ? [0.003, 0.15, 0.6] : model === "deepseek-v4-pro" ? [0.022, 0.66, 1.98] : null;
  if (!rates) return null;
  const [cached, input, output] = rates;
  return (hit * cached + (usage.promptTokens - hit) * input + usage.completionTokens * output)
    * (peak ? 2 : 1) / 1_000_000;
}
