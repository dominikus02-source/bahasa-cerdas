/**
 * Soal ARSIP tidak boleh muncul di bank soal guru, paket, atau pool RPG.
 * Uji statis: setiap kueri yang membuka soal non-MASTER_BANK wajib menyaring SUMBER_ARSIP.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SUMBER_ARSIP, soalDiarsipkan } from "../lib/soal/arsip";

let fail = 0;
function ok(cond: boolean, name: string) {
  console.log(`  ${cond ? "PASS" : "FAIL"} ${name}`);
  if (!cond) fail += 1;
}
const baca = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

ok(SUMBER_ARSIP === "ARSIP", "penanda arsip");
ok(soalDiarsipkan({ source: "ARSIP" }) && !soalDiarsipkan({ source: "MANUAL" }), "soalDiarsipkan");

const guruSoal = baca("app/api/guru/soal/route.ts");
ok(/uploaderId: dbUser\.id, source: \{ not: SUMBER_ARSIP \} \}/.test(guruSoal), "daftar soal guru menyaring arsip");
ok(guruSoal.includes("source !== SUMBER_ARSIP"), "filter ?source=ARSIP tidak membuka arsip");

for (const p of ["app/api/guru/soal-set/[id]/questions/route.ts", "app/api/guru/soal-set/route.ts"]) {
  const isi = baca(p);
  const count = (isi.match(/uploaderId: dbUser\.id, source: \{ not: SUMBER_ARSIP \}/g) ?? []).length;
  ok(count >= 2, `${p}: arsip tidak bisa masuk paket`);
}
ok(baca("app/api/rpg/pool/route.ts").includes('notIn: ["MASTER_BANK", "MASTER_BANK_RETIRED", SUMBER_ARSIP]'), "pool RPG menyaring arsip");
ok(baca("lib/game/rpg/server-state.ts").includes('notIn: ["MASTER_BANK", SUMBER_ARSIP]'), "tantangan RPG menyaring arsip");

console.log(`\nHasil: ${fail === 0 ? "semua lulus" : `${fail} gagal`}`);
if (fail > 0) process.exit(1);
