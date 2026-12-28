import { db } from "@/lib/db";
import { wibDaysAgo, wibTodayStart } from "@/lib/admin/analytics-timezone";
import { calculateMRRBreakdown, isExecutivePaymentMismatch, type MRRBreakdown } from "@/lib/admin/executive";

export interface ExecutiveCoreSummary {
  timestamp: string;
  users: { total: number; murid: number; guru: number };
  premiumRecorded: number;
  completedUnits7d: number;
  pendingTransactions: number;
  paymentMismatchCount: number | null;
  paymentMismatchState?: "not-checked";
}

export interface ExecutiveLegacyDetails {
  timestamp: string;
  growth: { new7d: { value: number }; new30d: { value: number } };
  active: { dau: { value: number }; wau: { value: number }; mau: { value: number } };
  premium: { murid: number; guru: number; trialActive: number };
  revenue: {
    mrr: { value: number }; mrrBreakdown: MRRBreakdown;
    cashCollected30d: { value: number }; cashCollectedAllTime: number; transactionsSuccess30d: number;
  };
  learning: { jalurCompleted7d: { value: number }; ukbiSessions7d: number };
  content: { karya7d: { value: number } };
  ai: { generations7d: number };
}

type CoreClient = Pick<typeof db, "user" | "userUnitProgress" | "transaksi">;
type DetailClient = Pick<typeof db, "user" | "xPTransaction" | "transaksi" | "userUnitProgress" | "progresKompetensi" | "studentKarya" | "aIUsage">;

export interface ExecutivePaymentMismatchSummary {
  timestamp: string;
  totalAffected: number;
}

/** Explicitly requested summary. Preserve exact repair predicate and full
 * historical scope. Failure propagates to a retryable GET 503; no identities returned. */
export async function getExecutivePaymentMismatchSummary(now = new Date(), client: Pick<typeof db, "transaksi"> = db): Promise<ExecutivePaymentMismatchSummary> {
  const rows = await client.transaksi.findMany({
    where: { status: "SUCCESS", type: { in: ["MURID_PREMIUM", "PREMIUM_UPGRADE"] } },
    select: { userId: true, reference: true, metadata: true, createdAt: true,
      user: { select: { isPremium: true, premiumUntil: true } } },
  });
  return { timestamp: now.toISOString(), totalAffected: new Set(rows.filter(t => isExecutivePaymentMismatch(t, now)).map(t => t.userId)).size };
}

/** Six count calls only; no historical payment scan on initial render. */
export async function getExecutiveCoreSummary(now = new Date(), client: CoreClient = db): Promise<ExecutiveCoreSummary> {
  const weekAgo = wibDaysAgo(7, now);
  const [total, murid, guru, premiumRecorded, completedUnits7d, pendingTransactions] = await Promise.all([
    client.user.count(),
    client.user.count({ where: { role: "MURID" } }),
    client.user.count({ where: { role: "GURU" } }),
    client.user.count({ where: { isPremium: true, premiumUntil: { gt: now }, isFounder: false } }),
    client.userUnitProgress.count({ where: { completed: true, completedAt: { gte: weekAgo } } }),
    client.transaksi.count({ where: { status: "PENDING" } }),
  ]);
  return { timestamp: now.toISOString(), users: { total, murid, guru }, premiumRecorded, completedUnits7d, pendingTransactions,
    paymentMismatchCount: null, paymentMismatchState: "not-checked" };
}

/** Aggregate-only legacy details, loaded by explicit disclosure. Same existing
 * query scopes and MRR calculation; intentionally omit invalid legacy cohorts,
 * conversion, reconstructed trends, and identity-bearing payment detail. */
export async function getExecutiveLegacyDetails(now = new Date(), client: DetailClient = db): Promise<ExecutiveLegacyDetails> {
  const today = wibTodayStart(now), week = wibDaysAgo(7, now), month = wibDaysAgo(30, now);
  const xp = (date: Date) => client.xPTransaction.groupBy({ by: ["userId"], where: { createdAt: { gte: date } } }).then(r => r.length);
  const [new7d, new30d, dau, wau, mau, murid, guru, trialActive, mrrBreakdown, revenue30d, revenueAllTime, transactionsSuccess30d, completed, ukbiSessions7d, karya, generations7d] = await Promise.all([
    client.user.count({ where: { createdAt: { gte: week } } }),
    client.user.count({ where: { createdAt: { gte: month } } }),
    xp(today), xp(week), xp(month),
    client.user.count({ where: { isPremium: true, premiumUntil: { gt: now }, isFounder: false, role: "MURID" } }),
    client.user.count({ where: { isPremium: true, premiumUntil: { gt: now }, isFounder: false, role: "GURU" } }),
    client.user.count({ where: { role: "GURU", trialEndsAt: { gt: now } } }),
    calculateMRRBreakdown(now, client),
    client.transaksi.aggregate({ _sum: { amount: true }, where: { status: "SUCCESS", createdAt: { gte: month } } }).then(r => r._sum.amount || 0),
    client.transaksi.aggregate({ _sum: { amount: true }, where: { status: "SUCCESS" } }).then(r => r._sum.amount || 0),
    client.transaksi.count({ where: { status: "SUCCESS", createdAt: { gte: month } } }),
    client.userUnitProgress.count({ where: { completed: true, completedAt: { gte: week } } }),
    client.progresKompetensi.count({ where: { startedAt: { gte: week } } }),
    client.studentKarya.count({ where: { createdAt: { gte: week } } }),
    client.aIUsage.count({ where: { createdAt: { gte: week } } }),
  ]);
  return {
    timestamp: now.toISOString(),
    growth: { new7d: { value: new7d }, new30d: { value: new30d } },
    active: { dau: { value: dau }, wau: { value: wau }, mau: { value: mau } },
    premium: { murid, guru, trialActive },
    revenue: { mrr: { value: mrrBreakdown.total }, mrrBreakdown, cashCollected30d: { value: revenue30d }, cashCollectedAllTime: revenueAllTime, transactionsSuccess30d },
    learning: { jalurCompleted7d: { value: completed }, ukbiSessions7d },
    content: { karya7d: { value: karya } }, ai: { generations7d },
  };
}
