/**
 * Regression: public account-provisioning endpoints must never adopt, modify,
 * or delete an existing Auth identity, and must never trust client-supplied
 * identity. Mock-only (no network, no DB, no Supabase).
 *
 *   npx tsx scripts/test-auth-provisioning-security.ts
 *
 * Covers security-audit findings C1 (orphan adoption takeover), H1 (rollback
 * deleting a foreign identity), H3 (unauthenticated confirm-email), M1
 * (registerUser trusting formData identity) and the unauthenticated legacy
 * /api/auth/register row-disclosure endpoint.
 */
import Module from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { execSync } from "node:child_process";
import { NextRequest } from "next/server";

type U = { id: string; supabaseId: string; email: string; role: string; fullName: string };
type A = { id: string; email: string; password: string | null; user_metadata: Record<string, unknown> };
let dbUsers: U[] = [];
let authUsers: A[] = [];
let profiles: Record<string, Record<string, unknown>> = {};
let failDbCreate = false;
let signupAutoConfirms = false;
let sessionUser: { id: string; email: string; email_confirmed_at?: string; app_metadata?: Record<string, unknown> } | null = null;
const events: string[] = [];
let exchangeFails = false;
let consent: { status: string; verifiedUntil: Date } | null = null;
let claimsFail = false;
let bookGateReal = false;
let authorization: string | null = null;
let bearerSub: string | null = null;
const syntheticBearer = "header.payload.signature";

const db = {
  studentGuardianConsent: { findUnique: async () => consent },
  user: {
    findFirst: async ({ where }: any) => dbUsers.find((u) => u.email === where.email) ?? null,
    findUnique: async ({ where }: any) =>
      dbUsers.find((u) => (where.supabaseId ? u.supabaseId === where.supabaseId : u.id === where.id)) ?? null,
    create: async ({ data }: any) => {
      if (failDbCreate || dbUsers.some((u) => u.supabaseId === data.supabaseId || u.email === data.email)) {
        events.push("db-create-failed");
        throw new Error("P2002 unique");
      }
      const u = { id: `app-${dbUsers.length + 1}`, ...data };
      dbUsers.push(u);
      events.push(`db-create:${data.role}:${data.supabaseId}`);
      return u;
    },
    update: async ({ where, data }: any) => {
      const u = dbUsers.find((x) => x.id === where.id)!;
      Object.assign(u, data);
      return u;
    },
  },
  profile: {
    create: async ({ data }: any) => { profiles[data.userId] = { ...data }; return data; },
    upsert: async ({ where, update, create }: any) => {
      profiles[where.userId] = { ...(profiles[where.userId] ?? create), ...update };
      events.push(`profile-upsert:${where.userId}`);
      return profiles[where.userId];
    },
  },
  notifikasi: { createMany: async () => ({ count: 0 }) },
};
const admin = {
  auth: {
    admin: {
      createUser: async ({ email, password, user_metadata }: any) => {
        events.push("auth-create");
        if (authUsers.some((a) => a.email === email)) {
          return { data: { user: null }, error: { message: "A user with this email address has already been registered", status: 422, code: "email_exists" } };
        }
        const a = { id: `auth-${authUsers.length + 1}`, email, password, user_metadata };
        authUsers.push(a);
        return { data: { user: a }, error: null };
      },
      listUsers: async () => { events.push("auth-list"); return { data: { users: authUsers }, error: null }; },
      updateUserById: async (id: string, attrs: any) => {
        const a = authUsers.find((x) => x.id === id);
        if (a && attrs.password) a.password = attrs.password;
        events.push(`auth-update:${id}`);
        return { data: { user: a ?? null }, error: null };
      },
      deleteUser: async (id: string) => {
        authUsers = authUsers.filter((a) => a.id !== id);
        events.push(`auth-delete:${id}`);
        return { error: null };
      },
    },
  },
};
const serverClient = { auth: {
  signUp: async ({ options }: { options: { emailRedirectTo: string; data: Record<string, unknown> } }) => {
    events.push(`signup:${options.emailRedirectTo}:${Object.keys(options.data).join(",")}`);
    return { data: { session: signupAutoConfirms ? {} : null }, error: null };
  },
  signOut: async () => { events.push("session-signout"); return { error: null }; },
  getUser: async () => ({ data: { user: sessionUser }, error: null }),
  exchangeCodeForSession: async () => ({ data: { user: exchangeFails ? null : sessionUser }, error: exchangeFails ? { message: "synthetic expired" } : null }),
  getClaims: async (token?: string) => token !== undefined
    ? { data: { claims: { sub: token === syntheticBearer ? bearerSub : null } }, error: token === syntheticBearer && bearerSub ? null : { message: "synthetic bearer rejected" } }
    : { data: { claims: { sub: sessionUser?.id, email: sessionUser?.email } }, error: claimsFail ? { message: "synthetic stale" } : null },
} };

const orig = (Module as any)._load;
(Module as any)._load = function (name: string, parent: unknown, isMain: boolean) {
  if (name === "@/lib/db") return { db };
  if (name === "@supabase/supabase-js") return { createClient: () => admin };
  // React 18 exposes cache only in the RSC runtime, not tsx's Node runtime.
  // Each gate invocation below represents a fresh request; deliberately do not
  // persist a cached identity across synthetic requests. Scope this adapter to
  // the real server auth module so the rest of the security fixture is unchanged.
  if (name === "react" && (parent as { filename?: string })?.filename?.endsWith("/lib/supabase/server.ts")) {
    return { ...orig(name, parent, isMain), cache: (fn: (...args: any[]) => unknown) => fn };
  }
  if (name === "@supabase/ssr") return { createServerClient: () => serverClient };
  if (name === "next/headers") return { cookies: async () => ({ get: () => undefined, getAll: () => [] }), headers: async () => new Headers({ "x-pathname": "/b/BC-K4-B1-08", ...(authorization ? { authorization } : {}) }) };
  if (name === "@/lib/supabase/server" || name.endsWith("/lib/supabase/server.ts")) return { createClient: async () => serverClient, getUser: async () => bookGateReal ? actualBookAuth.getUser() : null };
  if (name === "@/lib/redis") return { default: null, __esModule: true };
  if (name === "@/lib/rate-limit") return { rateLimitRoute: async () => null };
  return orig(name, parent, isMain);
};
process.env.NEXT_PUBLIC_SITE_URL = "https://app.test";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://mock.supabase.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "mock";
delete process.env.FOUNDER_MFA_PILOT_EMAIL;
process.env.E2E_LOCAL_AUTH = "0";

const root = resolve(__dirname, "..");
const actualBookAuth = require("../lib/supabase/server");
const { wajibAnggotaBuku } = require("../lib/buku/akses-server");
const { cariKodeBukuSD } = require("../lib/buku/indeks-sd");
const createUser = require("../app/api/auth/create-user/route");
const { registerUser } = require("../app/actions/register");
const completeRole = require("../app/api/auth/complete-role/route");
const userMe = require("../app/api/user/me/route");
const webCallback = require("../app/auth/callback/route");
const apiCallback = require("../app/api/auth/callback/route");
const { ROLE_INTENT_COOKIE, signRoleIntent } = require("../lib/auth/role-intent");
const post = (url: string, body: object) =>
  new NextRequest(`https://app.test${url}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const reset = () => { dbUsers = []; authUsers = []; profiles = {}; failDbCreate = false; signupAutoConfirms = false; sessionUser = null; events.length = 0; exchangeFails = false; consent = null; claimsFail = false; bookGateReal = false; authorization = null; bearerSub = null; };
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

let failed = 0;
async function check(name: string, fn: () => Promise<void> | void) {
  try { await fn(); console.log(`PASS ${name}`); }
  catch (e: any) { failed++; console.log(`FAIL ${name}\n     -> ${e?.message ?? e}`); }
}
function expect(cond: unknown, msg: string) { if (!cond) throw new Error(msg); }

async function main() {
  console.log("\n== create-user (C1/H1) ==");
  await check("C1 existing Google identity without DB row -> 409 EMAIL_EXISTS, password untouched", async () => {
    reset();
    authUsers.push({ id: "auth-victim", email: "guru.korban@sekolah.test", password: null, user_metadata: { provider: "google" } });
    const r = await createUser.POST(post("/api/auth/create-user", { email: "guru.korban@sekolah.test", password: "attacker-pw-1", fullName: "Penyerang", role: "GURU" }));
    const body = await r.json();
    expect(r.status === 409, `status ${r.status} (expected 409); events=${events.join(",")}`);
    expect(body.code === "EMAIL_EXISTS", `code ${body.code}`);
    expect(/sudah terdaftar/i.test(body.error) && /Google/.test(body.error) && /Lupa Kata Sandi/i.test(body.error), `message: ${body.error}`);
    expect(authUsers[0].password === null, "victim password was changed");
    expect(dbUsers.length === 0, "a DB row was created for the victim identity");
  });
  await check("C1 no listUsers / updateUserById on any create-user path", async () => {
    expect(!events.some((e) => e === "auth-list" || e.startsWith("auth-update")), `events=${events.join(",")}`);
    const src = readFileSync(resolve(root, "app/api/auth/create-user/route.ts"), "utf8");
    expect(!/listUsers|updateUserById/.test(src), "create-user source still references listUsers/updateUserById");
  });
  await check("H1 Auth email != DB email -> 409 and the foreign Auth identity is NOT deleted", async () => {
    reset();
    authUsers.push({ id: "auth-v2", email: "baru@x.test", password: "victim-pw-1", user_metadata: { role: "GURU" } });
    dbUsers.push({ id: "app-v2", supabaseId: "auth-v2", email: "lama@x.test", role: "GURU", fullName: "V2" });
    const r = await createUser.POST(post("/api/auth/create-user", { email: "baru@x.test", password: "attacker-pw-2", fullName: "X", role: "MURID" }));
    expect(r.status === 409, `status ${r.status} (expected 409); events=${events.join(",")}`);
    expect(!events.some((e) => e.startsWith("auth-delete")), `deleted: ${events.join(",")}`);
    expect(authUsers.length === 1 && authUsers[0].password === "victim-pw-1", "victim identity modified/deleted");
  });
  await check("existing DB email -> 409 EMAIL_EXISTS without touching Auth", async () => {
    reset();
    dbUsers.push({ id: "app-x", supabaseId: "auth-x", email: "ada@x.test", role: "MURID", fullName: "X" });
    const r = await createUser.POST(post("/api/auth/create-user", { email: "ada@x.test", password: "pw-12345678", fullName: "X", role: "MURID" }));
    expect(r.status === 409 && (await r.json()).code === "EMAIL_EXISTS", `status ${r.status}`);
    expect(!events.includes("auth-create"), "Auth createUser was called");
  });
  await check("happy path: new email -> 200, Auth + DB row with chosen role", async () => {
    reset();
    const r = await createUser.POST(post("/api/auth/create-user", { email: "Baru.Guru@X.test", password: "pw-12345678", fullName: "Guru Baru", role: "GURU" }));
    const body = await r.json();
    expect(r.status === 200 && body.userId === "auth-1", `status ${r.status} body=${JSON.stringify(body)}`);
    expect(dbUsers[0]?.role === "GURU" && dbUsers[0]?.email === "baru.guru@x.test", "DB row missing/wrong");
  });
  await check("rollback still deletes the identity THIS request created when the DB write fails", async () => {
    reset();
    failDbCreate = true;
    const r = await createUser.POST(post("/api/auth/create-user", { email: "gagal@x.test", password: "pw-12345678", fullName: "X", role: "MURID" }));
    expect(r.status === 500, `status ${r.status}`);
    expect(events.includes("auth-delete:auth-1") && authUsers.length === 0, `events=${events.join(",")}`);
  });
  await check("role outside GURU/MURID rejected (ADMIN)", async () => {
    reset();
    const r = await createUser.POST(post("/api/auth/create-user", { email: "a@x.test", password: "pw-12345678", fullName: "X", role: "ADMIN" }));
    expect(r.status === 400 && authUsers.length === 0, `status ${r.status}`);
  });

  console.log("\n== confirm-email + legacy register endpoint (H3) ==");
  await check("H3 POST /api/auth/confirm-email removed", () => {
    expect(!existsSync(resolve(root, "app/api/auth/confirm-email/route.ts")), "app/api/auth/confirm-email/route.ts still exists");
  });
  await check("legacy unauthenticated POST /api/auth/register removed", () => {
    expect(!existsSync(resolve(root, "app/api/auth/register/route.ts")), "app/api/auth/register/route.ts still exists");
  });
  await check("no caller references /api/auth/confirm-email or /api/auth/register", () => {
    const out = execSync(
      "git grep -nE \"api/auth/(confirm-email|register)\\b\" -- app components lib hooks public twa src || true",
      { cwd: root, encoding: "utf8" },
    ).trim();
    expect(out === "", `references found:\n${out}`);
  });

  console.log("\n== registerUser server action (M1) ==");
  await check("M1 forged supabaseId/email in formData cannot create or bind an account", async () => {
    reset();
    sessionUser = { id: "auth-attacker", email: "attacker@x.test" };
    dbUsers.push({ id: "app-a", supabaseId: "auth-attacker", email: "attacker@x.test", role: "MURID", fullName: "A" });
    const res = await registerUser(form({ email: "korban@x.test", supabaseId: "00000000-0000-4000-8000-000000000001", fullName: "Korban", role: "GURU", school: "SMA 1" }));
    expect(!events.some((e) => e.startsWith("db-create")), `account created: ${events.join(",")}`);
    expect(dbUsers.length === 1 && dbUsers[0].role === "MURID", "role/row changed");
    expect(res?.ok === true && res.role === "murid", `result ${JSON.stringify(res)} (stored role must win)`);
    expect(events.includes("profile-upsert:app-a") && profiles["app-a"]?.school === "SMA 1", "session user's profile not enriched");
  });
  await check("M1 no session -> error, nothing written (legacy fallback removed)", async () => {
    reset();
    const res = await registerUser(form({ email: "squat@x.test", supabaseId: "00000000-0000-4000-8000-000000000002", fullName: "S", role: "GURU" }));
    expect(res?.error && !res.ok, `result ${JSON.stringify(res)}`);
    expect(dbUsers.length === 0 && !events.some((e) => e.startsWith("db-create") || e.startsWith("profile")), `events=${events.join(",")}`);
  });
  await check("M1 session without DB row -> ROLE_REQUIRED, no account created", async () => {
    reset();
    sessionUser = { id: "auth-google", email: "g@x.test" };
    const res = await registerUser(form({ role: "GURU" }));
    expect(res?.code === "ROLE_REQUIRED" && dbUsers.length === 0, `result ${JSON.stringify(res)} events=${events.join(",")}`);
  });
  await check("M1 role still validated against GURU/MURID allowlist", async () => {
    reset();
    sessionUser = { id: "auth-attacker", email: "attacker@x.test" };
    dbUsers.push({ id: "app-a", supabaseId: "auth-attacker", email: "attacker@x.test", role: "MURID", fullName: "A" });
    const res = await registerUser(form({ role: "ADMIN" }));
    expect(res?.error && !res.ok, `result ${JSON.stringify(res)}`);
  });

  process.env.BC_REQUIRE_STUDENT_VERIFICATION = "1";
  await check("staging: email registration requests confirmation without creating an application user", async () => {
    reset();
    const r = await createUser.POST(post("/api/auth/create-user", { email: "murid@x.test", password: "pw-12345678", fullName: "Murid Uji", role: "MURID" }));
    expect(r.status === 202 && dbUsers.length === 0 && events.join() === "signup:https://app.test/auth/callback:full_name", `status ${r.status}, events ${events}`);
  });
  await check("staging: accidental Auth auto-confirm gives no app user and clears the session", async () => {
    reset();
    signupAutoConfirms = true;
    const r = await createUser.POST(post("/api/auth/create-user", { email: "murid@x.test", password: "pw-12345678", fullName: "Murid Uji", role: "MURID" }));
    expect(r.status === 503 && dbUsers.length === 0 && events.includes("session-signout"), `status ${r.status}, events ${events}`);
  });
  await check("staging: direct POST user/me cannot provision a missing student profile", async () => {
    reset();
    sessionUser = { id: "student", email: "murid@x.test" };
    const r = await userMe.POST(post("/api/user/me", { role: "MURID" }));
    expect(r.status === 403 && dbUsers.length === 0, `status ${r.status}`);
  });
  for (const [route, callback] of [
    ["/auth/callback", webCallback],
    ["/api/auth/callback", apiCallback],
  ] as const) {
    await check(`staging: ${route} sends unverified users to role selection`, async () => {
      reset();
      sessionUser = { id: "student", email: "murid@x.test" };
      const cookie = `${ROLE_INTENT_COOKIE}=${signRoleIntent("MURID")}`;
      const res = await callback.GET(new NextRequest(`https://app.test${route}?code=synthetic`, { headers: { cookie } }));
      expect(res.headers.get("location")?.includes("/auth/pilih-peran") && dbUsers.length === 0, `status ${res.status}`);
    });
  }
  await check("staging: complete-role ignores client evidence and accepts fresh server evidence", async () => {
    reset();
    const evidence = { version: 1, ageVerified: true, guardianConsent: "granted", validUntil: Date.now() + 60_000 };
    sessionUser = { id: "student", email: "murid@x.test" };
    const payload = { role: "MURID", bc_student_verification: evidence };
    const rejected = await completeRole.POST(post("/api/auth/complete-role", payload));
    expect(rejected.status === 403 && dbUsers.length === 0, `status ${rejected.status}`);
    sessionUser.app_metadata = { bc_student_verification: evidence };
    const unconfirmed = await completeRole.POST(post("/api/auth/complete-role", payload));
    expect(unconfirmed.status === 403 && dbUsers.length === 0, `status ${unconfirmed.status}`);
    sessionUser.email_confirmed_at = new Date().toISOString();
    const accepted = await completeRole.POST(post("/api/auth/complete-role", payload));
    expect(accepted.status === 200 && dbUsers[0]?.role === "MURID", `status ${accepted.status}`);
    sessionUser.app_metadata = {};
    const existing = await userMe.POST(post("/api/user/me", { role: "MURID" }));
    expect(existing.status === 200 && dbUsers.length === 1, `status ${existing.status}`);
  });

  console.log("\n== P12 QR auth route integration (mock providers only) ==");
  const qr = "/b/BC-K4-B1-08";
  const origin = "https://app.test";
  const requestTo = (path: string, params: Record<string,string>) => new NextRequest(origin + path + "?" + new URLSearchParams(params));
  const location = (r: Response) => new URL(r.headers.get("location") ?? "", origin);
  const gateDenied = async () => {
    let error: any;
    try { await wajibAnggotaBuku("BC-K4-B1-08"); } catch (e) { error = e; }
    expect(error?.digest?.includes("/login?next=%2Fb%2FBC-K4-B1-08"), "expected membership login redirect");
  };
  await check("P12 actual membership server: guest, stale, Auth-only, revoked, expired, deleted all denied", async () => {
    reset(); bookGateReal = true;
    await gateDenied();
    sessionUser = { id: "student-p12", email: "student@x.test" };
    await gateDenied();
    dbUsers.push({ id: "book-member", supabaseId: sessionUser.id, email: sessionUser.email, role: "MURID", fullName: "Synthetic" });
    claimsFail = true; await gateDenied(); claimsFail = false;
    consent = { status: "REVOKED", verifiedUntil: new Date(Date.now() + 60_000) }; await gateDenied();
    consent = { status: "GRANTED", verifiedUntil: new Date(Date.now() - 60_000) }; await gateDenied();
    consent = { status: "GRANTED", verifiedUntil: new Date(Date.now() + 60_000) };
    expect((await wajibAnggotaBuku("BC-K4-B1-08"))?.id === "book-member", "consenting member denied");
    expect(cariKodeBukuSD("BC-K4-B6-99") === null && cariKodeBukuSD("bad/../path") === null, "unknown code became content");
    dbUsers[0].email = "deleted@account.invalid"; await gateDenied();
    dbUsers[0].email = sessionUser.email;
    (dbUsers[0] as U & {isFounder?: boolean}).isFounder = true;
    let founderError: any;
    try { await wajibAnggotaBuku("BC-K4-B1-08"); } catch (e) { founderError = e; }
    expect(founderError?.digest?.includes("/auth/verifikasi-founder"), "founder MFA not enforced");
    (dbUsers[0] as U & {isFounder?: boolean}).isFounder = false;
    for (const role of ["GURU","ADMIN","UMUM"]) {
      dbUsers[0].role = role;
      expect((await wajibAnggotaBuku("BC-K4-B1-08"))?.role === role, "existing member role denied: "+role);
    }
  });
  await check("P12 + native Bearer: actual membership guard enforces verified subject, cookie priority, consent and MFA", async () => {
    reset(); bookGateReal = true;
    dbUsers.push(
      { id: "qr-bearer", supabaseId: "native-sub", email: "native@x.test", role: "MURID", fullName: "Synthetic native" },
      { id: "qr-cookie", supabaseId: "cookie-sub", email: "cookie@x.test", role: "GURU", fullName: "Synthetic cookie" },
    );
    authorization = "Bearer malformed"; await gateDenied();
    authorization = "Bearer forged.jwt.signature"; bearerSub = "native-sub"; await gateDenied();
    authorization = "Bearer " + syntheticBearer;
    bearerSub = "unknown-sub"; await gateDenied();
    bearerSub = "native-sub";
    consent = { status: "REVOKED", verifiedUntil: new Date(Date.now() + 60_000) }; await gateDenied();
    consent = { status: "GRANTED", verifiedUntil: new Date(Date.now() - 60_000) }; await gateDenied();
    consent = { status: "GRANTED", verifiedUntil: new Date(Date.now() + 60_000) };
    expect((await wajibAnggotaBuku("BC-K4-B1-08"))?.id === "qr-bearer", "verified Bearer member not resolved");
    sessionUser = { id: "cookie-sub", email: "cookie@x.test" };
    expect((await wajibAnggotaBuku("BC-K4-B1-08"))?.id === "qr-cookie", "Bearer overrode verified cookie");
    claimsFail = true;
    expect((await wajibAnggotaBuku("BC-K4-B1-08"))?.id === "qr-bearer", "verified Bearer did not fallback from stale cookie");
    sessionUser = null; claimsFail = false;
    dbUsers[0].email = "removed@account.invalid"; await gateDenied();
    dbUsers[0].email = "native@x.test";
    (dbUsers[0] as U & { isFounder?: boolean }).isFounder = true;
    let rejected: any;
    try { await wajibAnggotaBuku("BC-K4-B1-08"); } catch (e) { rejected = e; }
    expect(rejected?.digest?.includes("/auth/verifikasi-founder"), "Bearer bypassed founder MFA");
  });
  await check("P12 registration keeps QR in email callback without provisioning", async () => {
    reset();
    const r = await createUser.POST(post("/api/auth/create-user", { email:"qr@x.test",password:"pw-12345678",fullName:"QR Uji",role:"MURID",bukuNext:qr }));
    expect(r.status===202 && dbUsers.length===0 && events.includes("signup:https://app.test/auth/callback?next=%2Fb%2FBC-K4-B1-08:full_name"), String(events));
  });
  for (const [route, callback] of [["/auth/callback",webCallback],["/api/auth/callback",apiCallback]] as const) {
    await check("P12 "+route+": email callback exact QR and invalid return stripped", async () => {
      reset();
      for (const next of [qr,"//evil.test/path","/guru/beranda"]) {
        const u = location(await callback.GET(requestTo(route,{token_hash:"synthetic-hash",type:"signup",next})));
        expect(u.pathname==="/confirm" && u.searchParams.get("token_hash")==="synthetic-hash" && u.searchParams.get("next")===(next===qr?qr:null),u.href);
      }
    });
    await check("P12 "+route+": Google new role selection, existing role and failed exchange", async () => {
      reset(); sessionUser={id:"g-qr",email:"g@x.test"};
      let u=location(await callback.GET(requestTo(route,{code:"synthetic",next:qr})));
      expect(u.pathname==="/auth/pilih-peran" && u.searchParams.get("next")===qr && dbUsers.length===0,u.href);
      dbUsers.push({id:"g-app",supabaseId:"g-qr",email:"g@x.test",role:"GURU",fullName:"Synthetic"});
      u=location(await callback.GET(requestTo(route,{code:"synthetic",next:qr})));
      expect(u.pathname===qr && dbUsers[0].role==="GURU",u.href);
      u=location(await callback.GET(requestTo(route,{code:"synthetic",next:"/"})));
      expect(u.pathname==="/guru/beranda",u.href);
      exchangeFails=true;
      u=location(await callback.GET(requestTo(route,{code:"expired",next:qr})));
      expect(u.pathname==="/login" && u.searchParams.get("next")===qr,u.href);
    });
  }
  await check("P12 role completion stale session and unverified student fail; verified student returns to QR",async()=>{
    reset();
    const payload={role:"MURID",next:qr};
    expect((await completeRole.POST(post("/api/auth/complete-role",payload))).status===401,"stale session admitted");
    sessionUser={id:"met-qr",email:"student@x.test"};
    expect((await completeRole.POST(post("/api/auth/complete-role",payload))).status===403,"unconfirmed admitted");
    sessionUser.email_confirmed_at=new Date().toISOString();
    expect((await completeRole.POST(post("/api/auth/complete-role",payload))).status===403,"unverified admitted");
    consent={status:"GRANTED",verifiedUntil:new Date(Date.now()+60000)};
    const accepted=await completeRole.POST(post("/api/auth/complete-role",payload));
    expect(accepted.status===200 && (await accepted.json()).redirect===qr && dbUsers.length===1,"verified QR missing");
    const retry=await completeRole.POST(post("/api/auth/complete-role",{role:"GURU",next:"//evil.test"}));
    expect((await retry.json()).redirect==="/murid/beranda" && dbUsers.length===1 && dbUsers[0].role==="MURID","unsafe return or role changed");
  });
  await check("P12 client confirmation and role selection use canonical next (source contract only)",()=>{
    const confirm=readFileSync(resolve(root,"app/(auth)/confirm/page.tsx"),"utf8");
    const role=readFileSync(resolve(root,"app/auth/pilih-peran/page.tsx"),"utf8");
    const book=readFileSync(resolve(root,"app/b/[kode]/page.tsx"),"utf8");
    expect(confirm.includes("supabase.auth.verifyOtp") && confirm.indexOf("if (error)")<confirm.indexOf("router.push(selesai)") && confirm.includes('"/login?confirmed=true"'),"confirmation gate/fallback changed");
    expect(role.includes("if (!data.session)") && role.includes("if (!status.session)") && role.includes("buku ?? status.redirect"),"role session handoff changed");
    expect(book.indexOf("await wajibAnggotaBuku(kode)")<book.indexOf("if (!indeks) notFound()"),"book guard removed");
  });
  console.log(failed ? `\n${failed} CHECK(S) FAILED` : "\nALL AUTH PROVISIONING SECURITY CHECKS PASSED");
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error("TEST CRASHED", e); process.exit(1); });
