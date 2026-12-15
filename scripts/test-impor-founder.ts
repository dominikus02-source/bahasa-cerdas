/**
 * Pelindung impor bank soal founder: soal yang sudah dirapikan di produksi tidak boleh kembali rusak
 * bila impor dijalankan ulang atau pada basis data baru.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AWALAN_KODE_FOUNDER, ambilTeksOpsi, cekBarisImpor } from "../lib/soal/impor-founder";

let fail = 0;
function ok(cond: boolean, name: string) {
  if (!cond) {
    fail += 1;
    console.log(`  FAIL ${name}`);
  }
}
const baca = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

// 1. Opsi terakhir sebuah bagian tidak boleh membawa judul bagian berikutnya.
const blok = ["A. sahih  ", "B. mutakhir  ", "C. invalid  ", "D. akurat", "", "---", "", "### BAGIAN II: TINGKAT SEDANG (MOTS) - SOAL 16 SAMPAI 35", ""];
ok(ambilTeksOpsi(blok, 3, blok.length) === "akurat", "opsi D berhenti sebelum '---' dan judul");
ok(ambilTeksOpsi(blok, 0, 1) === "sahih", "opsi A biasa");
ok(ambilTeksOpsi(["B) Opsi dua baris", "   lanjutan kalimat"], 0, 2) === "Opsi dua baris lanjutan kalimat", "opsi bersambung antarbaris tetap utuh");
ok(ambilTeksOpsi(["D. akurat", "## Judul"], 0, 2) === "akurat", "judul markdown level 2 ikut dipotong");
ok(ambilTeksOpsi(["D. kata--kata -- bukan batas"], 0, 1) === "kata--kata -- bukan batas", "tanda hubung ganda di dalam kalimat tidak dipotong");

// 2. cekBarisImpor
const dasar = { kodeSoal: "X", type: "PILIHAN_GANDA", options: ["a", "b", "c", "d"], correctAnswer: "1" };
ok(cekBarisImpor(dasar).length === 0, "baris normal lolos");
ok(cekBarisImpor({ ...dasar, options: ["a", "b", "c", "d ---"] }).includes("OPSI_BERISI_JUDUL_BAGIAN"), "akhiran --- ditolak");
ok(cekBarisImpor({ ...dasar, options: ["a", "b", "c", "d ### BAGIAN II"] }).includes("OPSI_BERISI_JUDUL_BAGIAN"), "judul ### ditolak");
ok(cekBarisImpor({ ...dasar, options: ["a", "b", "b", "d"] }).includes("OPSI_KEMBAR"), "opsi kembar ditolak");
ok(cekBarisImpor({ ...dasar, options: ["a", "", "c", "d"] }).includes("OPSI_KOSONG"), "opsi kosong ditolak");
ok(cekBarisImpor({ ...dasar, correctAnswer: "4" }).includes("KUNCI_DI_LUAR_OPSI"), "kunci di luar opsi ditolak");
const bs = { kodeSoal: "Y", type: "BENAR_SALAH", options: ["Benar", "Salah"], correctAnswer: "0" };
ok(cekBarisImpor(bs).length === 0, "Benar-Salah baku lolos");
ok(cekBarisImpor({ ...bs, options: ["Salah", "Benar"] }).includes("BENAR_SALAH_HARUS_BENAR_LALU_SALAH"), "Salah-Benar ditolak");

// 3. Manifest GB3/GB4 lolos semua pemeriksaan dan Benar-Salah berurutan baku.
for (const g of ["gb3", "gb4"]) {
  const rows = JSON.parse(baca(`data/founder-bank-${g}/manifest.json`)) as { kodeSoal: string; type: string; options: string[]; correctAnswer: string }[];
  const buruk = rows.filter((r) => cekBarisImpor(r).length > 0);
  ok(buruk.length === 0, `${g}: semua ${rows.length} baris lolos (gagal: ${buruk.slice(0, 3).map((r) => r.kodeSoal).join(",")})`);
  ok(rows.filter((r) => r.type === "BENAR_SALAH").every((r) => r.options[0] === "Benar" && r.options[1] === "Salah"), `${g}: Benar-Salah berurutan baku`);
}
ok(baca("scripts/import-founder-gb3.ts").includes("cekBarisImpor(r)") && baca("scripts/import-founder-gb4.ts").includes("cekBarisImpor(r)"), "loadManifest GB3/GB4 memakai cekBarisImpor");

// 4. Impor GB2: tidak boleh mempensiunkan GB3/GB4, urutan file tetap, opsi lewat ambilTeksOpsi.
const gb2 = baca("scripts/import-founder-bank.ts");
ok(AWALAN_KODE_FOUNDER.join(",") === "BC-GB2-,BC-GB3-,BC-GB4-", "tiga awalan founder terdaftar");
ok(!/where: \{ source: "MASTER_BANK", kodeSoal: \{ not: \{ startsWith: KODE_PREFIX \} \} \}/.test(gb2), "retire tidak lagi hanya mengecualikan GB2");
ok((gb2.match(/where: BUKAN_FOUNDER_AKTIF/g) ?? []).length === 2, "hitung dan retire memakai syarat yang sama");
ok(gb2.includes("AWALAN_KODE_FOUNDER.map"), "syarat mengecualikan semua awalan founder");
ok(gb2.includes("ambilTeksOpsi(blockLines"), "parser opsi memakai ambilTeksOpsi");
ok(/\.filter\(\(f\) => f\.endsWith\("\.md"\)\)\s*\.sort\(/.test(gb2), "daftar file md diurutkan (kode stabil lintas OS)");

// 5. Impor tidak pernah menimpa isi baris yang sudah ada: perbaikan produksi (opsi bersih, isi soal isian) tidak bisa dibatalkan impor ulang.
for (const f of ["scripts/import-founder-gb3.ts", "scripts/import-founder-gb4.ts"]) {
  ok(!/soal\.(update|updateMany|upsert|delete|deleteMany)\(/.test(baca(f)), `${f}: tidak ada update/upsert/delete`);
}
ok((gb2.match(/soal\.(update|upsert|delete|deleteMany)\(/g) ?? []).length === 0 && (gb2.match(/soal\.updateMany\(/g) ?? []).length === 1, "impor GB2 hanya punya satu updateMany (pensiun soal lama)");
ok(gb2.includes("skipDuplicates: true") && baca("scripts/import-founder-gb3.ts").includes("skipDuplicates: true"), "createMany memakai skipDuplicates");

if (fail > 0) {
  console.log(`${fail} pengecekan gagal`);
  process.exit(1);
}
console.log("test-impor-founder: semua lulus");
