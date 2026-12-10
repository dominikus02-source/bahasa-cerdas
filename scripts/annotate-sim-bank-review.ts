/**
 * Menempelkan catatan tinjauan pada butir latihan yang berstatus needs-review.
 * Tidak mengubah status menjadi approved. readyToActivate bukan saklar seed.
 *
 * npx tsx scripts/annotate-sim-bank-review.ts
 */
import * as fs from "fs";
import * as path from "path";

const ROOT = path.join(__dirname, "..");
const REVIEWER = "AI-assisted review, pending human expert sign-off";
const REVIEWED_AT = "2026-12-09";

const SOURCES = [
  "https://bpmpbabel.kemendikdasmen.go.id/PPID/wp-content/uploads/2025/07/Kepmendikdasmen-No-95-M-2025-tentang-Pedoman-Penyelenggaraan-Tes-Kemampuan-Akademik.pdf (diakses 7 Desember 2026)",
  "https://www.kemendikdasmen.go.id/siaran-pers/14445-kemendikdasmen-tekankan-tka-jadi-instrumen-pemetaan-capaian-akademik-nasional (diakses 9 Desember 2026)",
  "https://repositori.kemendikdasmen.go.id/33742/1/_var_local_website_portal_public_.._storage_buletin_2025_10_Revisi%20%231%20Buletin%20Vol-1%202025.pdf (diakses 7 Desember 2026)",
  "https://www.kemendikdasmen.go.id/siaran-pers/12560-ukbi-adaptif-capai-1-juta-peserta-uji-wujudkan-peningkatan-literasi-kemahiran-berbahasa-indonesia (diakses 9 Desember 2026)",
  "https://badanbahasa.kemendikdasmen.go.id/post/download_doc/273 (diakses 7 Desember 2026)",
  "https://ejaan.kemendikdasmen.go.id/eyd/penulisan-kata/kata-depan/ (diakses 9 Desember 2026)",
  "https://ejaan.kemendikdasmen.go.id/eyd/penggunaan-tanda-baca/tanda-titik/ (diakses 9 Desember 2026)",
  "https://badanbahasa.kemendikdasmen.go.id/resource/doc/files/SK_EYD_Edisi_V_16082022.pdf (diakses 9 Desember 2026)",
  "https://kbbi.kemendikdasmen.go.id/entri/ubah (diakses 9 Desember 2026)",
  "https://kbbi.kemendikdasmen.go.id/entri/bohlam (diakses 9 Desember 2026)",
];

const FILES = [
  "data/question-bank/tka/sd/membaca/set-bentuk-001.json",
  "data/question-bank/tka/smp/membaca/set-bentuk-001.json",
  "data/question-bank/tka/sma/membaca/set-bentuk-001.json",
  "data/question-bank/tka/smp/soal-tka-ix/set-001.json",
  "data/question-bank/ukbi/sd/mendengarkan/set-audio-001.json",
  "data/question-bank/ukbi/smp/mendengarkan/set-audio-001.json",
  "data/question-bank/ukbi/sma/mendengarkan/set-audio-001.json",
  "data/question-bank/ukbi/guru/mendengarkan/set-audio-001.json",
];

const FIXED: Record<string, string> = {
  "BC-TKA-SD-BENTUK-2026-Q06": "Perintah semula meminta kalimat yang berisi alasan, tetapi kunci memuat penilaian tentang kalimat itu. Perintah diubah menjadi penilaian yang tepat.",
  "BC-TKA-SMP-BENTUK-2026-Q06": "Perintah semula hanya menanyakan tujuan, tetapi kunci memuat waktu buka pasar. Perintah diubah menjadi keterangan yang sesuai teks.",
  "BC-TKA-SMP-BENTUK-2026-Q07": "Perintah semula menanyakan kalimat sebab, tetapi salah satu kunci adalah penilaian bahwa kalimat kedua bukan sebab. Perintah diubah menjadi penilaian yang tepat.",
  "BC-TKA-SMA-BENTUK-2026-Q05": "Perintah semula menanyakan pekerjaan yang diterima, tetapi kunci memuat pengarahan pelanggan. Perintah diubah menjadi tindakan yang tersurat.",
  "BC-TKA-SMA-BENTUK-2026-Q06": "Perintah semula menanyakan isi edisi, tetapi kunci memuat jadwal terbit. Perintah diubah menjadi keterangan yang sesuai teks.",
};

interface Item {
  id: string;
  track: string;
  section: string;
  type: string;
  cognitive?: string;
  stem?: string;
  passage?: string;
  status: string;
  tags?: string[];
  reviewRecord?: Record<string, unknown>;
}

function wordCount(text: string | undefined): number {
  return (text || "").trim().split(/\s+/).filter(Boolean).length;
}

function kisi(item: Item): string {
  if (item.section === "mendengarkan") {
    return "UKBI Adaptif, seksi Mendengarkan: stimulus lisan diputar sekali, empat pilihan.";
  }
  if (item.section === "kebahasaan") {
    return "Latihan kaidah EYD V dan KBBI untuk SMP. Bukan fokus membaca SMA pada buletin Pusmendik.";
  }
  if (item.section === "sastra") {
    return "Membaca teks fiksi latihan: unsur dan majas. Bukan kutipan karya terbitan.";
  }
  const tags = item.tags || [];
  if (item.cognitive === "EVALUASI" || tags.includes("evaluasi")) {
    return "TKA membaca: evaluasi atas judul, simpulan, atau penilaian.";
  }
  if (tags.includes("pemahaman-inferensial") || /mengapa|sikap|simpulan|mungkin/i.test(item.stem || "")) {
    return "TKA membaca: pemahaman inferensial.";
  }
  return "TKA membaca: pemahaman tekstual.";
}

function main(): void {
  const rows: string[] = [];
  let ready = 0;
  let flagged = 0;
  let fixed = 0;

  for (const rel of FILES) {
    const full = path.join(ROOT, rel);
    const data = JSON.parse(fs.readFileSync(full, "utf8")) as { questions: Item[] };
    for (const item of data.questions) {
      if (item.status === "approved") continue;
      if (item.status !== "needs-review") {
        throw new Error(`${item.id} bukan needs-review`);
      }
      const words = wordCount(item.passage || item.stem);
      const smaShort = item.track === "TKA_SMA" && (words < 250 || words > 300);
      const fix = FIXED[item.id];
      const readyToActivate = !smaShort;
      const hasil = fix && smaShort ? "diperbaiki, ditandai" : fix ? "diperbaiki, lulus" : smaShort ? "ditandai" : "lulus";
      const notes = [
        fix || "",
        item.track === "TKA_SMA" ? `Stimulus ${words} kata.` : "",
        smaShort
          ? "Teks di luar ciri wacana SMA 250–300 kata pada buletin Pusmendik."
          : "",
        "Bukan salinan butir resmi dan bukan kutipan panjang karya berhak cipta.",
        "Belum ditandatangani ahli manusia.",
      ]
        .filter(Boolean)
        .join(" ");
      item.reviewRecord = {
        reviewer: REVIEWER,
        reviewedAt: REVIEWED_AT,
        readyToActivate,
        hasil,
        kisi: kisi(item),
        sources: SOURCES,
        notes,
      };
      if (readyToActivate) ready++;
      else flagged++;
      if (fix) fixed++;
      rows.push(`| ${item.id} | ${item.track} | ${item.section} | ${item.type} | ${hasil} | ${readyToActivate ? "ya" : "tidak"} | ${notes.replace(/\|/g, "/")} |`);
    }
    fs.writeFileSync(full, JSON.stringify(data, null, 2) + "\n");
  }

  const report = `# Tinjauan butir latihan UKBI dan TKA

Tanggal tinjauan: 9 Desember 2026.

Peninjau: ${REVIEWER}.

Status berkas tetap \`needs-review\`. Tidak ada butir yang ditandai lulus ahli manusia. \`readyToActivate: true\` hanya rekomendasi. Seed mengabaikan tanda itu.

## Hasil

| | Jumlah |
|---|---:|
| Ditinjau | ${rows.length} |
| Siap dianjurkan untuk diaktifkan setelah tanda tangan ahli | ${ready} |
| Ditandai, belum dianjurkan | ${flagged} |
| Diperbaiki pada putaran ini | ${fixed} |

Butir ditandai hanya bila stimulus TKA SMA berada di luar 250–300 kata. Stimulus yang sudah masuk rentang itu dianjurkan siap diaktifkan setelah tanda tangan ahli, tetapi statusnya tetap needs-review.

## Daftar

| Id | Jalur | Seksi | Bentuk | Hasil | Siap dianjurkan | Catatan |
|---|---|---|---|---|---|---|
${rows.join("\n")}

## Sumber yang dibuka

${SOURCES.map((s) => `- ${s}`).join("\n")}
`;
  const out = path.join(ROOT, "docs/TINJAUAN_BUTIR_UKBI_TKA_2026-12-09.md");
  fs.writeFileSync(out, report);
  console.log(`Ditinjau ${rows.length}, siap ${ready}, ditandai ${flagged}, diperbaiki ${fixed}`);
}

main();
