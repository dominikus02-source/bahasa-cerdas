/** Authorized synthetic fixture for a throwaway CI database; no app-side bypass. */
import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { PrismaClient } from "@prisma/client";

export async function createBukuSessionFixture(base) {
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
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + 1200;
  const user = { id, email, aud: "authenticated", role: "authenticated",
    app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const jwt = encode({ alg: "HS256", typ: "JWT" }) + "." +
    encode({ sub: id, email, aud: "authenticated", role: "authenticated", iat: now, exp: expiresAt });
  const access = jwt + "." + createHmac("sha256", randomBytes(32)).update(jwt).digest("base64url");
  const server = createServer((request, response) => {
    const valid = request.method === "GET" && request.url === "/auth/v1/user"
      && request.headers.authorization === `Bearer ${access}`;
    response.writeHead(valid ? 200 : 401, { "Content-Type": "application/json" });
    response.end(JSON.stringify(valid ? user : { message: "Fixture: sesi tidak valid" }));
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(Number(auth.port), auth.hostname, resolve);
  });

  const prisma = new PrismaClient({ datasourceUrl: database.href });
  try {
    await prisma.user.create({ data: { supabaseId: id, email, fullName: "Murid Uji Buku",
      role: "MURID", emailConfirmed: true, onboarded: true } });
  } catch (error) {
    server.close();
    await prisma.$disconnect();
    throw error;
  }
  return {
    cookie: {
      name: `sb-${auth.hostname.split(".")[0]}-auth-token`,
      value: "base64-" + encode({ access_token: access, token_type: "bearer", refresh_token: randomUUID(),
        expires_in: 1200, expires_at: expiresAt, user }),
      url: base.origin,
    },
    async close() {
      server.close();
      try { await prisma.user.delete({ where: { supabaseId: id } }); }
      finally { await prisma.$disconnect(); }
    },
  };
}
