/**
 * Kunci jawaban soal: indeks kanonik, teks lama, dan penolakan di luar opsi.
 * Tanpa basis data.
 */
import fs from "node:fs";
import {
  answerMatchesKey,
  correctOptionIndex,
  guardChoiceKey,
  normalizeAnswerKey,
} from "../lib/soal/answer-key";

let pass = 0;
let fail = 0;

function ok(cond: boolean, name: string) {
  if (cond) {
    pass += 1;
    console.log(`  PASS ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL ${name}`);
  }
}

const opsi = ["Kalimat efektif", "Kalimat rancu", "Kalimat majemuk", "Kalimat tunggal"];

function indeks(options: readonly string[], raw: unknown): number | null {
  const hasil = normalizeAnswerKey(options, raw);
  return hasil.ok ? hasil.index : null;
}

function kode(options: readonly string[], raw: unknown): string | null {
  const hasil = normalizeAnswerKey(options, raw);
  return hasil.ok ? null : hasil.code;
}

console.log("\n1. Indeks kanonik");
{
  const hasil = normalizeAnswerKey(opsi, "2");
  ok(hasil.ok && hasil.canonical === "2" && hasil.index === 2, "string indeks 2");
  const angka = normalizeAnswerKey(opsi, 0);
  ok(angka.ok && angka.canonical === "0", "angka 0 menjadi indeks 0");
  ok(answerMatchesKey(opsi, "2", 2), "murid yang memilih indeks 2 dinilai benar");
  ok(!answerMatchesKey(opsi, "2", 1), "indeks lain tetap salah");
}

console.log("\n2. Teks opsi lama (bug editor)");
{
  const hasil = normalizeAnswerKey(opsi, "Kalimat rancu");
  ok(hasil.ok && hasil.canonical === "1" && hasil.index === 1, "teks opsi menjadi indeks 1");
  ok(answerMatchesKey(opsi, "Kalimat rancu", 1), "murid benar tidak tertandai salah");
  ok(!answerMatchesKey(opsi, "Kalimat rancu", 0), "teks kunci tidak cocok dengan indeks 0");
  ok(correctOptionIndex(opsi, "Kalimat rancu") === 1, "tampilan hasil memakai indeks, bukan indexOf yang -1");
}

console.log("\n3. Huruf dan benar/salah");
{
  ok(indeks(opsi, "C") === 2, "huruf C = indeks 2");
  const bs = ["Benar", "Salah"];
  ok(indeks(bs, "Salah") === 1, "teks Salah");
  ok(indeks(bs, "0") === 0, "indeks Benar");
}

console.log("\n4. API menolak kunci di luar pilihan");
{
  const luar = guardChoiceKey(opsi, "9");
  ok(!luar.ok && luar.status === 400 && luar.error === "Kunci jawaban di luar pilihan.", "indeks 9 ditolak");
  const asing = guardChoiceKey(opsi, "bukan opsi");
  ok(!asing.ok && asing.error === "Kunci jawaban di luar pilihan.", "teks asing ditolak");
  const kosong = guardChoiceKey(opsi, "  ");
  ok(!kosong.ok && kosong.error === "Pilih kunci jawaban.", "kunci kosong ditolak");
  const lengkap = guardChoiceKey(["  Benar ", "Salah"], "Benar");
  ok(lengkap.ok && lengkap.canonical === "0", "spasi dipotong lalu diterima");
  const kurang = guardChoiceKey(["Hanya satu", ""], "Hanya satu");
  ok(!kurang.ok && kurang.error === "Lengkapi pilihan jawaban.", "opsi kosong ditolak");
  const esai = guardChoiceKey([], "jawaban bebas");
  ok(esai.ok && esai.canonical === "jawaban bebas", "tanpa opsi menyimpan teks");
}

console.log("\n5. Ambigu: indeks dan teks menunjuk opsi berbeda");
{
  ok(kode(["nol", "0", "dua"], "0") === "AMBIGUOUS", "0 sebagai indeks 0 dan teks di indeks 1");
  ok(indeks(["0", "satu"], "0") === 0, "indeks dan teks yang sama diterima");
  ok(kode(["sama", "sama"], "sama") === "AMBIGUOUS", "teks ganda ditolak");
  ok(correctOptionIndex(["nol", "0"], "0") === -1, "ambigu tidak dipilih diam-diam");
}

console.log("\n6. Sumber penilaian dan tulis API memakai helper");
{
  const nilai = fs.readFileSync("app/api/murid/quiz/[id]/route.ts", "utf8");
  const hasil = fs.readFileSync("app/api/murid/quiz/submission/[id]/route.ts", "utf8");
  const tulis = fs.readFileSync("app/api/guru/soal/route.ts", "utf8");
  ok(nilai.includes("answerMatchesKey"), "penilaian memakai answerMatchesKey");
  ok(!nilai.includes('String(answer.answerIndex) === String(soal.correctAnswer)'), "perbandingan indeks mentah dihapus");
  ok(nilai.includes("options: true"), "penilaian memuat opsi untuk menormalisasi teks lama");
  ok(hasil.includes("correctOptionIndex("), "hasil murid memakai helper");
  ok(!hasil.includes("soal.options.indexOf(soal.correctAnswer)"), "indexOf teks tidak lagi dipakai");
  ok(hasil.includes("isPostSubmit"), "kunci tetap hanya setelah dikirim");
  ok(tulis.includes("guardChoiceKey"), "API tulis memakai gerbang kunci");
  ok(tulis.includes("status: 400") || tulis.includes("status: guard.status"), "kunci liar ditolak");
}

console.log(`\nHasil: ${pass} lulus, ${fail} gagal`);
if (fail > 0) process.exit(1);
process.exit(0);
