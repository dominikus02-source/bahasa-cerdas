/**
 * Gerbang sesi uji: mati di produksi dan di basis data non-lokal.
 */
import { e2eEmailDiizinkan, e2eLocalEnabled, readE2eSession } from "../lib/auth/e2e-local";

const asli = {
  NODE_ENV: process.env.NODE_ENV,
  E2E_LOCAL_AUTH: process.env.E2E_LOCAL_AUTH,
  E2E_LOCAL_AUTH_SECRET: process.env.E2E_LOCAL_AUTH_SECRET,
  DATABASE_URL: process.env.DATABASE_URL,
};

function set(nilai: Record<string, string | undefined>) {
  for (const [kunci, isi] of Object.entries(nilai)) {
    if (isi === undefined) delete process.env[kunci];
    else process.env[kunci] = isi;
  }
}

let gagal = 0;
function ok(syarat: boolean, nama: string) {
  if (syarat) console.log(`  PASS ${nama}`);
  else {
    gagal += 1;
    console.log(`  FAIL ${nama}`);
  }
}

const lokal = "postgresql://e2e:rahasia@127.0.0.1:5432/bahasacerdas_e2e";
const rahasia = "rahasia-uji-lokal-panjang-sekali";

set({ NODE_ENV: "development", E2E_LOCAL_AUTH: "1", E2E_LOCAL_AUTH_SECRET: rahasia, DATABASE_URL: lokal });
ok(e2eLocalEnabled(), "lokal + flag mengizinkan");

set({ NODE_ENV: "production" });
ok(!e2eLocalEnabled(), "produksi selalu ditolak");
ok(readE2eSession("apa.saja") === null, "cookie di produksi diabaikan");

set({ NODE_ENV: "development", DATABASE_URL: "postgresql://user:pw@db.example.com:5432/prod" });
ok(!e2eLocalEnabled(), "host selain localhost ditolak");

set({ DATABASE_URL: lokal, E2E_LOCAL_AUTH: undefined });
ok(!e2eLocalEnabled(), "tanpa flag ditolak");

ok(e2eEmailDiizinkan("guru.e2e@e2e.bahasacerdas.local"), "email uji diterima");
ok(!e2eEmailDiizinkan("guru@demo.com"), "email lain ditolak");

set(asli);
console.log(gagal === 0 ? "\nGerbang lulus" : `\n${gagal} gagal`);
if (gagal > 0) process.exit(1);
