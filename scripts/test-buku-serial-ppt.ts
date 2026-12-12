import assert from "node:assert/strict";
import { cariPptPilot, kelompokBukuAktif, statusPptPilot } from "../lib/buku/pilot-ppt";

const umum = cariPptPilot("kelas-4-umum-bab-01");
const kk = cariPptPilot("kelas-4-kk-bab-01");
assert.ok(umum && kk);
assert.notEqual(umum.kodeBuku, kk.kodeBuku);
for (const id of ["constructor", "__proto__", "kelas-4-umum-bab-02", "../kelas-4-umum-bab-01"]) {
  assert.equal(cariPptPilot(id), null);
}
assert.equal(statusPptPilot("GURU", [], umum.kodeBuku), "butuh-kode");
assert.equal(statusPptPilot("GURU", [umum.kodeBuku], umum.kodeBuku), "aktif");
assert.equal(statusPptPilot("GURU", [kk.kodeBuku], umum.kodeBuku), "butuh-kode");
assert.equal(statusPptPilot("GURU", [kk.kodeBuku], kk.kodeBuku), "aktif");
for (const role of ["MURID", "ADMIN", "UMUM"]) {
  assert.equal(statusPptPilot(role, [umum.kodeBuku], umum.kodeBuku), "khusus-guru");
}
console.log("PASS: PPT sesuai peran guru dan kode edisi yang aktif.");

const aktif = [
  { kodeBuku: "CAKRAWALA-KATA-12-UMUM", judul: "Cakrawala Kata Kelas 12", edisi: "Umum", label: 1 },
  { kodeBuku: "TERANG-KATA-4-KK", judul: "Terang Kata Kelas 4", edisi: "Khusus (KK)", label: 1 },
  { kodeBuku: "JELAJAH-KATA-7-UMUM", judul: "Jelajah Kata Kelas 7", edisi: "Umum", label: 1 },
  { kodeBuku: "TERANG-KATA-4-UMUM", judul: "Terang Kata Kelas 4", edisi: "Umum", label: 2 },
  { kodeBuku: "TERANG-KATA-1-UMUM", judul: "Terang Kata Kelas 1", edisi: "Umum", label: 1 },
  { kodeBuku: "TERANG-KATA-4-UMUM", judul: "Terang Kata Kelas 4", edisi: "Umum", label: 1 },
];
const rak = kelompokBukuAktif(aktif);
assert.deepEqual(rak.map(x => x.buku.kodeBuku), [aktif[4], aktif[1], aktif[3], aktif[2], aktif[0]].map(x=>x.kodeBuku));
assert.deepEqual(rak[2].aktivasi.map(x => x.label), [2, 1]);
assert.equal(kelompokBukuAktif([]).length, 0);
console.log("PASS: lima judul/edisi dalam satu rak, riwayat label tidak hilang.");
