export const DAY_MS = 24 * 60 * 60 * 1000;

/** Tumpuk di masa aktif yang masih berjalan. Masa yang sudah lewat diabaikan. */
export function extendPremiumUntil(current: Date | null | undefined, now: Date, days: number): Date {
  const safeDays = Number.isFinite(days) ? Math.min(366, Math.max(1, Math.round(days))) : 30;
  const base = current && current.getTime() > now.getTime() ? current.getTime() : now.getTime();
  return new Date(base + safeDays * DAY_MS);
}

export function premiumGrantForRole(role: string | null | undefined): {
  planId: string;
  aiCreditsMonthly: number;
  isMurid: boolean;
} {
  if (role === "MURID") {
    return { planId: "MURID_PREMIUM_MONTHLY", aiCreditsMonthly: 0, isMurid: true };
  }
  if (role === "UMUM") {
    return { planId: "UMUM_PREMIUM_MONTHLY", aiCreditsMonthly: 0, isMurid: false };
  }
  return { planId: "GURU_PRO_MONTHLY", aiCreditsMonthly: 500, isMurid: false };
}

export function clampPremiumDays(value: unknown, fallback = 30): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(366, Math.max(1, Math.round(n)));
}
