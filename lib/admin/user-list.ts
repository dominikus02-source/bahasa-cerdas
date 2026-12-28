import type { Prisma, Role } from "@prisma/client";
import { UMUM_TRIAL_PLAN } from "@/lib/account/identity";

// Read-only listing predicates mirror resolveIdentity; no entitlement or write policy.
const roles: readonly Role[] = ["MURID", "GURU", "UMUM", "ADMIN"];
const statuses = ["free", "premium", "trial", "founder"] as const;
export type UserListStatus = typeof statuses[number];

function positiveInt(raw: string | null, fallback: number, max: number) {
  if (raw === null) return fallback;
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 && n <= max ? n : null;
}

export function adminUsersQuery(params: URLSearchParams, now: Date) {
  const search = params.get("search") || "";
  const role = params.get("role") || "";
  const status = params.get("status") || "";
  const page = positiveInt(params.get("page"), 1, 1000000);
  const limit = positiveInt(params.get("limit"), 50, 100);
  if ((role && !roles.includes(role as Role)) ||
      (status && !statuses.includes(status as UserListStatus)) || page === null || limit === null) return null;
  const staff: Prisma.UserWhereInput = { OR: [{ isFounder: true }, { role: "ADMIN" }] };
  // Prisma/SQL null-safe guards make NOT complement the positive predicate.
  const legacyPaid: Prisma.UserWhereInput = {
    isPremium: true, premiumPlan: { not: "FREE" },
    premiumUntil: { not: null, gt: now },
    subscriptions: { none: { status: { not: "ACTIVE" }, currentPeriodEnd: { gt: now } } },
  };
  const paid: Prisma.UserWhereInput = { OR: [
    { role: { in: ["MURID", "GURU"] }, subscriptions: { some: {
      status: "ACTIVE", currentPeriodStart: { lte: now }, currentPeriodEnd: { gt: now },
    } } },
    { role: { in: ["MURID", "GURU", "UMUM"] }, ...legacyPaid },
  ] };
  const trial: Prisma.UserWhereInput = { AND: [
    { trialEndsAt: { not: null, gt: now } },
    { OR: [{ role: "GURU" }, { role: "UMUM", trialPlan: { not: null, equals: UMUM_TRIAL_PLAN } }] },
    { NOT: paid },
  ] };
  const and: Prisma.UserWhereInput[] = [];
  if (search) and.push({ OR: [
    { fullName: { contains: search, mode: "insensitive" } },
    { email: { contains: search, mode: "insensitive" } },
  ] });
  if (role) and.push({ role: role as Role });
  if (status === "founder") and.push(staff);
  if (status === "premium") and.push({ NOT: staff }, paid);
  if (status === "trial") and.push({ NOT: staff }, trial);
  if (status === "free") and.push({ NOT: staff }, { NOT: paid }, { NOT: trial });
  const where: Prisma.UserWhereInput = and.length ? { AND: and } : {};
  return { where, page, limit };
}
