import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { parseSerialBatch, bukaCsvBatch } from "../lib/buku/serial-batch";
import { ambilPaketSerial, buatBatchSerial, daftarBatchSerial } from "../lib/buku/serial-store";

async function main() {
  // Isolated CI database is disposable. Refuse every other connection.
  if (process.env.DATABASE_URL !== "postgresql://bc_ci:bc_ci@127.0.0.1:5432/bc_serial_ci" || process.env.DATABASE_URL_POOLED) {
    throw new Error("Jalankan hanya dengan basis data uji bc_serial_ci di loopback.");
  }
  const key = Buffer.alloc(32, 12);
  const req = parseSerialBatch({ requestId: randomUUID(), kodeBuku: "TERANG-K04-UMUM", judul: "Terang Kata Kelas IV",
    edisi: "Umum", jumlah: 10, manfaat: "PREMIUM_1_BULAN" })!;
  const [first, second] = await Promise.all([buatBatchSerial("aktor-uji", req, key), buatBatchSerial("aktor-uji", req, key)]);
  assert.ok(first);
  assert.equal(first.id, second?.id);
  assert.equal(await buatBatchSerial("aktor-uji", { ...req, manfaat: "BUKU_SAJA" }, key), null);
  const other = await buatBatchSerial("aktor-uji", { ...req, requestId: randomUUID(),
    kodeBuku: "CAKRAWALA-K12-KK", judul: "Cakrawala Kata Kelas XII", edisi: "Khusus (KK)", manfaat: "BUKU_SAJA", jumlah: 10000 }, key);
  assert.ok(other && other.id !== first.id && other.manfaat === "BUKU_SAJA");
  const rows = await daftarBatchSerial();
  assert.equal(rows.length, 2);
  assert.ok(rows.every(row => !("encrypted_csv" in row) && !("serial" in row)));
  const counts = await db.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total FROM bc_book_serial.code`;
  assert.equal(counts[0].total, 10010);
  const csv = bukaCsvBatch(first.id, (await ambilPaketSerial(first.id))!, key);
  assert.equal(csv.trim().split("\r\n").length, 11);
  assert.equal(await ambilPaketSerial(randomUUID()), null);
  console.log("LULUS: PostgreSQL terisolasi, dua permintaan serentak satu batch, dua manfaat, 10.010 serial dan CSV cocok.");
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
