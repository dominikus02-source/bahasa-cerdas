/** Authorized synthetic fixture for a throwaway CI database; no app-side bypass. */
import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { PrismaClient } from "@prisma/client";

export async function createBukuSessionFixture(base, { provisioned = true } = {}) {
  const auth = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const database = new URL(process.env.DATABASE_URL);
  assert.equal(process.env.BC_QA_FIXTURE, "1");
  assert.equal(auth.origin, "http://127.0.0.1:4599");
  assert.equal(database.hostname, "127.0.0.1");
  assert.equal(database.pathname, "/bc_buku_qa");
  assert.equal(process.env.DATABASE_URL_POOLED || "", "");
  assert.ok(["localhost", "127.0.0.1"].includes(base.hostname));

  const id = randomUUID();
  const email = `buku-qa-${id}@example.invalid`;
  const password = `qa-only-${randomUUID()}`;
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + 1200;
  const user = { id, email, aud: "authenticated", role: "authenticated",
    app_metadata: {}, user_metadata: { full_name: "Murid Uji Buku" }, created_at: new Date().toISOString(),
    email_confirmed_at: new Date().toISOString() };
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const jwt = encode({ alg: "HS256", typ: "JWT" }) + "." +
    encode({ sub: id, email, aud: "authenticated", role: "authenticated", iat: now, exp: expiresAt });
  const access = jwt + "." + createHmac("sha256", randomBytes(32)).update(jwt).digest("base64url");
  const session = { access_token: access, token_type: "bearer", refresh_token: randomUUID(),
    expires_in: 1200, expires_at: expiresAt, user };
  const server = createServer(async (request, response) => {
    const send = (status, payload) => {
      response.writeHead(status, {
        "Content-Type": "application/json", "Access-Control-Allow-Origin": base.origin,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info, x-supabase-api-version",
      });
      response.end(payload ? JSON.stringify(payload) : "");
    };
    const url = new URL(request.url, auth);
    if (request.method === "OPTIONS" && url.pathname === "/auth/v1/token") return send(204);
    if (request.method === "POST" && url.pathname === "/auth/v1/token"
      && url.searchParams.get("grant_type") === "password") {
      try {
        let bytes = "";
        for await (const chunk of request) {
          bytes += chunk;
          if (bytes.length > 8192) return send(413);
        }
        const data = JSON.parse(bytes);
        if (data.email === email && data.password === password) return send(200, session);
      } catch {}
      return send(400, { message: "Invalid login credentials", error_code: "invalid_credentials" });
    }
    const valid = request.method === "GET" && url.pathname === "/auth/v1/user"
      && request.headers.authorization === `Bearer ${access}`;
    return send(valid ? 200 : 401, valid ? user : { message: "Fixture: sesi tidak valid" });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(Number(auth.port), auth.hostname, resolve);
  });

  const prisma = new PrismaClient({ datasourceUrl: database.href });
  try {
    if (provisioned) await prisma.user.create({ data: { supabaseId: id, email, fullName: "Murid Uji Buku",
      role: "MURID", emailConfirmed: true, onboarded: true } });
  } catch (error) {
    server.close();
    await prisma.$disconnect();
    throw error;
  }
  return {
    email, password,
    profileCount: () => prisma.user.count({ where: { supabaseId: id } }),
    async simulateGuardianGrant() {
      await prisma.studentGuardianConsent.create({ data: {
        studentAuthId: id, guardianAuthId: randomUUID(), studentLabel: "Murid Uji Buku",
        reviewReference: "qa-synthetic-only", reviewedBy: "qa-only", status: "GRANTED",
        verifiedUntil: new Date(Date.now() + 120_000), decidedAt: new Date(), noticeVersion: "qa-only",
      } });
    },
    cookie: {
      name: `sb-${auth.hostname.split(".")[0]}-auth-token`,
      value: "base64-" + encode(session),
      url: base.origin,
    },
    async close() {
      server.close();
      try {
        await prisma.studentGuardianConsent.deleteMany({ where: { studentAuthId: id } });
        await prisma.user.deleteMany({ where: { supabaseId: id } });
      }
      finally { await prisma.$disconnect(); }
    },
  };
}
