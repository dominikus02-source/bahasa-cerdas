/**
 * CSP connect-src harus mengizinkan origin auth dari env (https + wss),
 * termasuk host staging self-hosted, tanpa bergantung pada satu hostname.
 *
 * Jalankan: npm run test:csp-auth-origins
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { supabaseCspConnectOrigins } from "../lib/csp-auth-origins";

const ROOT = join(__dirname, "..");
let passed = 0;
let failed = 0;

function check(label: string, cond: boolean) {
  if (cond) {
    passed++;
    console.log(`  ✅ ${label}`);
  } else {
    failed++;
    console.log(`  ❌ ${label}`);
  }
}

console.log("\nCSP auth origins\n");

check(
  "staging auth URL → https + wss",
  JSON.stringify(supabaseCspConnectOrigins(["https://auth-staging.bahasacerdas.com"])) ===
    JSON.stringify(["https://auth-staging.bahasacerdas.com", "wss://auth-staging.bahasacerdas.com"]),
);

check(
  "produksi self-hosted → https + wss",
  JSON.stringify(supabaseCspConnectOrigins(["https://supabase.bahasacerdas.com/"])) ===
    JSON.stringify(["https://supabase.bahasacerdas.com", "wss://supabase.bahasacerdas.com"]),
);

check(
  "cloud supabase.co tetap menghasilkan origin eksplisit",
  supabaseCspConnectOrigins(["https://placeholder.supabase.co"]).includes("https://placeholder.supabase.co") &&
    supabaseCspConnectOrigins(["https://placeholder.supabase.co"]).includes("wss://placeholder.supabase.co"),
);

check(
  "URL lokal http → http + ws",
  JSON.stringify(supabaseCspConnectOrigins(["http://127.0.0.1:54321"])) ===
    JSON.stringify(["http://127.0.0.1:54321", "ws://127.0.0.1:54321"]),
);

check(
  "AUTH_URL terpisah ikut diizinkan tanpa duplikat",
  JSON.stringify(
    supabaseCspConnectOrigins([
      "https://auth-staging.bahasacerdas.com",
      "https://auth-staging.bahasacerdas.com/",
      "https://storage-staging.bahasacerdas.com",
    ]),
  ) ===
    JSON.stringify([
      "https://auth-staging.bahasacerdas.com",
      "wss://auth-staging.bahasacerdas.com",
      "https://storage-staging.bahasacerdas.com",
      "wss://storage-staging.bahasacerdas.com",
    ]),
);

check("URL kosong / invalid diabaikan", supabaseCspConnectOrigins(["", "bukan-url", "javascript:alert(1)", null, undefined]).length === 0);

check(
  "wss:// ditolak (auth URL harus http/https)",
  supabaseCspConnectOrigins(["wss://auth-staging.bahasacerdas.com"]).length === 0,
);

const middleware = readFileSync(join(ROOT, "middleware.ts"), "utf8");
check("middleware memakai supabaseCspConnectOrigins di connect-src", middleware.includes("...supabaseCspConnectOrigins()"));
check("middleware tetap mengizinkan host produksi yang sudah ada", middleware.includes("https://supabase.bahasacerdas.com"));
check("img-src tidak diubah oleh helper auth", !/"img-src":[^\n]*supabaseCspConnectOrigins/.test(middleware));
check("frame-src tidak diubah oleh helper auth", !/"frame-src":[^\n]*supabaseCspConnectOrigins/.test(middleware));

console.log(`\n${passed} lulus, ${failed} gagal\n`);
if (failed > 0) process.exit(1);
