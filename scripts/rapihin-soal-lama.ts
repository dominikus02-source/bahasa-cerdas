/**
 * Rapihin soal lama: rencana perbaikan deterministik untuk baris Soal bermasalah.
 *
 * BACA SAJA secara bawaan. Tanpa flag apa pun skrip ini tidak menyentuh basis data.
 *
 *   # Uji kering dari ekspor JSON (hasil SELECT read-only), tanpa koneksi DB:
 *   npx tsx scripts/rapihin-soal-lama.ts --from-json ekspor.json
 *
 *   # Uji kering langsung dari basis data (hanya SELECT):
 *   SOAL_RAPIHIN=1 npx tsx scripts/rapihin-soal-lama.ts
 *
 *   # Menulis HANYA setelah CEO menyetujui, dan hanya grup yang disebut:
 *   SOAL_RAPIHIN=1 SOAL_RAPIHIN_EXECUTE=SAYA-SETUJU \
 *     npx tsx scripts/rapihin-soal-lama.ts --execute --grup=G2,G3
 *
 * Grup:
 *   G2  ISIAN_SINGKAT bank lama: kunci "0" + satu opsi berisi jawaban
 *       → options = [], correctAnswer = JSON [jawaban]  (format isian baru)
 *   G3  type "ISIAN" (nama lama) → "ISIAN_SINGKAT"
 *   G4  2 soal impor ADH yang opsinya dibuang saat impor
 *       → options dikembalikan dari data/question-bank/aksi-hari-ini-batch-001.json,
 *         type ISIAN_SINGKAT → PILIHAN_GANDA
 *   G6  pilihan ganda ambigu (kunci "3", opsi pertama juga "3")
 *       → opsi pertama "3" → "Baris ke-3" (kunci "3" tetap = indeks 3 = "4")
 *
 * Tidak disentuh (butuh keputusan manusia): ESSAY (10), isian manual guru (1).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export type SoalRow = {
  id: string;
  kodeSoal: string | null;
  type: string;
  options: string[];
  correctAnswer: string;
  source: string;
};

export type Grup = "G2" | "G3" | "G4" | "G6";

export type Rencana = {
  id: string;
  grup: Grup;
  dari: { type: string; options: string[]; correctAnswer: string };
  ke: { type: string; options: string[]; correctAnswer: string };
};

const ADH_SUMBER = "data/question-bank/aksi-hari-ini-batch-001.json";
const AMBIGU_ID = "cmv4lxjjd96xfc2aobvcc3r57";

type SumberAdh = { kodeSoal: string; options: string[]; correctAnswer: string };

function bacaSumberAdh(root: string): Map<string, SumberAdh> {
  const isi = JSON.parse(readFileSync(resolve(root, ADH_SUMBER), "utf8")) as { questions: SumberAdh[] };
  return new Map(isi.questions.map((q) => [q.kodeSoal, q]));
}

function sama(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

export function rencanakan(rows: readonly SoalRow[], root = process.cwd()): Rencana[] {
  const adh = bacaSumberAdh(root);
  const rencana: Rencana[] = [];
  for (const row of rows) {
    const dari = { type: row.type, options: [...row.options], correctAnswer: row.correctAnswer };

    // G2: isian bank lama menyimpan jawaban sebagai satu-satunya opsi, kunci "0".
    if (
      row.type === "ISIAN_SINGKAT" &&
      row.source === "MASTER_BANK_RETIRED" &&
      row.correctAnswer.trim() === "0" &&
      row.options.length === 1 &&
      row.options[0].trim().length > 0
    ) {
      rencana.push({
        id: row.id,
        grup: "G2",
        dari,
        ke: { type: row.type, options: [], correctAnswer: JSON.stringify([row.options[0].trim()]) },
      });
      continue;
    }

    // G3: nama jenis lama "ISIAN" → "ISIAN_SINGKAT" (kunci teks dibiarkan apa adanya).
    if (row.type === "ISIAN") {
      rencana.push({ id: row.id, grup: "G3", dari, ke: { ...dari, type: "ISIAN_SINGKAT" } });
      continue;
    }

    // G4: impor ADH berlabel isian tetapi berkunci indeks; opsi hilang saat impor.
    if (
      row.type === "ISIAN_SINGKAT" &&
      row.source === "IMPORT" &&
      row.options.length === 0 &&
      row.kodeSoal &&
      adh.has(row.kodeSoal)
    ) {
      const sumber = adh.get(row.kodeSoal)!;
      const indeks = Number(row.correctAnswer.trim());
      if (
        sumber.options.length >= 2 &&
        /^\d+$/.test(row.correctAnswer.trim()) &&
        indeks < sumber.options.length &&
        sumber.correctAnswer.trim() === row.correctAnswer.trim()
      ) {
        rencana.push({
          id: row.id,
          grup: "G4",
          dari,
          ke: { type: "PILIHAN_GANDA", options: [...sumber.options], correctAnswer: row.correctAnswer.trim() },
        });
      }
      continue;
    }

    // G6: kunci "3" bentrok dengan teks opsi pertama "3". Kunci yang dimaksud indeks 3 ("4"),
    // terbukti dari snapshot Main Bersama (correctOptionId "d"). Ubah teks opsi, bukan kunci.
    if (
      row.id === AMBIGU_ID &&
      row.type === "PILIHAN_GANDA" &&
      row.correctAnswer.trim() === "3" &&
      sama(row.options, ["3", "1", "semua jawaban benar", "4"])
    ) {
      rencana.push({
        id: row.id,
        grup: "G6",
        dari,
        ke: { ...dari, options: ["Baris ke-3", "1", "semua jawaban benar", "4"] },
      });
    }
  }
  return rencana;
}

function argumen(nama: string): string | null {
  const awalan = `--${nama}=`;
  const cocok = process.argv.find((item) => item.startsWith(awalan));
  if (cocok) return cocok.slice(awalan.length);
  const posisi = process.argv.indexOf(`--${nama}`);
  const berikut = posisi >= 0 ? process.argv[posisi + 1] : undefined;
  return berikut && !berikut.startsWith("--") ? berikut : null;
}

async function bacaDariDb(): Promise<{ rows: SoalRow[]; tulis: (r: Rencana) => Promise<number>; tutup: () => Promise<void> }> {
  const { db } = await import("../lib/db");
  const rows = await db.soal.findMany({
    select: { id: true, kodeSoal: true, type: true, options: true, correctAnswer: true, source: true },
  });
  return {
    rows,
    tulis: async (r) => {
      // Syarat "dari" mencegah menimpa baris yang sudah berubah sejak uji kering.
      const hasil = await db.soal.updateMany({
        where: { id: r.id, type: r.dari.type, options: { equals: r.dari.options }, correctAnswer: r.dari.correctAnswer },
        data: { type: r.ke.type, options: r.ke.options, correctAnswer: r.ke.correctAnswer },
      });
      return hasil.count;
    },
    tutup: () => db.$disconnect(),
  };
}

async function main() {
  const execute = process.argv.includes("--execute");
  const dariJson = argumen("from-json");
  const grupDiminta = (argumen("grup") ?? "").split(",").map((g) => g.trim()).filter(Boolean) as Grup[];

  if (!dariJson && process.env.SOAL_RAPIHIN !== "1") {
    console.log("Rapihin soal lama tidak dijalankan. Pakai --from-json <ekspor> atau set SOAL_RAPIHIN=1 untuk uji kering.");
    return;
  }
  if (execute && dariJson) {
    console.error("--execute tidak bisa dipakai bersama --from-json.");
    process.exit(1);
  }
  if (execute && process.env.SOAL_RAPIHIN_EXECUTE !== "SAYA-SETUJU") {
    console.error("Penulisan ditolak. Set SOAL_RAPIHIN_EXECUTE=SAYA-SETUJU setelah CEO menyetujui.");
    process.exit(1);
  }
  if (execute && grupDiminta.length === 0) {
    console.error("Sebutkan grup yang ditulis, mis. --grup=G3.");
    process.exit(1);
  }

  let rows: SoalRow[];
  let tulis: ((r: Rencana) => Promise<number>) | null = null;
  let tutup: () => Promise<void> = async () => {};
  if (dariJson) {
    rows = JSON.parse(readFileSync(dariJson, "utf8")) as SoalRow[];
  } else {
    const sumber = await bacaDariDb();
    rows = sumber.rows;
    tulis = sumber.tulis;
    tutup = sumber.tutup;
  }

  const rencana = rencanakan(rows);
  const hitung: Record<string, number> = {};
  for (const r of rencana) hitung[r.grup] = (hitung[r.grup] ?? 0) + 1;
  const ringkas = (r: Rencana) => ({
    id: r.id,
    grup: r.grup,
    dari: { type: r.dari.type, options: r.dari.options, correctAnswer: r.dari.correctAnswer.slice(0, 60) },
    ke: { type: r.ke.type, options: r.ke.options, correctAnswer: r.ke.correctAnswer.slice(0, 60) },
  });
  const contoh: Record<string, unknown[]> = {};
  for (const r of rencana) {
    (contoh[r.grup] ??= []);
    if (contoh[r.grup].length < 3) contoh[r.grup].push(ringkas(r));
  }
  console.log(JSON.stringify({ mode: execute ? "execute" : "dry-run", totalSoal: rows.length, rencanaPerGrup: hitung, contoh }, null, 2));

  if (!execute) {
    console.log("Uji kering selesai. Tidak ada baris yang ditulis.");
    await tutup();
    return;
  }

  let tertulis = 0;
  const dipilih = rencana.filter((r) => grupDiminta.includes(r.grup));
  for (const r of dipilih) tertulis += await tulis!(r);
  console.log(`Ditulis: ${tertulis} dari ${dipilih.length} kandidat (grup ${grupDiminta.join(",")}).`);
  await tutup();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Gagal");
  process.exit(1);
});

