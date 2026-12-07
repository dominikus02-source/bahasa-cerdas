/**
 * Normalisasi satu kali: Soal.correctAnswer teks opsi → indeks kanonik.
 *
 * JANGAN dijalankan ke basis data nyata tanpa persetujuan CEO.
 * Skrip ini tidak tersambung ke basis data kecuali dua variabel lingkungan
 * disetel sengaja. `--execute` tanpa persetujuan hanya mencetak rencana.
 *
 *   SOAL_KEY_NORMALIZE=1 npx tsx scripts/normalize-soal-answer-keys.ts
 *   SOAL_KEY_NORMALIZE=1 SOAL_KEY_NORMALIZE_EXECUTE=SAYA-SETUJU \
 *     npx tsx scripts/normalize-soal-answer-keys.ts --execute
 *
 * Baris ambigu atau tidak sah tidak ditulis. Opsi kosong dilewati.
 */
import { normalizeAnswerKey } from "../lib/soal/answer-key";

type Row = { id: string; options: string[]; correctAnswer: string };

type Bucket = "sudah" | "diubah" | "ambigu" | "tidak-sah" | "tanpa-opsi";

function kelompok(row: Row): { bucket: Bucket; canonical?: string; code?: string } {
  if (!row.options || row.options.length === 0) return { bucket: "tanpa-opsi" };
  const resolved = normalizeAnswerKey(row.options, row.correctAnswer);
  if (!resolved.ok) {
    return {
      bucket: resolved.code === "AMBIGUOUS" ? "ambigu" : "tidak-sah",
      code: resolved.code,
    };
  }
  if (resolved.canonical === row.correctAnswer.trim()) return { bucket: "sudah" };
  return { bucket: "diubah", canonical: resolved.canonical };
}

async function main() {
  const execute = process.argv.includes("--execute");
  if (process.env.SOAL_KEY_NORMALIZE !== "1") {
    console.log("Normalisasi kunci soal tidak dijalankan.");
    console.log("Skrip ini tidak membaca basis data. Butuh persetujuan CEO sebelum dipakai.");
    console.log("Set SOAL_KEY_NORMALIZE=1 hanya untuk uji kering yang disetujui.");
    process.exit(0);
  }
  if (execute && process.env.SOAL_KEY_NORMALIZE_EXECUTE !== "SAYA-SETUJU") {
    console.error("Penulisan ditolak. Set SOAL_KEY_NORMALIZE_EXECUTE=SAYA-SETUJU setelah CEO menyetujui.");
    process.exit(1);
  }

  const { db } = await import("../lib/db");
  const rows = await db.soal.findMany({
    select: { id: true, options: true, correctAnswer: true },
  });

  const hitung: Record<Bucket, number> = {
    sudah: 0,
    diubah: 0,
    ambigu: 0,
    "tidak-sah": 0,
    "tanpa-opsi": 0,
  };
  const ubah: { id: string; dari: string; ke: string }[] = [];
  const tunda: { id: string; kunci: string; code?: string }[] = [];

  for (const row of rows) {
    const hasil = kelompok(row);
    hitung[hasil.bucket] += 1;
    if (hasil.bucket === "diubah" && hasil.canonical) {
      ubah.push({ id: row.id, dari: row.correctAnswer, ke: hasil.canonical });
    }
    if (hasil.bucket === "ambigu" || hasil.bucket === "tidak-sah") {
      tunda.push({ id: row.id, kunci: row.correctAnswer, code: hasil.code });
    }
  }

  console.log(JSON.stringify({ mode: execute ? "execute" : "dry-run", total: rows.length, hitung, contohUbah: ubah.slice(0, 20), tunda: tunda.slice(0, 20) }, null, 2));

  if (!execute) {
    console.log("Uji kering selesai. Tidak ada baris yang ditulis.");
    await db.$disconnect();
    process.exit(0);
  }

  let tertulis = 0;
  for (const item of ubah) {
    const hasil = await db.soal.updateMany({
      where: { id: item.id, correctAnswer: item.dari },
      data: { correctAnswer: item.ke },
    });
    tertulis += hasil.count;
  }
  console.log(`Ditulis: ${tertulis} dari ${ubah.length} kandidat. Ambigu dan tidak sah tidak diubah.`);
  await db.$disconnect();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Gagal");
  process.exit(1);
});
