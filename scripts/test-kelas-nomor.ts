/**
 * Kelas 1–12: Romawi dan angka Arab adalah kelas yang sama.
 * Tanpa basis data.
 */
import fs from "node:fs";
import { bentukKelas, kelasTersimpan, labelKelas, nomorKelas, pilihanKelas } from "../lib/kelas/nomor";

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

console.log("\n1. Romawi dan angka menjadi nomor yang sama");
{
  ok(nomorKelas("VII") === 7, "VII = 7");
  ok(nomorKelas("7") === 7, "7 = 7");
  ok(nomorKelas("vii") === 7, "vii = 7");
  ok(nomorKelas("Kelas VII") === 7, "awalan Kelas diabaikan");
  ok(nomorKelas("XII") === 12, "XII = 12");
  ok(nomorKelas("12") === 12, "12 = 12");
  ok(nomorKelas("I") === 1, "I = 1");
  ok(nomorKelas("SMA") === null, "bukan kelas 1–12 tetap null");
  ok(nomorKelas("7A") === null, "7A bukan nomor kelas");
}

console.log("\n2. Label dan simpanan angka Arab");
{
  ok(labelKelas("VIII") === "Kelas 8", "label Kelas 8");
  ok(labelKelas("8") === "Kelas 8", "angka juga Kelas 8");
  ok(kelasTersimpan("IX") === "9", "simpanan IX menjadi 9");
  ok(kelasTersimpan("9") === "9", "simpanan 9 tetap 9");
  ok(kelasTersimpan("SMA") === "SMA", "nilai lain tidak diubah");
}

console.log("\n3. Tidak ada ganda, urut naik");
{
  ok(
    pilihanKelas(["VII", "7", "viii", "VIII", "1", "I"]).join(",") === "1,7,8",
    "VII dan 7 hanya sekali, urut",
  );
  ok(pilihanKelas([]).join(",") === "1,2,3,4,5,6,7,8,9,10,11,12", "daftar kosong = Kelas 1 sampai 12");
}

console.log("\n4. Saringan mencocokkan kedua bentuk");
{
  const bentuk = bentukKelas("7");
  ok(bentuk.includes("7") && bentuk.includes("VII"), "7 menemukan VII");
  ok(bentukKelas("XII").includes("12") && bentukKelas("XII").includes("XII"), "XII menemukan 12");
  ok(!bentukKelas("7").includes("8"), "7 tidak menarik kelas 8");
}

console.log("\n5. Pemilih di Buat Soal tidak menggabungkan nilai mentah");
{
  const buat = fs.readFileSync("components/guru/buat-soal/LangkahBuat.tsx", "utf8");
  const app = fs.readFileSync("components/guru/buat-soal/BuatSoalApp.tsx", "utf8");
  ok(buat.includes("KODE_KELAS") && buat.includes("labelKelas"), "tombol bertuliskan Kelas N");
  ok(!app.includes("KELAS_DASAR"), "daftar 1–12 tidak digabung dengan nilai kelas mentah");
  ok(app.includes("kelasTersimpan"), "nilai dari kelas guru dinormalisasi sebelum dipilih");
}

console.log(`\nHasil: ${pass} lulus, ${fail} gagal`);
if (fail > 0) process.exit(1);
process.exit(0);
