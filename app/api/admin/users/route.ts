import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import {
  getEntitlement,
  getPeriodKey,
  entitlementValueToLimit,
} from "@/lib/premium-economy";
import { withAdmin } from "@/lib/admin/guard";
import { adminUsersQuery } from "@/lib/admin/user-list";
import { identitySelect, resolveIdentity } from "@/lib/account/identity";

async function adminGET(req: NextRequest) {
  try {
    const user = await getUser();
    if (!user || !user.isFounder) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const { searchParams } = new URL(req.url);
    const now = new Date();
    const query = adminUsersQuery(searchParams, now);
    if (!query) return NextResponse.json({ error: "Filter atau halaman tidak valid." }, { status: 400 });
    const { where, page, limit } = query;
    const skip = (page - 1) * limit;

    const [usersRaw, total] = await Promise.all([
      db.user.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip,
        take: limit,
        select: {
          id: true, fullName: true, email: true, ...identitySelect,
          xp: true, level: true, createdAt: true, lastActiveAt: true,
        },
      }),
      db.user.count({ where }),
    ]);

    // Resolve against the same instant and selected identity inputs as the filter.
    // Do not expose subscription rows or extra billing metadata in this list.
    const users = usersRaw.map((u) => {
      const { plan, subscriptionStatus } = resolveIdentity(u, now);
      const { subscriptions: _subscriptions, premiumPlan: _premiumPlan, trialPlan: _trialPlan, ...visible } = u;
      return { ...visible, plan, subscriptionStatus };
    });
    let simUsage: Record<string, number> = {};
    try {
      const rows = await db.premiumUsage.groupBy({
        by: ["userId"],
        where: {
          userId: { in: usersRaw.map((u) => u.id) },
          featureCode: "SIMULATION",
          periodKey: getPeriodKey("MONTH"),
        },
        _sum: { used: true },
      });
      simUsage = Object.fromEntries(rows.map((r) => [r.userId, r._sum.used ?? 0]));
    } catch {
      simUsage = {};
    }
    const planCodes = [...new Set(users.map((u) => u.plan))];
    const simLimits: Record<string, number> = {};
    await Promise.all(
      planCodes.map(async (code) => {
        simLimits[code] = entitlementValueToLimit(
          await getEntitlement(code, "SIMULATION_MONTHLY_LIMIT")
        );
      })
    );
    const usersWithPremium = users.map((u) => ({
      ...u,
      simUsage: simUsage[u.id] ?? 0,
      simLimit: simLimits[u.plan] ?? 0,
    }));

    return NextResponse.json({ users: usersWithPremium, total, page, limit, pages: Math.ceil(total / limit) });
  } catch {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

async function adminPATCH(req: NextRequest) {
  try {
    const user = await getUser();
    if (!user || !user.isFounder) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const { userIds, action } = await req.json();
    if (!Array.isArray(userIds) || userIds.length === 0) {
      return NextResponse.json({ error: "userIds required" }, { status: 400 });
    }
    if (userIds.length > 200) {
      return NextResponse.json({ error: "Maksimal 200 pengguna per aksi massal." }, { status: 400 });
    }

    if (action === "togglePremium") {
      const targets = await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, isPremium: true } });
      for (const t of targets) {
        await db.user.update({ where: { id: t.id }, data: { isPremium: !t.isPremium } });
      }
      return NextResponse.json({ success: true });
    }

    if (action === "deactivate") {
      await db.user.updateMany({ where: { id: { in: userIds } }, data: { isPremium: false } });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export const GET = withAdmin(adminGET, { route: "/api/admin/users", method: "GET" });
export const PATCH = withAdmin(adminPATCH, { route: "/api/admin/users", method: "PATCH" });
