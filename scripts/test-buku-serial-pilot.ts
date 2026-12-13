import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { BUKU_PILOT, satuBulanWib } from "../lib/buku/pilot-data";
import { parseSerialBatch, bukaCsvBatch } from "../lib/buku/serial-batch";
import { ambilPaketSerial, buatBatchSerial } from "../lib/buku/serial-store";
import { bukuPilotSaya, klaimPilot, kodeBukuPilotAktif, rilisPilot } from "../lib/buku/pilot-store";

import { ringkasanAktivasiBuku, ringkasanAktivasiPilot } from "../lib/buku/pilot-report";

async function main() {
  if (process.env.DATABASE_URL !== "postgresql://bc_ci:bc_ci@127.0.0.1:5432/bc_serial_ci" || process.env.DATABASE_URL_POOLED) {
    throw new Error("Gunakan hanya basis data uji loopback.");
  }
  assert.equal(satuBulanWib(new Date("2027-01-31T06:00:00Z")).toISOString(), "2027-02-28T06:00:00.000Z");
  assert.equal(satuBulanWib(new Date("2028-01-30T20:00:00Z")).toISOString(), "2028-02-28T20:00:00.000Z");
  const key = Buffer.alloc(32, 34);
  const input = (manfaat: string) => parseSerialBatch({ ...BUKU_PILOT, manfaat, requestId: randomUUID() })!;
  const batch = (await buatBatchSerial("pilot-admin", input("PREMIUM_1_BULAN"), key, true))!;
  const csv = bukaCsvBatch(batch.id, (await ambilPaketSerial(batch.id, true))!, key);
  const codes = csv.trim().split("\r\n").slice(1).map(s => s.split(",")[2]);
  assert.equal(codes.length, 10);
  assert.equal(await ambilPaketSerial(batch.id), null);
  assert.equal(await klaimPilot("si-a", codes[0]), null);
  assert.deepEqual((await ringkasanAktivasiPilot()).find(row => row.kodeBuku === BUKU_PILOT.kodeBuku),
    { kodeBuku: BUKU_PILOT.kodeBuku, dibuat: 10, siap: 0, aktif: 0, batal: 0 });
  assert.equal(await rilisPilot(batch.id, [11]), "INVALID");
  assert.equal(await rilisPilot(batch.id, [10]), "OK");
  assert.equal(await rilisPilot(batch.id, []), "RELEASED");
  assert.equal(await klaimPilot("si-a", codes[9]), null);
  assert.equal(await klaimPilot("uji-edisi-salah", codes[0], undefined, "TERANG-KATA-4-KK"), null);
  assert.equal((await bukuPilotSaya("uji-edisi-salah")).length, 0);
  // The same code remains claimable in the right edition after trying the wrong screen.
  assert.equal(await klaimPilot("uji-edisi-salah", codes[8], undefined, "TERANG-KATA-4-KK"), null);
  const benar = await klaimPilot("uji-edisi-benar", codes[8], undefined, BUKU_PILOT.kodeBuku);
  assert.equal(benar?.kodeBuku, BUKU_PILOT.kodeBuku);
  const paidUntil = new Date(Date.now() + 200 * 86400000);
  const race = await Promise.all([klaimPilot("si-a", codes[0], paidUntil), klaimPilot("si-b", codes[0], paidUntil)]);
  assert.equal(race.filter(Boolean).length, 1);
  const winner = race[0] ? "si-a" : "si-b";
  const kept = race.find(Boolean)!;
  assert.equal(kept.bonusFrom?.toISOString(), paidUntil.toISOString());
  assert.equal(kept.bonusUntil?.toISOString(), satuBulanWib(paidUntil).toISOString());
  assert.deepEqual(await klaimPilot(winner, codes[0], new Date()), kept);
  const next = await klaimPilot(winner, codes[1], paidUntil);
  assert.equal(next?.bonusFrom?.toISOString(), kept.bonusUntil?.toISOString());
  assert.equal((await bukuPilotSaya(winner)).length, 2);
  const free = (await buatBatchSerial("pilot-admin", input("BUKU_SAJA"), key, true))!;
  const freeCsv = bukaCsvBatch(free.id, (await ambilPaketSerial(free.id, true))!, key);
  assert.equal(await rilisPilot(free.id, []), "OK");
  const freeClaim = await klaimPilot(winner, freeCsv.trim().split("\r\n")[1].split(",")[2]);
  assert.ok(freeClaim);
  assert.equal(freeClaim.bonusUntil, null);
  const nonPilot = (await buatBatchSerial("pilot-admin", input("PREMIUM_1_BULAN"), key))!;
  assert.equal(await ambilPaketSerial(nonPilot.id, true), null);
  assert.equal(await rilisPilot(nonPilot.id, []), "MISSING");
  assert.deepEqual((await ringkasanAktivasiPilot()).find(row => row.kodeBuku === BUKU_PILOT.kodeBuku),
    { kodeBuku: BUKU_PILOT.kodeBuku, dibuat: 20, siap: 15, aktif: 4, batal: 1 });
  assert.deepEqual((await ringkasanAktivasiBuku("produksi")).find(row => row.kodeBuku === BUKU_PILOT.kodeBuku),
    { kodeBuku: BUKU_PILOT.kodeBuku, dibuat: 10, siap: 0, aktif: 0, batal: 0 });
  console.log("LULUS: laporan direksi menghitung klaim sah sekali, bukan kode yang dicetak atau dibatalkan.");
  const skuGuru = [
    ["TERANG-KATA-1-UMUM", "Umum"],
    ["TERANG-KATA-3-KK", "Khusus (KK)"],
    ["TERANG-KATA-4-UMUM", "Umum"],
    ["JELAJAH-KATA-7-KK", "Khusus (KK)"],
    ["CAKRAWALA-KATA-12-UMUM", "Umum"],
  ] as const;
  const guru = "fixture-guru-lima-buku";
  const satuNomor = async (kodeBuku: string, edisi: string) => {
    const data = parseSerialBatch({ kodeBuku, edisi, jumlah: 10, judul: kodeBuku,
      manfaat: "BUKU_SAJA", requestId: randomUUID() });
    assert.ok(data);
    const paket = await buatBatchSerial("pilot-admin", data, key, true);
    assert.ok(paket);
    const bytes = await ambilPaketSerial(paket.id, true);
    assert.ok(bytes);
    const kode = bukaCsvBatch(paket.id, bytes, key).trim().split("\r\n")[1].split(",")[2];
    assert.equal(await rilisPilot(paket.id, []), "OK");
    return kode;
  };
  assert.deepEqual(await kodeBukuPilotAktif(guru), []);
  for (const [i, [sku, edisi]] of skuGuru.entries()) {
    const kode = await satuNomor(sku, edisi);
    assert.equal((await klaimPilot(guru, kode, undefined, sku))?.kodeBuku, sku);
    assert.equal((await klaimPilot(guru, kode, undefined, sku))?.kodeBuku, sku);
    assert.equal((await bukuPilotSaya(guru)).length, i + 1);
  }
  const lima = new Set(skuGuru.map(([sku]) => sku));
  assert.deepEqual(new Set(await kodeBukuPilotAktif(guru)), lima);
  assert.deepEqual(await kodeBukuPilotAktif("fixture-guru-lain"), []);
  const kk = "TERANG-KATA-4-KK";
  const kodeKk = await satuNomor(kk, "Khusus (KK)");
  assert.equal(await klaimPilot(guru, kodeKk, undefined, "TERANG-KATA-4-UMUM"), null);
  assert.deepEqual(new Set(await kodeBukuPilotAktif(guru)), lima);
  assert.equal((await klaimPilot(guru, kodeKk, undefined, kk))?.kodeBuku, kk);
  assert.deepEqual(new Set(await kodeBukuPilotAktif(guru)), new Set([...lima, kk]));
  console.log("LULUS: lima SKU tersimpan tanpa duplikasi; KK menambah akses tanpa menghapus Umum.");
  console.log("LULUS: pilot 10 label, rilis, label rusak ditolak, klaim serentak tunggal, opsi manfaat dan perpanjangan simulasi.");
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
