import { canonBatchBuku, DAFTAR_EDISI_BUKU } from "../lib/buku/book-editions.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { buatPaketBatch, bukaCsvBatch, parseSerialBatch, serialDigest, serialKey } from "../lib/buku/serial-batch.ts";

const key = serialKey("53".repeat(32))!;
assert.equal(serialKey("short"), null);
const draft = { requestId: randomUUID(), kodeBuku: "terang-k04-umum", judul: "Terang Kata Kelas IV", edisi: "Umum", jumlah: 10_000, manfaat: "PREMIUM_1_BULAN" };
assert.equal(parseSerialBatch({ ...draft, jumlah: 1.2 }), null);
assert.equal(parseSerialBatch({ ...draft, jumlah: 10_001 }), null);
assert.equal(parseSerialBatch({ ...draft, manfaat: "SELAMANYA" }), null);
assert.equal(parseSerialBatch({ ...draft, judul: "Baris\nbaru" }), null);
assert.equal(parseSerialBatch({ ...draft, kodeBuku: "=BUKU" }), null);
const parsed = parseSerialBatch(draft)!;
assert.equal(parsed.kodeBuku, "TERANG-K04-UMUM");
const pack = buatPaketBatch(parsed, key);
const csv = bukaCsvBatch(pack.id, pack.encryptedCsv, key);
assert.equal(csv.split("\r\n")[0], "batch_id,no_label,kode_aktivasi");
const rows = csv.trimEnd().split("\r\n").slice(1).map(s => s.split(","));
assert.equal(rows.length, 10_000);
const codes = rows.map(x => x[2]);
assert.equal(new Set(codes).size, rows.length);
rows.forEach(([id, label, code], i) => {
  assert.equal(id, pack.id);
  assert.equal(label, String(i + 1).padStart(5, "0"));
  assert.match(code, /^(?:[0-9A-HJKMNP-TV-Z]{4}-){3}[0-9A-HJKMNP-TV-Z]{4}$/);
  assert.equal(serialDigest(code.toLowerCase()), pack.serial[i].digest);
});
assert.equal(pack.encryptedCsv.includes(Buffer.from(codes[0])), false);
assert.throws(() => bukaCsvBatch(randomUUID(), pack.encryptedCsv, key));
assert.throws(() => bukaCsvBatch(pack.id, pack.encryptedCsv, serialKey("54".repeat(32))!));
const corrupt = Buffer.from(pack.encryptedCsv);
corrupt[corrupt.length - 1] ^= 1;
assert.throws(() => bukaCsvBatch(pack.id, corrupt, key));
assert.equal(parseSerialBatch({ ...draft, manfaat: "BUKU_SAJA" })?.manfaat, "BUKU_SAJA");
console.log("LULUS: 10.000 serial unik, label dan digest CSV cocok, kedua manfaat valid, integritas enkripsi terjaga.");

const base = { requestId: randomUUID(), jumlah: 10, manfaat: "BUKU_SAJA" };
assert.equal(DAFTAR_EDISI_BUKU.length, 24);
assert.equal(new Set(DAFTAR_EDISI_BUKU.map(b => b.kodeBuku)).size, 24);
for (const buku of DAFTAR_EDISI_BUKU) {
  const parsed = parseSerialBatch(canonBatchBuku({ ...base, kodeBuku: buku.kodeBuku }));
  assert.equal(parsed?.judul, buku.judul);
  assert.equal(parsed?.edisi, buku.edisi);
}
assert.equal(canonBatchBuku({ ...base, kodeBuku: "TERANG-K04-UMUM" }), null);
assert.equal(canonBatchBuku({ ...base, kodeBuku: "TERANG-KATA-4-UMUM", edisi: "Khusus (KK)" }), null);
assert.equal(canonBatchBuku({ ...base, kodeBuku: "TERANG-KATA-4-KK", judul: "Judul salah" }), null);
console.log("LULUS: 24 identitas edisi cocok; alias lama dan label silang ditolak.");
