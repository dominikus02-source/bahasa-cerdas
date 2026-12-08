import assert from "node:assert/strict";
import { cariPptPilot, statusPptPilot } from "../lib/buku/pilot-ppt";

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
