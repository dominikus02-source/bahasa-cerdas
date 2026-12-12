/**
 * Empat jenis soal: kunci, nilai kuis, dan Main Bersama.
 * Tanpa basis data. Menjodohkan dinilai utuh (semua pasangan), bukan per pasangan.
 */
import { adaptQuestion } from "../src/main-bersama/adapters/bank-soal/adapt-question";
import { computeCorrectness } from "../src/main-bersama/domain/rules/answer-rules";
import { dariImporBerkas } from "../lib/soal/import-adapter";
import { dariJawabanAiSoal, keBadanAiSoal } from "../lib/soal/nara-adapter";
import { pilihanKelas } from "../lib/kelas/nomor";
import { nilaiJawaban, periksaKunci, sajianMurid, simpanIsian } from "../lib/soal/jenis";
import { siapkanSoal } from "../lib/soal/siapkan";
import { tinjauSiap, tinjauSoal } from "../lib/soal/tinjau";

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

console.log("\n1. Pilihan ganda");
{
  const soal = { type: "PILIHAN_GANDA", text: "Pilih baku.", options: ["Apotek", "Apotik"], correctAnswer: "0" };
  ok(tinjauSoal(soal).valid, "kunci indeks sah");
  ok(!periksaKunci({ ...soal, options: ["", ""] }).ok, "opsi kosong ditolak");
  ok(!periksaKunci({ ...soal, options: ["sama", " sama "] }).ok, "opsi ganda (setelah trim) ditolak");
  ok(periksaKunci({ ...soal, options: ["Sama", "sama"] }).ok, "opsi beda huruf kapital boleh (soal ejaan)");
  ok(periksaKunci({ ...soal, options: ["di rumah", "dirumah", "di-rumah", "Di Rumah"] }).ok, "opsi ejaan beda spasi/tanda hubung boleh");
  const ejaan = siapkanSoal({ ...soal, options: ["Bahasa Indonesia", "bahasa Indonesia"], explanation: "" }, "7", "guru", "MANUAL");
  ok(ejaan.ok, "opsi ejaan beda kapital bisa disimpan");
  const ganda = siapkanSoal({ ...soal, options: ["fana", "abadi", "fana "], explanation: "" }, "7", "guru", "MANUAL");
  ok(!ganda.ok, "opsi persis sama tetap ditolak saat simpan");
  const simpan = siapkanSoal({ ...soal, explanation: "" }, "7", "guru", "MANUAL");
  ok(simpan.ok && simpan.data.correctAnswer === "0", "tersimpan sebagai indeks");
  ok(nilaiJawaban(soal, { answerIndex: 0 }) === true, "jawaban benar");
  ok(nilaiJawaban(soal, { answerIndex: 1 }) === false, "jawaban salah");
}

console.log("\n2. Benar-salah");
{
  const soal = { type: "BENAR_SALAH", text: "Titik mengakhiri berita.", options: ["Benar", "Salah"], correctAnswer: "0" };
  ok(tinjauSoal(soal).valid, "kunci Benar sah");
  ok(!periksaKunci({ ...soal, correctAnswer: "" }).ok, "tanpa kunci ditolak");
  ok(nilaiJawaban(soal, { answerIndex: 0 }), "Benar dinilai benar");
  ok(!nilaiJawaban(soal, { answerIndex: 1 }), "Salah dinilai salah");
}

console.log("\n3. Isian singkat");
{
  const kunci = simpanIsian(["Cantik", "Elok"]);
  const soal = { type: "ISIAN_SINGKAT", text: "Sinonim indah.", options: [] as string[], correctAnswer: kunci };
  ok(tinjauSoal(soal).valid, "dua jawaban diterima");
  ok(!periksaKunci({ ...soal, correctAnswer: simpanIsian(["Ya", " ya "]) }).ok, "jawaban sama ditolak");
  ok(nilaiJawaban(soal, { answerText: "  CANTIK  " }), "huruf dan spasi diabaikan");
  ok(!nilaiJawaban(soal, { answerText: "jelek" }), "jawaban lain salah");
  const simpan = siapkanSoal({ ...soal, explanation: "" }, "7", "guru", "MANUAL");
  ok(simpan.ok && simpan.data.options.length === 0, "kunci tidak disimpan di opsi");
  const sajian = sajianMurid(soal);
  ok(!JSON.stringify(sajian).includes("Cantik"), "murid tidak melihat kunci isian");
}

console.log("\n4. Menjodohkan, nilai utuh");
{
  const soal = {
    type: "MENJODOHKAN",
    text: "Jodohkan.",
    options: ["Sinonim", "Antonim"],
    correctAnswer: simpanIsian(["Sama", "Lawan"]),
  };
  ok(tinjauSoal(soal).valid, "pasangan seimbang sah");
  const kurang = periksaKunci({ ...soal, options: ["Sinonim"] });
  const kosong = periksaKunci({ ...soal, options: ["Sinonim", ""] });
  const ganda = periksaKunci({ ...soal, correctAnswer: simpanIsian(["Sama", "Sama"]) });
  ok(!kurang.ok && kurang.alasan === "Minimal dua pasangan.", "kurang dari dua pasangan ditolak");
  ok(!kosong.ok && kosong.alasan === "Isi kedua sisi pasangan.", "sisi kosong ditolak");
  ok(!ganda.ok && ganda.alasan === "Sisi kanan tidak boleh sama.", "kanan ganda ditolak");
  ok(nilaiJawaban(soal, { answerText: JSON.stringify(["Sama", "Lawan"]) }), "semua pasangan benar");
  ok(!nilaiJawaban(soal, { answerText: JSON.stringify(["Lawan", "Sama"]) }), "satu pasangan salah membuat seluruh soal salah");
  const sajian = sajianMurid({ id: "jd", ...soal });
  ok(sajian.kanan.length === 2 && sajian.options.join("|") === "Sinonim|Antonim", "kiri tetap, kanan ada");
  ok(sajian.kanan.join("|") !== "Sama|Lawan", "urutan kanan bukan urutan kunci");
  const main = adaptQuestion({ sourceQuestionId: "jd", type: "MENJODOHKAN", prompt: soal.text, options: soal.options, correctAnswer: soal.correctAnswer });
  ok(!main.ok && main.reason.includes("Menjodohkan"), "Main Bersama menolak menjodohkan dengan alasan jelas");
}

console.log("\n5. Alur simpan lalu nilai, dan Main Bersama untuk jenis yang didukung");
{
  const paket = [
    { type: "PILIHAN_GANDA" as const, text: "Baku?", options: ["Apotek", "Apotik"], correctAnswer: "0", explanation: "" },
    { type: "BENAR_SALAH" as const, text: "Titik.", options: ["Benar", "Salah"], correctAnswer: "1", explanation: "" },
    { type: "ISIAN_SINGKAT" as const, text: "Sinonim.", options: [], correctAnswer: simpanIsian(["cantik"]), explanation: "" },
  ];
  ok(tinjauSiap(paket.map((item, index) => ({ ...item, clientId: String(index) }))), "paket siap disimpan");
  const tersimpan = paket.map((item) => siapkanSoal(item, "VII", "guru", "MANUAL"));
  ok(tersimpan.every((item) => item.ok && item.data.kelas === "VII"), "kelas romawi ikut tersimpan apa adanya di helper simpan");
  const isian = adaptQuestion({
    sourceQuestionId: "is",
    type: "ISIAN_SINGKAT",
    prompt: "Sinonim indah",
    options: [],
    correctAnswer: simpanIsian(["Cantik", "Elok"]),
  });
  ok(isian.ok && computeCorrectness(isian.question, "  elok "), "Main Bersama menerima salah satu jawaban isian");
  ok(isian.ok && !computeCorrectness(isian.question, "buruk"), "jawaban isian yang salah tetap salah");
}

console.log("\n6. NARA, impor, dan pemilih kelas");
{
  ok(keBadanAiSoal({ materi: "Puisi", kelas: "8", jenis: "ISIAN_SINGKAT", jumlah: 3 }).type === "ISIAN", "NARA isian memakai jenis yang sudah ada");
  ok(keBadanAiSoal({ materi: "Puisi", kelas: "8", jenis: "MENJODOHKAN", jumlah: 3 }).topic.includes("kiri | kanan"), "NARA menjodohkan diminta berpasangan");
  const nara = dariJawabanAiSoal({
    soal: [{ text: "Jodoh.", options: ["Sinonim | Sama", "Antonim | Lawan"], correctAnswer: "0", explanation: "" }],
  }, "MENJODOHKAN");
  ok(nara.soal[0]?.type === "MENJODOHKAN" && tinjauSoal(nara.soal[0]).valid, "pasangan NARA terbaca");
  const berkas = dariImporBerkas({
    questions: [{ type: "MENJODOHKAN", prompt: "Jodoh.", pairs: [{ left: "A", right: "1" }, { left: "B", right: "2" }] }],
  });
  ok(berkas.soal[0]?.type === "MENJODOHKAN" && tinjauSoal(berkas.soal[0]).valid, "impor pasangan terbaca");
  ok(pilihanKelas(["VII", "7", "VIII", "8"]).join(",") === "7,8", "VII dan 7 tidak ganda");
}

console.log(`\nHasil: ${pass} lulus, ${fail} gagal`);
if (fail > 0) process.exit(1);
process.exit(0);
