import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PrismaClient, type Prisma } from "@prisma/client";
import { adminUsersQuery } from "../lib/admin/user-list";
import { identitySelect, resolveIdentity, UMUM_TRIAL_PLAN } from "../lib/account/identity";

async function main() {
  // Only disposable CI database, no real users or payments.
  assert.equal(process.env.DATABASE_URL, "postgresql://admin_ci:admin_ci@127.0.0.1:5432/admin_users_ci");
  assert.ok(!process.env.DATABASE_URL_POOLED);
  const db = new PrismaClient();
  try {
    const now = new Date();
    const past = new Date(+now - 86400000);
    const future = new Date(+now + 86400000);
    const createdAt = past; // Tie deliberately: verify stable ID tiebreaker.
    const fixture = (id: string, role: Prisma.UserCreateManyInput["role"], rest: Partial<Prisma.UserCreateManyInput> = {}) =>
      ({ id: "fixture-" + id, supabaseId: "fixture-" + id, fullName: "Fixture " + id, email: id + "@example.invalid",
        role, createdAt, ...rest });
    const paid = { isPremium: true, premiumPlan: "PRO" as const, premiumUntil: future };
    const data = [
      fixture("student-free", "MURID"), fixture("student-expired", "MURID", { ...paid, premiumUntil: past }),
      fixture("student-paid", "MURID", paid), fixture("student-trial-ignored", "MURID", { trialEndsAt: future }),
      fixture("student-active-sub", "MURID"), fixture("student-future-sub", "MURID"),
      fixture("teacher-free", "GURU"), fixture("teacher-paid", "GURU", { ...paid, trialEndsAt: future }),
      fixture("teacher-free-plan", "GURU", { ...paid, premiumPlan: "FREE" }),
      fixture("teacher-null-end", "GURU", { ...paid, premiumUntil: null }),
      fixture("teacher-trial", "GURU", { trialEndsAt: future }),
      fixture("teacher-expired-paid-trial", "GURU", { ...paid, premiumUntil: past, trialEndsAt: future }),
      fixture("teacher-revoked-trial", "GURU", { ...paid, trialEndsAt: future }),
      fixture("teacher-old-revoked", "GURU", paid), fixture("teacher-active-and-revoked", "GURU", paid),
      fixture("umum-free", "UMUM"), fixture("umum-paid", "UMUM", paid),
      fixture("umum-trial", "UMUM", { trialEndsAt: future, trialPlan: UMUM_TRIAL_PLAN }),
      fixture("umum-bad-trial", "UMUM", { trialEndsAt: future }),
      fixture("umum-other-trial", "UMUM", { trialEndsAt: future, trialPlan: "GURU_PRO_TRIAL" }),
      fixture("umum-active-sub-ignored", "UMUM"), fixture("umum-revoked", "UMUM", paid),
      fixture("founder-teacher", "GURU", { ...paid, isFounder: true }),
      fixture("founder-student", "MURID", { ...paid, isFounder: true }),
      fixture("admin", "ADMIN"),
    ];
    await db.user.createMany({ data });
    const sub = (id: string, status: Prisma.SubscriptionCreateManyInput["status"], start = past, end = future) =>
      ({ userId: "fixture-" + id, status, currentPeriodStart: start, currentPeriodEnd: end });
    await db.subscription.createMany({ data: [
      sub("student-active-sub", "ACTIVE"), sub("student-future-sub", "ACTIVE", future, new Date(+future + 86400000)),
      sub("teacher-revoked-trial", "CANCELLED"), sub("teacher-old-revoked", "CANCELLED", new Date(+past - 86400000), past),
      sub("teacher-active-and-revoked", "ACTIVE"), sub("teacher-active-and-revoked", "CANCELLED"),
      sub("umum-active-sub-ignored", "ACTIVE"), sub("umum-revoked", "CANCELLED"),
    ] });
    const rows = await db.user.findMany({ select: { id: true, fullName: true, email: true, ...identitySelect } });
    const statusFor = (u: typeof rows[number]) => {
      const status = resolveIdentity(u, now).subscriptionStatus;
      return status === "ACTIVE" ? "premium" : status === "TRIALING" ? "trial" : status === "FOUNDER" ? "founder" : "free";
    };

    // Execute actual GET code using real database and canonical filter; stub
    // authentication/entitlement reads only, never call PATCH.
    const source = readFileSync(new URL("../app/api/admin/users/route.ts", import.meta.url), "utf-8");
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    let founder = true;
    const deps: Record<string, unknown> = {
      "next/server": { NextResponse: { json: (value: unknown, init?: ResponseInit) => Response.json(value, init) } },
      "@/lib/supabase/server": { getUser: async () => ({ isFounder: founder }) },
      "@/lib/db": { db },
      "@/lib/premium-economy": { getEntitlement: async () => 0, getPeriodKey: () => "fixture", entitlementValueToLimit: () => 0 },
      "@/lib/admin/guard": { withAdmin: (fn: unknown) => fn },
      "@/lib/admin/user-list": { adminUsersQuery },
      "@/lib/account/identity": { identitySelect, resolveIdentity },
    };
    const out: { GET?: (req: Request) => Promise<Response> } = {};
    new Function("require", "exports", js)((key: string) => {
      assert.ok(key in deps, "unexpected import " + key);
      return deps[key];
    }, out);
    assert.ok(out.GET);
    const get = (query: string) => out.GET!(new Request("http://127.0.0.1/api/admin/users?" + query));
    let checks = 0;
    for (const role of ["", "MURID", "GURU", "UMUM", "ADMIN"]) {
      for (const status of ["", "premium", "trial", "free", "founder"]) {
        const matches = rows.filter(u => (!role || u.role === role) && (!status || statusFor(u) === status))
          .map(u => u.id).sort();
        const prefix = new URLSearchParams({ role, status, limit: "3" });
        const seen: string[] = [];
        for (let page = 1; page <= Math.max(1, Math.ceil(matches.length / 3)); page++) {
          prefix.set("page", String(page));
          const res = await get(prefix.toString());
          assert.equal(res.status, 200);
          const result = await res.json();
          assert.equal(result.total, matches.length);
          assert.equal(result.page, page);
          assert.equal(result.limit, 3);
          assert.equal(result.pages, Math.ceil(matches.length / 3));
          for (const u of result.users) {
            const expected = rows.find(row => row.id === u.id)!;
            const identity = resolveIdentity(expected, now);
            assert.equal(u.plan, identity.plan);
            assert.equal(u.subscriptionStatus, identity.subscriptionStatus);
            assert.ok(!("subscriptions" in u));
            assert.ok(!("premiumPlan" in u));
            assert.ok(!("trialPlan" in u));
            seen.push(u.id);
          }
        }
        assert.deepEqual(seen, matches, role + " / " + status);
        checks++;
      }
    }
    const search = await (await get("search=student-paid&role=MURID&status=premium")).json();
    assert.deepEqual(search.users.map((u: { id: string }) => u.id), ["fixture-student-paid"]);
    for (const query of ["role=UNKNOWN", "status=UNKNOWN", "page=0", "page=NaN", "page=-1", "page=1.2", "limit=101"]) {
      assert.equal((await get(query)).status, 400);
    }
    founder = false;
    assert.equal((await get("")).status, 403);
    console.log("PASS: " + checks + " role/status intersections, search, stable pagination, canonical labels, invalid input and founder-only GET");
  } finally {
    await db.$disconnect();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
