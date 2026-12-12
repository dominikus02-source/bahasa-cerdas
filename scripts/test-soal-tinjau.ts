/**
 * Tinjau & simpan: ringkasan, bendera kunci, dan adaptor yang tidak mengubah NARA.
 * Tanpa basis data.
 */
import fs from "node:fs";
import { dariImporBerkas } from "../lib/soal/import-adapter";
import { dariJawabanAiSoal, keBadanAiSoal } from "../lib/soal/nara-adapter";
import { siapkanSoal } from "../lib/soal/siapkan";
import { ringkasSoal, tampilanMurid, tinjauSiap, tinjauSoal, type DrafSoal } from "../lib/soal/tinjau";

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

function draf(sebagian: Partial<DrafSoal> & Pick<DrafSoal, "type" | "correctAnswer">): DrafSoal {
  return {
    clientId: sebagian.clientId ?? "d",
    text: sebagian.text ?? "Manakah kalimat efektif?",
    type: sebagian.type,
    options: sebagian.options ?? (sebagian.type === "BENAR_SALAH" ? ["Benar", "Salah"] : ["Satu", "Dua", "Tiga", "Empat"]),
    correctAnswer: sebagian.correctAnswer,
    explanation: sebagian.explanation ?? "Karena hemat dan jelas.",
  };
}

console.log("\n1. Ringkasan dan bendera");
{
  const soal: DrafSoal[] = [
    ...Array.from({ length: 9 }, (_, index) => draf({ clientId: `p${index}`, type: "PILIHAN_GANDA", correctAnswer: "0" })),
    draf({ clientId: "kosong", type: "PILIHAN_GANDA", correctAnswer: "" }),
    draf({ clientId: "b1", type: "BENAR_SALAH", correctAnswer: "0" }),
    draf({ clientId: "b2", type: "BENAR_SALAH", correctAnswer: "1" }),
  ];
  ok(soal.length === 12, "contoh 12 soal");
  ok(
    ringkasSoal(soal) === "12 soal · 10 pilihan ganda, 2 benar-salah · 1 tanpa kunci",
    "ringkasan persis",
  );
  ok(!tinjauSiap(soal), "Simpan terkunci bila ada soal tanpa kunci");
  ok(tinjauSoal(soal[9]).valid === false, "soal tanpa kunci berbendera");
  ok(tinjauSoal(soal[9]).alasan === "Pilih kunci jawaban.", "alasan kunci kosong");
  const sah = soal.map((item, index) => (index === 9 ? { ...item, correctAnswer: "1" } : item));
  ok(tinjauSiap(sah), "semua sah setelah kunci dipilih");
  ok(!ringkasSoal(sah).includes("tanpa kunci"), "ringkasan bersih bila kunci lengkap");
}

console.log("\n2. Tampilan murid tanpa kunci");
{
  const soal = draf({ type: "PILIHAN_GANDA", correctAnswer: "2", explanation: "Rahasia guru" });
  const tampilan = tampilanMurid(soal);
  const json = JSON.stringify(tampilan);
  ok(!("correctAnswer" in tampilan), "tanpa correctAnswer");
  ok(!json.includes("Rahasia"), "tanpa pembahasan");
  ok(tampilan.options.length === 4, "opsi tetap tampil");
}

console.log("\n3. Adaptor NARA tidak menyimpan dan tidak mengubah route");
{
  const badan = keBadanAiSoal({ materi: "Puisi", kelas: "8", jenis: "BENAR_SALAH", jumlah: 99 });
  ok(badan.saveToDb === false, "draf tidak langsung disimpan");
  ok(badan.count === 30, "jumlah dibatasi 30");
  ok(badan.topic.includes("Benar"), "benar/salah dijelaskan di topik, bukan di mesin NARA");
  ok(!fs.readFileSync("app/api/ai/soal/route.ts", "utf8").includes("keBadanAiSoal"), "route NARA tidak diubah adaptor");
  const hasil = dariJawabanAiSoal(
    { soal: [{ text: "Efektif?", options: ["Benar", "Salah"], correctAnswer: "1", explanation: "Hemat." }] },
    "BENAR_SALAH",
  );
  ok(hasil.soal.length === 1 && hasil.soal[0].type === "BENAR_SALAH", "benar/salah dikenali");
  ok(hasil.soal[0].correctAnswer === "1" && hasil.soal[0].options.join(",") === "Benar,Salah", "kunci tetap indeks");
  ok(dariJawabanAiSoal({ soal: [] }, "PILIHAN_GANDA").peringatan !== null, "kosong diberi pesan");
}

console.log("\n4. Impor berkas dan penolakan simpan");
{
  const impor = dariImporBerkas({
    questions: [
      { type: "PILIHAN_GANDA", prompt: "Pilih baku.", options: ["Apotek", "Apotik"], correctIndex: 0, explanation: "Baku." },
      { type: "ISIAN_SINGKAT", prompt: "Isi.", answerText: "ya" },
    ],
    warnings: [],
  });
  ok(impor.soal.length === 2 && impor.soal[0].correctAnswer === "0", "pilihan ganda terbaca");
  ok(impor.soal[1].type === "ISIAN_SINGKAT" && impor.soal[1].correctAnswer.includes("ya"), "isian singkat terbaca");
  const tolak = siapkanSoal(
    { text: "Pilih.", type: "PILIHAN_GANDA", options: ["A", "B", "C", "D"], correctAnswer: "9", explanation: "" },
    "7",
    "guru",
    "MANUAL",
  );
  ok(!tolak.ok && tolak.error === "Kunci jawaban di luar pilihan.", "simpan menolak kunci di luar opsi");
  const terima = siapkanSoal(
    { text: "Pilih.", type: "PILIHAN_GANDA", options: ["Apotek", "Apotik"], correctAnswer: "Apotek", explanation: "" },
    "7",
    "guru",
    "MANUAL",
  );
  ok(terima.ok && terima.data.correctAnswer === "0", "teks lama disimpan sebagai indeks");
}

console.log("\n5. Salinan UI dan bank pribadi");
{
  const ui = [
    "components/guru/buat-soal/BuatSoalApp.tsx",
    "components/guru/buat-soal/LangkahBuat.tsx",
    "components/guru/buat-soal/LangkahTinjau.tsx",
    "components/guru/buat-soal/LangkahPakai.tsx",
  ].map((file) => fs.readFileSync(file, "utf8")).join("\n");
  for (const kalimat of [
    "Bank soalmu masih kosong",
    "Buat soal pertamamu. Hanya kamu yang bisa melihatnya.",
    "Mulai buat soal",
    "Buat dengan NARA",
    "Unggah berkas",
    "Ketik sendiri",
    "Salin dari bank",
    "Tampilan murid",
    "Kunci jawaban",
    "Kirim ke Kelas",
    "Mainkan di Main Bersama",
    "Bagikan ke Publik",
    "Guru lain hanya bisa menyalin",
  ]) {
    ok(ui.includes(kalimat), `ada salinan: ${kalimat}`);
  }
  const simpan = fs.readFileSync("app/api/guru/soal-set/simpan/route.ts", "utf8");
  ok(simpan.includes("isPublic: false"), "bank baru pribadi");
  ok(!simpan.includes("isPublic: true"), "simpan tidak mempublikasikan");
  const isi = fs.readFileSync("app/api/guru/soal-set/[id]/isi/route.ts", "utf8");
  ok(isi.includes("notIn: dipertahankan"), "soal yang dikeluarkan tidak ikut tersimpan");
}

console.log(`\nHasil: ${pass} lulus, ${fail} gagal`);
if (fail > 0) process.exit(1);
process.exit(0);
