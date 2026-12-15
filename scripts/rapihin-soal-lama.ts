/**
 * Rapihin soal lama: perbaikan deterministik untuk baris Soal bermasalah.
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
 *     npx tsx scripts/rapihin-soal-lama.ts --execute --grup=G3 --harap=10
 *
 *   --harap=N wajib saat --execute: jumlah kandidat harus sama dengan hasil uji kering.
 *
 * Grup:
 *   G2  ISIAN_SINGKAT bank lama: kunci "0" + satu opsi berisi jawaban
 *       → options = [], correctAnswer = JSON [jawaban]
 *   G3  type "ISIAN" (nama lama) → "ISIAN_SINGKAT"
 *   G4  2 soal impor ADH yang opsinya dibuang saat impor
 *       → options dari data/question-bank/aksi-hari-ini-batch-001.json, type → PILIHAN_GANDA
 *   G6  PG ambigu cmv4lxjjd96xfc2aobvcc3r57: opsi pertama "3" → "Baris ke-3" (kunci "3" = "4")
 *   G8  BENAR_SALAH beropsi ["Salah","Benar"] → ["Benar","Salah"], kunci 0↔1
 *       (pernyataan yang benar tetap benar). Hanya baris tanpa riwayat jawaban/kuis.
 *   G9  BENAR_SALAH yang sebenarnya pilihan ganda (opsi ≠ 2) → type PILIHAN_GANDA, opsi & kunci tetap
 *   G10 ISIAN_SINGKAT berkunci indeks dengan ≥2 opsi (BC-SPOK-0005) → type PILIHAN_GANDA
 *   G11 PG dengan opsi kembar persis (setelah trim): buang salinan berikutnya, kunci diremap.
 *       Hanya baris tanpa riwayat. Beda huruf/spasi/tanda hubung TIDAK disentuh.
 *   G12 Lepas soal ESSAY/isian uraian (perlu tinjauan manusia) dari paket: soalSetId → null.
 *       Soal tidak dihapus.
 *   G13 Arsipkan 11 soal tinjauan manusia: source → "ARSIP" (lib/soal/arsip.ts).
 *       HANYA dijalankan setelah PR kode arsip di-merge dan dirilis; sebelum itu
 *       --execute G13 ditolak kecuali SOAL_ARSIP_SUDAH_RILIS=1.
 *       Sumber asal (AI/MANUAL) tercatat di keluaran uji kering dan backup.
 *   G14 Tulis ulang isi 149 soal isian bank lama yang teksnya templat
 *       ("Jelaskan pengertian X menurut pemahaman Anda.") menjadi soal isian singkat yang nyata,
 *       dengan penjelasan baru dan alias jawaban (data/question-bank/audit/g2-isian-baru.json).
 *       Kunci kata tetap dipertahankan. Baris yang sudah dijawab siswa (QuizAnswer) atau
 *       punya salinan Main DILEWATI agar tampilan percobaan lama tidak berubah. source tidak diubah.
 *   G15 Sama dengan G14 untuk 16 soal yang SUDAH dijawab siswa (disetujui CEO 15 Des 2026).
 *       Hanya teks, penjelasan, dan kunci soal yang diganti; tabel jawaban/percobaan/nilai tidak disentuh.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { periksaKunci } from "../lib/soal/jenis";

export type SoalRow = {
  id: string;
  kodeSoal: string | null;
  type: string;
  options: string[];
  correctAnswer: string;
  source: string;
  text?: string;
  explanation?: string;
  soalSetId?: string | null;
};

export const SEMUA_GRUP = ["G2", "G3", "G4", "G6", "G8", "G9", "G10", "G11", "G12", "G13", "G14", "G15"] as const;
export type Grup = (typeof SEMUA_GRUP)[number];

type Isi = {
  type: string;
  options: string[];
  correctAnswer: string;
  soalSetId?: string | null;
  source?: string;
  text?: string;
  explanation?: string;
};

export type Rencana = { id: string; grup: Grup; dari: Isi; ke: Isi };

const ADH_SUMBER = "data/question-bank/aksi-hari-ini-batch-001.json";
const G14_SUMBER = "data/question-bank/audit/g2-isian-baru.json";
const AMBIGU_ID = "cmv4lxjjd96xfc2aobvcc3r57";
const INDEX_RE = /^(?:0|[1-9]\d?)$/;

/** Soal yang perlu tinjauan manusia (audit 8 Des 2026): 10 ESSAY + 1 isian uraian guru. */
export const TINJAUAN_MANUSIA = new Set([
  "cmrwzcfvo000yb0nriyntix7h",
  "cmrwzcfvp000zb0nrcsr0t0dq",
  "cmrwzcfvp0010b0nrqi3tzxiq",
  "cmrwzcfvp0011b0nr8ayg4exv",
  "cmrwzcfvp0012b0nr09xgo7m0",
  "cms2ojw9l0005ualuw8v5bdl8",
  "cms2ojw9l0006ualus2b63f31",
  "cms2ojw9l0007ualus5rxeqz2",
  "cms2ojw9l0008ualu6a9e81di",
  "cms2ojw9l0009ualuk62gfrlu",
  "cmvpd21ob0cmfs15863szdtxg",
]);

/** Grup yang mengubah indeks opsi: wajib tanpa riwayat jawaban. */
export const BUTUH_TANPA_RIWAYAT: ReadonlySet<Grup> = new Set<Grup>(["G8", "G11"]);

/**
 * Grup yang mengubah isi tampilan soal: wajib tanpa jawaban siswa (kuis) dan tanpa salinan Main.
 * Soal yang hanya terpasang di kuis tetapi belum pernah dijawab boleh diubah.
 */
/** 16 soal isian bank lama yang sudah dijawab siswa; ditulis ulang lewat G15 atas persetujuan CEO (15 Des 2026). */
export const G15_KODE: ReadonlySet<string> = new Set([
  "BC-ANTONIM-0015",
  "BC-EJAAN-0005",
  "BC-EJAAN-0015",
  "BC-EJAAN-0025",
  "BC-GAGASAN-UTAMA-0025",
  "BC-IDE-POKOK-0005",
  "BC-IDE-POKOK-0015",
  "BC-IDE-POKOK-0025",
  "BC-KALIMAT-0005",
  "BC-KATA-BAKU-0005",
  "BC-TEKS-ARGUMENTASI-0005",
  "BC-TEKS-ARGUMENTASI-0015",
  "BC-TEKS-ARGUMENTASI-0025",
  "BC-TEKS-EKSPLANASI-0005",
  "BC-TEKS-EKSPLANASI-0015",
  "BC-TEKS-EKSPLANASI-0025",
]);

export const BUTUH_TANPA_JAWABAN: ReadonlySet<Grup> = new Set<Grup>(["G14"]);

type SumberAdh = { kodeSoal: string; options: string[]; correctAnswer: string };

function bacaSumberAdh(root: string): Map<string, SumberAdh> {
  const isi = JSON.parse(readFileSync(resolve(root, ADH_SUMBER), "utf8")) as { questions: SumberAdh[] };
  return new Map(isi.questions.map((q) => [q.kodeSoal, q]));
}

type SumberG14 = {
  kodeSoal: string;
  textLama: string;
  explanationLama: string;
  kunciLama: string;
  text: string;
  explanation: string;
  correctAnswer: string;
};

function bacaSumberG14(root: string): Map<string, SumberG14> {
  const isi = JSON.parse(readFileSync(resolve(root, G14_SUMBER), "utf8")) as { soal: SumberG14[] };
  return new Map(isi.soal.map((q) => [q.kodeSoal, q]));
}

function sama(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

export function rencanakan(rows: readonly SoalRow[], root = process.cwd()): Rencana[] {
  const adh = bacaSumberAdh(root);
  const g14 = bacaSumberG14(root);
  const rencana: Rencana[] = [];
  for (const row of rows) {
    const dari: Isi = { type: row.type, options: [...row.options], correctAnswer: row.correctAnswer };
    const kunci = row.correctAnswer.trim();

    if (
      row.type === "ISIAN_SINGKAT" &&
      row.source === "MASTER_BANK_RETIRED" &&
      kunci === "0" &&
      row.options.length === 1 &&
      row.options[0].trim().length > 0
    ) {
      rencana.push({ id: row.id, grup: "G2", dari, ke: { type: row.type, options: [], correctAnswer: JSON.stringify([row.options[0].trim()]) } });
      continue;
    }

    if (row.type === "ISIAN") {
      rencana.push({ id: row.id, grup: "G3", dari, ke: { ...dari, type: "ISIAN_SINGKAT" } });
      continue;
    }

    if (row.type === "ISIAN_SINGKAT" && row.source === "IMPORT" && row.options.length === 0 && row.kodeSoal && adh.has(row.kodeSoal)) {
      const sumber = adh.get(row.kodeSoal)!;
      if (sumber.options.length >= 2 && INDEX_RE.test(kunci) && Number(kunci) < sumber.options.length && sumber.correctAnswer.trim() === kunci) {
        rencana.push({ id: row.id, grup: "G4", dari, ke: { type: "PILIHAN_GANDA", options: [...sumber.options], correctAnswer: kunci } });
      }
      continue;
    }

    if (row.id === AMBIGU_ID && row.type === "PILIHAN_GANDA" && kunci === "3" && sama(row.options, ["3", "1", "semua jawaban benar", "4"])) {
      rencana.push({ id: row.id, grup: "G6", dari, ke: { ...dari, options: ["Baris ke-3", "1", "semua jawaban benar", "4"] } });
      continue;
    }

    if (row.type === "BENAR_SALAH" && sama(row.options.map((o) => o.trim()), ["Salah", "Benar"]) && (kunci === "0" || kunci === "1")) {
      rencana.push({ id: row.id, grup: "G8", dari, ke: { ...dari, options: ["Benar", "Salah"], correctAnswer: kunci === "0" ? "1" : "0" } });
      continue;
    }

    if (
      row.type === "BENAR_SALAH" &&
      row.options.length !== 2 &&
      row.options.length >= 2 &&
      row.options.every((o) => o.trim().length > 0) &&
      INDEX_RE.test(kunci) &&
      Number(kunci) < row.options.length
    ) {
      rencana.push({ id: row.id, grup: "G9", dari, ke: { ...dari, type: "PILIHAN_GANDA" } });
      continue;
    }

    if (
      row.type === "ISIAN_SINGKAT" &&
      row.options.length >= 2 &&
      row.options.every((o) => o.trim().length > 0) &&
      INDEX_RE.test(kunci) &&
      Number(kunci) < row.options.length
    ) {
      rencana.push({ id: row.id, grup: "G10", dari, ke: { ...dari, type: "PILIHAN_GANDA" } });
      continue;
    }

    if (row.type === "PILIHAN_GANDA" && row.options.length >= 3 && INDEX_RE.test(kunci) && Number(kunci) < row.options.length) {
      const rapi = row.options.map((o) => o.trim());
      if (new Set(rapi).size !== rapi.length) {
        const sisa: string[] = [];
        const peta: number[] = [];
        rapi.forEach((o, i) => {
          if (rapi.indexOf(o) === i) {
            peta[i] = sisa.length;
            sisa.push(row.options[i]);
          } else {
            peta[i] = -1;
          }
        });
        const kunciBaru = peta[Number(kunci)];
        if (kunciBaru >= 0 && sisa.length >= 2) {
          rencana.push({ id: row.id, grup: "G11", dari, ke: { ...dari, options: sisa, correctAnswer: String(kunciBaru) } });
        }
      }
      continue;
    }
  }

  // G14: tulis ulang isi soal isian templat. Hanya jika teks, penjelasan, dan kunci masih persis versi lama.
  for (const row of rows) {
    const sumber = row.kodeSoal ? g14.get(row.kodeSoal) : undefined;
    if (
      sumber &&
      row.type === "ISIAN_SINGKAT" &&
      row.source === "MASTER_BANK_RETIRED" &&
      row.options.length === 0 &&
      row.text === sumber.textLama &&
      row.explanation === sumber.explanationLama &&
      row.correctAnswer === sumber.kunciLama
    ) {
      const dari: Isi = { type: row.type, options: [], correctAnswer: row.correctAnswer, text: row.text, explanation: row.explanation };
      rencana.push({ id: row.id, grup: G15_KODE.has(row.kodeSoal!) ? "G15" : "G14", dari, ke: { ...dari, text: sumber.text, explanation: sumber.explanation, correctAnswer: sumber.correctAnswer } });
    }
  }

  // G12 terpisah: hanya memindah relasi paket, boleh bertumpuk dengan grup lain? Tidak — baris tinjauan manusia tidak masuk grup lain.
  for (const row of rows) {
    if (TINJAUAN_MANUSIA.has(row.id) && row.soalSetId) {
      const dari: Isi = { type: row.type, options: [...row.options], correctAnswer: row.correctAnswer, soalSetId: row.soalSetId };
      rencana.push({ id: row.id, grup: "G12", dari, ke: { ...dari, soalSetId: null } });
    }
  }
  for (const row of rows) {
    if (TINJAUAN_MANUSIA.has(row.id) && row.source !== "ARSIP") {
      const dari: Isi = { type: row.type, options: [...row.options], correctAnswer: row.correctAnswer, source: row.source };
      rencana.push({ id: row.id, grup: "G13", dari, ke: { ...dari, source: "ARSIP" } });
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

type Sumber = {
  rows: SoalRow[];
  riwayat: (ids: string[]) => Promise<Set<string>>;
  dijawab: (ids: string[]) => Promise<Set<string>>;
  tulis: ((r: Rencana) => Promise<number>) | null;
  tutup: () => Promise<void>;
};

async function bacaDariDb(): Promise<Sumber> {
  const { db } = await import("../lib/db");
  const rows = await db.soal.findMany({
    select: { id: true, kodeSoal: true, type: true, options: true, correctAnswer: true, source: true, text: true, explanation: true, soalSetId: true },
  });
  return {
    rows,
    riwayat: async (ids) => {
      if (ids.length === 0) return new Set();
      const [kuis, main] = await Promise.all([
        db.quizQuestion.findMany({ where: { sourceType: "SOAL", sourceId: { in: ids } }, select: { sourceId: true } }),
        db.mainQuestionSnapshot.findMany({ where: { sourceQuestionId: { in: ids } }, select: { sourceQuestionId: true } }),
      ]);
      return new Set([...kuis.map((k) => k.sourceId), ...main.map((m) => m.sourceQuestionId)]);
    },
    dijawab: async (ids) => {
      if (ids.length === 0) return new Set();
      const kuis = await db.quizQuestion.findMany({ where: { sourceType: "SOAL", sourceId: { in: ids } }, select: { id: true, sourceId: true } });
      const [jawaban, main] = await Promise.all([
        db.quizAnswer.findMany({ where: { quizQuestionId: { in: kuis.map((k) => k.id) } }, select: { quizQuestionId: true } }),
        db.mainQuestionSnapshot.findMany({ where: { sourceQuestionId: { in: ids } }, select: { sourceQuestionId: true } }),
      ]);
      const dijawabQ = new Set(jawaban.map((j) => j.quizQuestionId));
      return new Set([...kuis.filter((k) => dijawabQ.has(k.id)).map((k) => k.sourceId), ...main.map((m) => m.sourceQuestionId)]);
    },
    tulis: async (r) => {
      // Syarat "dari" mencegah menimpa baris yang sudah berubah sejak uji kering.
      const hasil = await db.soal.updateMany({
        where: {
          id: r.id,
          type: r.dari.type,
          options: { equals: r.dari.options },
          correctAnswer: r.dari.correctAnswer,
          ...(r.grup === "G12" ? { soalSetId: r.dari.soalSetId ?? null } : {}),
          ...(r.grup === "G13" ? { source: r.dari.source } : {}),
          ...(r.grup === "G14" || r.grup === "G15" ? { text: r.dari.text, explanation: r.dari.explanation, source: "MASTER_BANK_RETIRED" } : {}),
        },
        data:
          r.grup === "G12"
            ? { soalSetId: null }
            : r.grup === "G13"
              ? { source: "ARSIP" }
              : r.grup === "G14" || r.grup === "G15"
                ? { text: r.ke.text, explanation: r.ke.explanation, correctAnswer: r.ke.correctAnswer }
                : { type: r.ke.type, options: r.ke.options, correctAnswer: r.ke.correctAnswer },
      });
      return hasil.count;
    },
    tutup: () => db.$disconnect(),
  };
}

function ringkasPeriksa(rows: readonly SoalRow[]): Record<string, number> {
  const hasil: Record<string, number> = {};
  for (const row of rows) {
    const p = periksaKunci({ type: row.type, text: row.text ?? "x", options: row.options, correctAnswer: row.correctAnswer });
    const k = p.ok ? "ok" : `${row.type}: ${p.alasan}`;
    hasil[k] = (hasil[k] ?? 0) + 1;
  }
  return hasil;
}

async function main() {
  const execute = process.argv.includes("--execute");
  const dariJson = argumen("from-json");
  const grupDiminta = (argumen("grup") ?? "").split(",").map((g) => g.trim()).filter(Boolean) as Grup[];
  const harap = argumen("harap");

  if (!dariJson && process.env.SOAL_RAPIHIN !== "1") {
    console.log("Rapihin soal lama tidak dijalankan. Pakai --from-json <ekspor> atau set SOAL_RAPIHIN=1 untuk uji kering.");
    return;
  }
  if (execute && dariJson) throw new Error("--execute tidak bisa dipakai bersama --from-json.");
  if (execute && process.argv.some((a) => a === "--grup=G13" || a === "G13") && process.env.SOAL_ARSIP_SUDAH_RILIS !== "1") {
    throw new Error("G13 menunggu PR arsip di-merge dan dirilis. Set SOAL_ARSIP_SUDAH_RILIS=1 setelah itu.");
  }
  if (execute && process.env.SOAL_RAPIHIN_EXECUTE !== "SAYA-SETUJU") throw new Error("Penulisan ditolak. Set SOAL_RAPIHIN_EXECUTE=SAYA-SETUJU setelah CEO menyetujui.");
  if (execute && grupDiminta.length !== 1) throw new Error("Jalankan satu grup per eksekusi, mis. --grup=G3.");
  if (execute && !SEMUA_GRUP.includes(grupDiminta[0])) throw new Error(`Grup tidak dikenal: ${grupDiminta[0]}`);
  if (execute && (harap === null || !/^\d+$/.test(harap))) throw new Error("Sebutkan --harap=N sesuai hasil uji kering.");

  let sumber: Sumber;
  if (dariJson) {
    const rows = JSON.parse(readFileSync(dariJson, "utf8")) as SoalRow[];
    sumber = { rows, riwayat: async () => new Set(), dijawab: async () => new Set(), tulis: null, tutup: async () => {} };
  } else {
    sumber = await bacaDariDb();
  }

  const semua = rencanakan(sumber.rows);
  const cekRiwayat = semua.filter((r) => BUTUH_TANPA_RIWAYAT.has(r.grup)).map((r) => r.id);
  const adaRiwayat = await sumber.riwayat(cekRiwayat);
  const adaJawaban = await sumber.dijawab(semua.filter((r) => BUTUH_TANPA_JAWABAN.has(r.grup)).map((r) => r.id));
  const harusDilewati = (r: Rencana) => (BUTUH_TANPA_RIWAYAT.has(r.grup) && adaRiwayat.has(r.id)) || (BUTUH_TANPA_JAWABAN.has(r.grup) && adaJawaban.has(r.id));
  const dilewati = semua.filter(harusDilewati);
  const rencana = semua.filter((r) => !harusDilewati(r));

  const hitung: Record<string, number> = {};
  for (const r of rencana) hitung[r.grup] = (hitung[r.grup] ?? 0) + 1;
  const ringkas = (r: Rencana) => ({ id: r.id, grup: r.grup, dari: { ...r.dari, correctAnswer: r.dari.correctAnswer.slice(0, 60) }, ke: { ...r.ke, correctAnswer: r.ke.correctAnswer.slice(0, 60) } });
  const contoh: Record<string, unknown[]> = {};
  for (const r of rencana) {
    contoh[r.grup] ??= [];
    if (contoh[r.grup].length < 2) contoh[r.grup].push(ringkas(r));
  }
  const g11 = rencana.filter((r) => r.grup === "G11").map(ringkas);
  console.log(
    JSON.stringify(
      {
        mode: execute ? "execute" : "dry-run",
        totalSoal: sumber.rows.length,
        rencanaPerGrup: hitung,
        dilewatiKarenaRiwayat: dilewati.map((r) => ({ id: r.id, grup: r.grup })),
        periksaKunciSemuaBaris: ringkasPeriksa(sumber.rows),
        daftarG11: g11,
        contoh,
      },
      null,
      2,
    ),
  );

  if (!execute) {
    console.log("Uji kering selesai. Tidak ada baris yang ditulis.");
    await sumber.tutup();
    return;
  }

  const grup = grupDiminta[0];
  const dipilih = rencana.filter((r) => r.grup === grup);
  if (dipilih.length !== Number(harap)) {
    await sumber.tutup();
    throw new Error(`Jumlah kandidat ${grup} = ${dipilih.length}, tidak sama dengan --harap=${harap}. Tidak ada yang ditulis.`);
  }
  let tertulis = 0;
  for (const r of dipilih) tertulis += await sumber.tulis!(r);
  console.log(`Ditulis: ${tertulis} dari ${dipilih.length} kandidat (grup ${grup}) pada ${new Date().toISOString()}.`);
  await sumber.tutup();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Gagal");
  process.exit(1);
});
