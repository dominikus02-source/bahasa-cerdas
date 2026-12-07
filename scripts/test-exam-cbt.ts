/**
 * Ujian UKBI/TKA: acak kelompok bacaan, kunci setelah opsi diacak,
 * simpan otomatis, waktu habis, dan predikat.
 * Tanpa basis data.
 */
import {
  sampleSectionQuestions,
  passageGroupKey,
} from "../lib/question-bank/session-pool";
import { fisherYatesShuffle, shuffleOptionsForQuestion } from "../lib/question-bank/randomization";
import {
  mergeSavedAnswers,
  remainingSeconds,
  isAttemptExpired,
  buildAutosaveBody,
  sameAnswerSet,
} from "../lib/question-bank/exam-session";
import { ukbiScoringFn, tkaScoringFn } from "../lib/assessment/answer-rows";
import { formatTkaScore, getUKBIPredikat, UKBI_BANDS } from "../lib/assessment/predikat";
import { buildAnswerReview } from "../lib/assessment/review";

let passed = 0;
let failed = 0;
const errors: string[] = [];

function ok(cond: boolean, message: string) {
  if (cond) {
    passed++;
    console.log(`  ok  ${message}`);
  } else {
    failed++;
    errors.push(message);
    console.log(`  GAGAL  ${message}`);
  }
}

console.log("\n── Kelompok bacaan ──");
const passage = "Setiap pagi Rina membantu ibu di halaman rumah sebelum berangkat sekolah dengan tas merah.";
ok(passageGroupKey({ passage }) === passage.replace(/\s+/g, " ").trim(), "bacaan panjang jadi kunci kelompok");
ok(passageGroupKey({ passage: "pendek" }) === null, "bacaan pendek tidak menempel");
ok(passageGroupKey({}) === null, "tanpa bacaan tetap sendiri");

const grouped = [
  { id: "a1", passage },
  { id: "a2", passage },
  { id: "b1", passage: "Teks lain yang cukup panjang untuk dianggap stimulus bacaan resmi simulasi." },
  { id: "s1" },
  { id: "a3", passage },
];
const once = sampleSectionQuestions(grouped, null, "seed-grup");
const twice = sampleSectionQuestions(grouped, null, "seed-grup");
ok(JSON.stringify(once) === JSON.stringify(twice), "benih sama → urutan kelompok sama");
const ids = once.map((q) => q.id);
const aPos = ["a1", "a2", "a3"].map((id) => ids.indexOf(id));
ok(aPos[0] < aPos[1] && aPos[1] < aPos[2] && aPos[1] === aPos[0] + 1, "soal satu bacaan tetap berurutan dan berdempetan");

const singletons = Array.from({ length: 12 }, (_, i) => ({ id: `q${i}` }));
const legacy = fisherYatesShuffle(singletons, "seed-sama").slice(0, 5);
const sampled = sampleSectionQuestions(singletons, 5, "seed-sama");
ok(JSON.stringify(legacy.map((q) => q.id)) === JSON.stringify(sampled.map((q) => q.id)), "butir tanpa bacaan sama dengan acak lama");

console.log("\n── Kunci setelah opsi diacak ──");
const options = [
  { id: "A", text: "praktik" },
  { id: "B", text: "praktis" },
  { id: "C", text: "praktek" },
  { id: "D", text: "pratik" },
];
const shuffled = shuffleOptionsForQuestion(options, "seed-opsi");
const key = options.find((o) => o.id === "A");
const after = shuffled.find((o) => o.id === "A");
ok(!!key && !!after && key.text === after.text, "id A tetap menempel pada teks yang sama");
ok(shuffled.map((o) => o.id).sort().join() === "A,B,C,D", "empat id tetap ada");
const scored = ukbiScoringFn({ id: "q", correctAnswer: "A", difficulty: "EASY", type: "PILIHAN_GANDA", seksi: "MERESPONS_KAIDAH" }, "A");
ok(scored.isCorrect && scored.score === 10, "jawaban id A tetap benar setelah posisi berubah");
const multi = tkaScoringFn({ id: "q", correctAnswer: "A,C", type: "MCMA", weight: 1, kompetensi: "MEMBACA" }, "C,A");
ok(multi.isCorrect, "MCMA mengabaikan urutan id");
ok(sameAnswerSet("0:benar,1:salah", "1:salah,0:benar"), "kategori Benar/Salah setara");

console.log("\n── Simpan dan waktu ──");
const merged = mergeSavedAnswers({ q1: "A", q2: "B" }, { q2: "", q3: "C" });
ok(merged.q1 === "A" && merged.q2 === "B" && merged.q3 === "C", "jawaban klien mengisi yang kosong di server tanpa menghapus");
const now = Date.parse("2026-12-07T04:00:00Z");
ok(remainingSeconds("2026-12-07T04:01:30Z", now) === 90, "sisa waktu dihitung dari expiresAt");
ok(isAttemptExpired("2026-12-07T03:00:00Z", now), "waktu yang lewat kedaluwarsa");
ok(!isAttemptExpired("2026-12-07T05:00:00Z", now), "waktu yang tersisa belum kedaluwarsa");
const body = buildAutosaveBody({ answers: { q1: "A" }, flagged: [0, 1.5, -1], currentSection: 2, currentQuestion: 3 });
ok(JSON.stringify(body.flagged) === "[0]" && body.currentSection === 2, "ragu-ragu hanya indeks bulat dan posisi ikut tersimpan");

console.log("\n── Predikat ──");
ok(getUKBIPredikat(725).predikat === "Istimewa", "725 Istimewa");
ok(getUKBIPredikat(724).predikat === "Sangat Unggul", "724 Sangat Unggul");
ok(getUKBIPredikat(482).predikat === "Madya", "482 Madya");
ok(getUKBIPredikat(251).predikat === "Terbatas" && !getUKBIPredikat(251).belowPublishedScale, "251 masih di tabel");
ok(getUKBIPredikat(250).belowPublishedScale, "di bawah 251 ditandai, tidak dinamai baru");
ok(UKBI_BANDS.length === 7, "tujuh predikat");
ok(formatTkaScore(85.236) === 85.24, "skor TKA dua desimal");
ok(formatTkaScore(140) === 100 && formatTkaScore(-4) === 0, "skor TKA dijepit 0–100");

console.log("\n── Tinjauan ──");
const review = buildAnswerReview(
  [{ id: "q1", text: "Kata baku?", options: [{ id: "A", text: "praktik" }, { id: "B", text: "praktek" }], correctAnswer: "A", seksi: "MERESPONS_KAIDAH" }],
  [{ questionId: "q1", selectedOptionId: "B", isCorrect: false }],
  { q1: "Baku: praktik." },
);
ok(review[0].correct === "A" && review[0].selected === "B" && review[0].explanation === "Baku: praktik.", "tinjauan memuat kunci dan penjelasan setelah selesai");

console.log(`\n${passed} lulus, ${failed} gagal`);
if (failed) {
  errors.forEach((e) => console.log(" - " + e));
  process.exit(1);
}
process.exit(0);
