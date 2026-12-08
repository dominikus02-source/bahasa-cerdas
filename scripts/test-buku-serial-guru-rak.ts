import { bentangBuku, sasaranBalik } from "../lib/buku/balik-halaman";
import assert from "node:assert/strict";
import { bukuGuruAktif, bukuGuruHref, halamanBukuGuruSrc, kelompokRakGuru, nomorHalamanBuku } from "../lib/buku/guru-rak";

const umum = "TERANG-KATA-4-UMUM";
const khusus = "TERANG-KATA-4-KK";
const punya = [khusus, "JELAJAH-KATA-7-UMUM", "CAKRAWALA-KATA-12-KK", umum, "TERANG-KATA-1-UMUM", umum, "TERANG-K04-UMUM"];
const rak = kelompokRakGuru("GURU", punya);
assert.deepEqual(rak.map(({ jenjang, buku }) => [jenjang, buku.map(b => b.kodeBuku)]),
  [["SD", ["TERANG-KATA-1-UMUM", umum, khusus]], ["SMP", ["JELAJAH-KATA-7-UMUM"]], ["SMA", ["CAKRAWALA-KATA-12-KK"]]]);
assert.equal(bukuGuruAktif("GURU", [umum], umum)?.kodeBuku, umum);
assert.equal(bukuGuruAktif("GURU", [umum], khusus), null);
assert.equal(bukuGuruAktif("MURID", [umum], umum), null);
assert.equal(bukuGuruAktif("ADMIN", [umum], umum), null);
assert.equal(bukuGuruAktif("GURU", [], umum), null);
assert.deepEqual(kelompokRakGuru("MURID", punya), []);
assert.equal(halamanBukuGuruSrc(umum, 18), `/api/guru/buku-hibrida/${umum}/18`);
assert.equal(bukuGuruHref(khusus), `/guru/materi-ajar/buku/${khusus}`);
for (const n of ["0", "061", "-1", "601", "1e2", "", [], undefined]) assert.equal(nomorHalamanBuku(n), null);
assert.equal(nomorHalamanBuku("1"), 1);
assert.equal(nomorHalamanBuku("600"), 600);
console.log("LULUS: rak hanya milik guru, edisi terpisah, halaman divalidasi.");

assert.deepEqual(bentangBuku(1, 6, true), [1]);
assert.deepEqual(bentangBuku(3, 6, true), [2, 3]);
assert.deepEqual(bentangBuku(6, 6, true), [6]);
assert.deepEqual(bentangBuku(5, 5, true), [4, 5]);
assert.deepEqual(bentangBuku(3, 6, false), [3]);
assert.equal(sasaranBalik(3, 6, true, 1), 4);
assert.equal(sasaranBalik(3, 6, true, -1), 1);
assert.equal(sasaranBalik(6, 6, true, 1), null);
assert.equal(sasaranBalik(1, 6, false, -1), null);
assert.equal(sasaranBalik(1, 6, false, 1), 2);
assert.equal(sasaranBalik(3, 6, false, 1), 4);
console.log("LULUS: flipbook sampul, bentang, batas halaman, dan navigasi seluler.");
