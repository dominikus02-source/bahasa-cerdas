import { normalisasiKodeBuku } from "./audio";
import { cariKodeBukuMenengah } from "./indeks-menengah";
import { cariKodeBukuSD } from "./indeks-sd";
import { cariAktivitasMenengah, cariAktivitasSD, cariJudulCetakSD } from "./aktivitas-menengah";

export function kodeTugasBuku(input: unknown) {
  // Exact registry match, never fuzzy title matching or arbitrary external URLs.
  const code = normalisasiKodeBuku(input);
  const menengah = cariKodeBukuMenengah(code);
  const entry = menengah || cariKodeBukuSD(code);
  if (!entry || entry.kategori !== "latihan") return null;
  const aktivitas = menengah ? cariAktivitasMenengah(entry.kode) : cariAktivitasSD(entry.kode);
  return {
    kode: entry.kode,
    kelas: entry.kelas,
    judul: menengah?.judul ?? cariJudulCetakSD(entry.kode) ?? "Latihan buku",
    edisi: entry.edisi,
    aktivitas: aktivitas?.jenis === "kuis" ? aktivitas : null,
  };
}

export function infoTugasBuku(input: unknown) {
  const entry = kodeTugasBuku(input);
  if (!entry) return null;
  return { kode: entry.kode, kelas: entry.kelas, judul: entry.judul, edisi: entry.edisi,
    jumlahSoalPendamping: entry.aktivitas?.questions.length ?? 0 };
}
