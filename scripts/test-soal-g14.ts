/**
 * Isi baru soal isian bank lama (G14): setiap soal nyata, kunci tetap menerima kata topik,
 * dan teks tidak membocorkan jawaban. Juga: rencana G14 melewati baris yang sudah berubah.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { nilaiJawaban, periksaKunci, jawabanDiterima } from "../lib/soal/jenis";
import {
  rencanakan,
  BUTUH_TANPA_JAWABAN,
  G15_KODE,
  type SoalRow,
} from "./rapihin-soal-lama";

let fail = 0;
function ok(cond: boolean, name: string) {
  if (!cond) {
    fail += 1;
    console.log(`  FAIL ${name}`);
  }
}
type Entri = {
  kodeSoal: string;
  textLama: string;
  explanationLama: string;
  kunciLama: string;
  text: string;
  explanation: string;
  correctAnswer: string;
};
const sumber = JSON.parse(
  readFileSync(
    join(__dirname, "..", "data/question-bank/audit/g2-isian-baru.json"),
    "utf8",
  ),
) as { soal: Entri[] };
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

ok(sumber.soal.length === 149, "149 entri");
ok(
  new Set(sumber.soal.map((e) => e.kodeSoal)).size === sumber.soal.length,
  "kodeSoal unik",
);
ok(
  new Set(sumber.soal.map((e) => e.text)).size === sumber.soal.length,
  "teks soal unik",
);
ok(BUTUH_TANPA_JAWABAN.has("G14"), "G14 hanya untuk baris tanpa jawaban siswa");

for (const e of sumber.soal) {
  const lama = jawabanDiterima(e.kunciLama);
  const baru = jawabanDiterima(e.correctAnswer);
  ok(
    lama.length === 1 && baru[0] === lama[0],
    `${e.kodeSoal}: kunci kata lama tetap jawaban pertama`,
  );
  ok(
    nilaiJawaban(
      { type: "ISIAN_SINGKAT", options: [], correctAnswer: e.correctAnswer },
      { answerText: ` ${lama[0].toUpperCase()} ` },
    ),
    `${e.kodeSoal}: kata topik diterima`,
  );
  ok(
    !nilaiJawaban(
      { type: "ISIAN_SINGKAT", options: [], correctAnswer: e.correctAnswer },
      { answerText: "salah total" },
    ),
    `${e.kodeSoal}: jawaban salah ditolak`,
  );
  ok(
    periksaKunci({
      type: "ISIAN_SINGKAT",
      text: e.text,
      options: [],
      correctAnswer: e.correctAnswer,
    }).ok,
    `${e.kodeSoal}: periksaKunci ok`,
  );
  ok(e.text.endsWith("...."), `${e.kodeSoal}: teks diakhiri titik-titik isian`);
  ok(
    !/menurut pemahaman anda|konsep penting/i.test(e.text + e.explanation),
    `${e.kodeSoal}: templat lama hilang`,
  );
  ok(e.explanation.trim().length >= 30, `${e.kodeSoal}: penjelasan nyata`);
  for (const jawab of baru) {
    const j = norm(jawab);
    ok(
      !new RegExp(`\\b${j}\\b`).test(norm(e.text)),
      `${e.kodeSoal}: teks tidak membocorkan "${jawab}"`,
    );
  }
}

const baris = (e: Entri, ubah: Partial<SoalRow> = {}): SoalRow => ({
  id: `id-${e.kodeSoal}`,
  kodeSoal: e.kodeSoal,
  type: "ISIAN_SINGKAT",
  options: [],
  correctAnswer: e.kunciLama,
  source: "MASTER_BANK_RETIRED",
  text: e.textLama,
  explanation: e.explanationLama,
  ...ubah,
});
const contoh = sumber.soal[0];
const root = join(__dirname, "..");
const g14 = (rows: SoalRow[]) =>
  rencanakan(rows, root).filter((r) => r.grup === "G14");
ok(g14([baris(contoh)]).length === 1, "baris templat lama masuk G14");
ok(
  g14([baris(contoh, { text: "sudah diubah" })]).length === 0,
  "teks berubah: dilewati",
);
ok(
  g14([baris(contoh, { explanation: "lain" })]).length === 0,
  "penjelasan berubah: dilewati",
);
ok(
  g14([baris(contoh, { correctAnswer: '["lain"]' })]).length === 0,
  "kunci berubah: dilewati",
);
ok(
  g14([baris(contoh, { source: "ARSIP" })]).length === 0,
  "sumber lain: dilewati",
);
const semuaG = (rows: SoalRow[]) => rencanakan(rows, root).filter((r) => r.grup === "G14" || r.grup === "G15");
ok(G15_KODE.size === 16, "16 soal berjawaban masuk G15");
const kodeG15 = sumber.soal.filter((e) => G15_KODE.has(e.kodeSoal));
ok(kodeG15.length === 16, "16 kode G15 ada di data isi baru");
ok(kodeG15.every((e) => semuaG([baris(e)])[0]?.grup === "G15"), "baris G15 direncanakan sebagai G15");
ok(sumber.soal.filter((e) => !G15_KODE.has(e.kodeSoal)).every((e) => semuaG([baris(e)])[0]?.grup === "G14"), "133 sisanya tetap G14");
ok(!BUTUH_TANPA_JAWABAN.has("G15"), "G15 tidak dilewati karena riwayat jawaban");
const rencana = g14([baris(contoh)])[0];
ok(
  rencana.ke.text === contoh.text &&
    rencana.ke.correctAnswer === contoh.correctAnswer &&
    rencana.ke.type === "ISIAN_SINGKAT",
  "isi tujuan benar",
);

if (fail > 0) {
  console.log(`${fail} pengecekan gagal`);
  process.exit(1);
}
console.log("test-soal-g14: semua lulus");
