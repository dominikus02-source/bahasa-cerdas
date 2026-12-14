/**
 * Aturan mulai simulasi: pratinjau tidak membuat sesi, jam mulai di Mulai,
 * sesi berjalan mempertahankan expiresAt, kartu memakai angka paket itu sendiri.
 */
import fs from "fs";
import path from "path";
import { kartuDariPaket, mulaiBaru, resumeGate, snapshotPunyaSoal } from "../lib/kompetensi/mulai-simulasi";

const root = path.join(__dirname, "..");
let gagal = 0;
function ok(nama: string, syarat: boolean, detail = "") {
  if (syarat) console.log(`  OK  ${nama}`);
  else {
    gagal++;
    console.log(`  GAGAL  ${nama} ${detail}`);
  }
}

const sekarang = new Date("2026-12-10T10:00:00Z");
const lama = new Date("2026-12-10T11:00:00Z");

ok("belum ada sesi", resumeGate(null, sekarang) === "none");
ok(
  "sesi berjalan memakai jam lama",
  resumeGate({ status: "IN_PROGRESS", expiresAt: lama }, sekarang) === "replay"
);
ok(
  "jam habis bukan replay",
  resumeGate({ status: "IN_PROGRESS", expiresAt: new Date("2026-12-10T09:00:00Z") }, sekarang) === "expired"
);
ok(
  "selesai tidak membuat jam baru di pratinjau",
  resumeGate({ status: "COMPLETED", expiresAt: lama }, sekarang) === "completed"
);

const kartu = kartuDariPaket(
  [
    { id: "a", type: "TKA_SMP", title: "Latihan TKA SMP", duration: 60, totalQuestions: 30, createdAt: new Date("2026-12-02") },
    { id: "b", type: "TKA_SMP", title: "Latihan singkat", duration: 35, totalQuestions: 10, createdAt: new Date("2026-12-01") },
  ],
  { SMP: { id: "tka-smp", label: "TKA Kelas 9", track: "SMP" } },
  () => "SMP"
);
ok("dua paket tetap dua kartu", kartu.length === 2);
ok("kartu pertama 30 soal 60 menit", kartu[0].questionCount === 30 && kartu[0].duration === 60 && kartu[0].paketId === "a");
ok("kartu kedua tidak menjumlahkan", kartu[1].questionCount === 10 && kartu[1].duration === 35);
ok("id kanonik hanya pada paket pertama", kartu[0].id === "tka-smp" && kartu[1].id !== "tka-smp");
ok("paket tanpa soal tidak masuk daftar", kartuDariPaket(
  [{ id: "z", type: "TKA_SD", title: "Kosong", duration: 60, totalQuestions: 0, createdAt: new Date() }],
  { SD: { id: "tka-sd", label: "TKA Kelas 6", track: "SD" } },
  () => "SD"
).length === 0);
ok("snapshot kosong bukan sesi yang bisa dilanjutkan", snapshotPunyaSoal([{ questions: [] }]) === false);
ok("snapshot berisi soal bisa dilanjutkan", snapshotPunyaSoal([{ questions: [{ id: "q" }] }]) === true);
ok("sesi habis ditawarkan mulai baru", mulaiBaru("expired") && mulaiBaru("completed") && !mulaiBaru("replay"));

const route = fs.readFileSync(path.join(root, "app/api/kompetensi/[paketId]/route.ts"), "utf8");
const previewAt = route.indexOf('searchParams.get("preview") === "1"');
const createAt = route.indexOf("testSession.createMany");
ok("pratinjau ada sebelum sesi dibuat", previewAt > 0 && createAt > previewAt);
ok("pratinjau mengembalikan tanpa expiresAt baru", route.includes("preview: true") && route.includes("resumeGate"));
ok("replay tidak menulis expiresAt baru", route.includes('gate === "replay"') && route.includes("expiresAt tidak diubah"));
ok("snapshot kosong tidak diputar ulang", route.includes("snapshotPunyaSoal"));
const kosong = route.indexOf("if (totalQuestions === 0)");
const simpan = route.indexOf("clientSections: rawSectionResults");
ok("soal kosong tidak disimpan sebagai snapshot", kosong > 0 && simpan > kosong);

const halaman = fs.readFileSync(path.join(root, "app/(dashboard)/kompetisi/[paketId]/page.tsx"), "utf8");
ok("halaman memuat pratinjau", halaman.includes("?preview=1"));
ok("mulai memanggil sesi setelah petunjuk", halaman.includes("mulaiSesi"));
ok("sesi habis tidak langsung dibuka", !halaman.includes("if (sesi?.expired)"));
ok("kirim otomatis hanya bila ada soal", halaman.includes("adaSoal"));

const cache = fs.readFileSync(path.join(root, "lib/competition-cache.ts"), "utf8");
ok("pramuat tidak memulai jam", cache.includes("?preview=1") && !cache.includes("fetch(`/api/kompetensi/${paketId}`);"));

const tka = fs.readFileSync(path.join(root, "app/(dashboard)/murid/simulasi/tka/client.tsx"), "utf8");
const ukbi = fs.readFileSync(path.join(root, "app/(dashboard)/murid/simulasi/ukbi/client.tsx"), "utf8");
ok("kartu TKA memakai judul paket", tka.includes("packageTitle"));
ok("kartu UKBI tidak lewat device-check", ukbi.includes("packageTitle") && !ukbi.includes("device-check"));

console.log(gagal === 0 ? "\nSEMUA LULUS" : `\n${gagal} GAGAL`);
process.exit(gagal === 0 ? 0 : 1);
