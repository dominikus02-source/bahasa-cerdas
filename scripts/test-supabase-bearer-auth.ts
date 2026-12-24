/**
 * Unit tests: ekstraksi Bearer JWT + urutan fallback cookie → Bearer.
 * Tidak memanggil jaringan dan tidak memuat Next request context.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  extractBearerToken,
  isCompactJwt,
  resolveClaimsLookup,
} from "../lib/supabase/bearer";

const SAMPLE_JWT =
  "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature";

let passed = 0;
function check(cond: boolean, label: string) {
  assert.equal(cond, true, label);
  passed += 1;
  console.log(`  ok  ${label}`);
}

console.log("Bearer JWT extraction");
check(extractBearerToken(`Bearer ${SAMPLE_JWT}`) === SAMPLE_JWT, "Bearer + JWT compact diterima");
check(extractBearerToken(`bearer ${SAMPLE_JWT}`) === SAMPLE_JWT, "skema Bearer tidak peka huruf");
check(extractBearerToken(`  Bearer   ${SAMPLE_JWT}  `) === SAMPLE_JWT, "spasi di tepi header diabaikan");
check(extractBearerToken(null) === null, "header kosong → null");
check(extractBearerToken("") === null, "string kosong → null");
check(extractBearerToken("Basic abc") === null, "skema Basic ditolak");
check(extractBearerToken("Bearer") === null, "Bearer tanpa token ditolak");
check(extractBearerToken("Bearer not-a-jwt") === null, "token bukan JWT ditolak");
check(extractBearerToken(`Bearer ${SAMPLE_JWT} extra`) === null, "token dengan spasi ditolak");
check(extractBearerToken(`Bearer ${"a".repeat(9000)}.b.c`) === null, "token terlalu panjang ditolak");
check(isCompactJwt(SAMPLE_JWT) === true, "JWT tiga segmen dikenali");
check(isCompactJwt("aaa.bbb") === false, "dua segmen ditolak");
check(isCompactJwt("aaa.bbb.ccc.ddd") === false, "empat segmen ditolak");

console.log("Fallback cookie vs Bearer");
check(resolveClaimsLookup("cookie-sub", `Bearer ${SAMPLE_JWT}`).source === "cookie", "cookie sub menang meski Bearer ada");
check(resolveClaimsLookup(null, `Bearer ${SAMPLE_JWT}`).source === "bearer", "tanpa cookie, Bearer dipakai");
check(
  resolveClaimsLookup(null, `Bearer ${SAMPLE_JWT}`).source === "bearer" &&
    (resolveClaimsLookup(null, `Bearer ${SAMPLE_JWT}`) as { token: string }).token === SAMPLE_JWT,
  "token Bearer diteruskan utuh",
);
check(resolveClaimsLookup(null, null).source === "none", "tanpa cookie dan tanpa Bearer → none");
check(resolveClaimsLookup("", "Basic xyz").source === "none", "header non-Bearer tidak menjadi fallback");
check(resolveClaimsLookup(undefined, "Bearer nope").source === "none", "Bearer rusak tidak dipakai");

console.log("Wiring server.ts");
const server = readFileSync("lib/supabase/server.ts", "utf8");
check(server.includes("extractBearerToken"), "server membaca helper Bearer");
check(server.includes("resolveClaimsLookup"), "server memakai urutan fallback");
check(server.includes("supabase.auth.getClaims(lookup.token)"), "Bearer diverifikasi dengan getClaims(token)");
check(server.includes("supabase.auth.getClaims()"), "jalur cookie tetap memakai getClaims() tanpa argumen");
check(server.includes("Do not fall"), "komentar larangan getUser() di jalur cookie tetap");
check(server.includes("back to getUser() here"), "komentar larangan getUser() di jalur cookie tetap utuh");
check(server.includes("db.user.findUnique"), "lookup User database tetap");
check(server.includes('@account.invalid'), "penolakan @account.invalid tetap");
check(server.includes("hasStudentConsentAccess"), "cek persetujuan murid tetap");
check(server.includes("needsFounderTotp"), "cek TOTP founder tetap");
check(server.includes("AUTH_CLAIMS_VERIFY_FAILED"), "kegagalan cookie tetap dicatat");
check(server.includes("getClaims(token)"), "sessionAuthId juga menerima Bearer");

console.log(`\nPASS ${passed} pemeriksaan Bearer JWT`);
