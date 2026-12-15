import {
  EDISI,
  JENIS_ASET,
  JENJANG,
  STATUS_ASET,
  type BarisAset,
  type Edisi,
  type Jenjang,
  type JenisAset,
  type StatusAset,
} from "./tipe";

const KODE = /^[A-Z0-9][A-Z0-9-]{2,80}$/;
const VARIAN = /^[a-z0-9_]{1,32}$/;
const OBJEK = /^[a-z0-9][a-z0-9_./-]{0,180}$/;

export type HasilManifest =
  | { ok: true; berkas: BarisAset[] }
  | { ok: false; galat: string[] };

export function bacaManifest(data: unknown): HasilManifest {
  const galat: string[] = [];
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, galat: ["Manifest harus berupa objek."] };
  }
  const akar = data as { versi_manifest?: unknown; berkas?: unknown };
  if (akar.versi_manifest !== 1) galat.push("versi_manifest harus 1.");
  if (!Array.isArray(akar.berkas)) {
    galat.push("berkas harus berupa daftar.");
    return { ok: false, galat };
  }
  if (akar.berkas.length > 2000) galat.push("Daftar berkas terlalu panjang.");
  const berkas: BarisAset[] = [];
  const kodeTerpakai = new Set<string>();
  akar.berkas.forEach((baris, i) => {
    const hasil = satuBaris(baris, i);
    if (typeof hasil === "string") {
      galat.push(hasil);
      return;
    }
    if (kodeTerpakai.has(hasil.kode)) galat.push(`Baris ${i + 1}: kode ganda ${hasil.kode}.`);
    kodeTerpakai.add(hasil.kode);
    berkas.push(hasil);
  });
  const olehKode = new Map(berkas.map((b) => [b.kode, b]));
  for (const baris of berkas) {
    if (!baris.pasangan) continue;
    const lawan = olehKode.get(baris.pasangan);
    if (!lawan) continue;
    if (lawan.kelas !== baris.kelas || lawan.edisi !== baris.edisi || lawan.varian !== baris.varian) {
      galat.push(`${baris.kode}: pasangan ${baris.pasangan} beda kelas, edisi, atau varian.`);
    }
    if (baris.halamanBab !== null && lawan.jumlah !== null && baris.halamanBab > lawan.jumlah) {
      galat.push(`${baris.kode}: halaman_bab ${baris.halamanBab} melebihi jumlah halaman ${lawan.kode}.`);
    }
  }
  return galat.length ? { ok: false, galat } : { ok: true, berkas };
}

function satuBaris(nilai: unknown, indeks: number): BarisAset | string {
  const awal = `Baris ${indeks + 1}`;
  if (!nilai || typeof nilai !== "object" || Array.isArray(nilai)) return `${awal}: bukan objek.`;
  const b = nilai as Record<string, unknown>;
  const kode = teks(b.kode);
  if (!kode || !KODE.test(kode)) return `${awal}: kode tidak sah.`;
  const judul = teks(b.judul);
  if (!judul || judul.length > 120) return `${awal}: judul wajib, paling panjang 120 karakter.`;
  const jenjang = teks(b.jenjang);
  if (!jenjang || !(JENJANG as readonly string[]).includes(jenjang)) return `${awal}: jenjang harus sd, smp, atau sma.`;
  const kelas = angka(b.kelas, 1, 12);
  if (kelas === null) return `${awal}: kelas harus 1 sampai 12.`;
  if (!kelasCocok(jenjang as Jenjang, kelas)) return `${awal}: kelas tidak cocok dengan jenjang.`;
  const edisi = teks(b.edisi);
  if (!edisi || !(EDISI as readonly string[]).includes(edisi)) return `${awal}: edisi harus umum atau kk.`;
  const varian = teks(b.varian);
  if (!varian || !VARIAN.test(varian)) return `${awal}: varian tidak sah.`;
  const bab = b.bab === null || b.bab === undefined ? null : angka(b.bab, 1, 40);
  if (b.bab !== null && b.bab !== undefined && bab === null) return `${awal}: bab tidak sah.`;
  const versi = teks(b.versi);
  if (!versi || versi.length > 40) return `${awal}: versi wajib.`;
  const jenis = teks(b.jenis);
  if (!jenis || !(JENIS_ASET as readonly string[]).includes(jenis)) return `${awal}: jenis tidak dikenal.`;
  const status = teks(b.status);
  if (!status || !(STATUS_ASET as readonly string[]).includes(status)) return `${awal}: status tidak dikenal.`;
  const sumberId = b.sumber_id === null || b.sumber_id === undefined ? null : teks(b.sumber_id);
  if (b.sumber_id !== null && b.sumber_id !== undefined && !sumberId) return `${awal}: sumber_id tidak sah.`;
  if (sumberId && sumberBerbahaya(sumberId)) return `${awal}: sumber_id tidak boleh berupa tautan.`;
  const objek = b.objek === null || b.objek === undefined ? null : teks(b.objek);
  if (b.objek !== null && b.objek !== undefined && !objek) return `${awal}: objek tidak sah.`;
  if (objek && !OBJEK.test(objek)) return `${awal}: objek harus jalur relatif di penyimpanan privat, bukan tautan.`;
  if (objek && (objek.includes("..") || objek.includes("://"))) return `${awal}: objek ditolak.`;
  const jumlah = b.jumlah === null || b.jumlah === undefined ? null : angka(b.jumlah, 1, 600);
  if (b.jumlah !== null && b.jumlah !== undefined && jumlah === null) return `${awal}: jumlah harus 1 sampai 600.`;
  if (status === "siap" && (!objek || jumlah === null)) return `${awal}: status siap butuh objek dan jumlah.`;
  const judulBab = b.judul_bab === null || b.judul_bab === undefined ? null : teks(b.judul_bab);
  if (judulBab && judulBab.length > 160) return `${awal}: judul_bab terlalu panjang.`;
  const pasangan = b.pasangan === null || b.pasangan === undefined ? null : teks(b.pasangan);
  if (pasangan && !KODE.test(pasangan)) return `${awal}: pasangan tidak sah.`;
  if (pasangan === kode) return `${awal}: pasangan tidak boleh menunjuk dirinya.`;
  const halamanBab = b.halaman_bab === null || b.halaman_bab === undefined ? null : angka(b.halaman_bab, 1, 600);
  if (b.halaman_bab !== null && b.halaman_bab !== undefined && halamanBab === null) return `${awal}: halaman_bab harus 1 sampai 600.`;
  if (halamanBab !== null && jenis !== "ppt") return `${awal}: halaman_bab hanya untuk PPT.`;
  return {
    kode,
    judul,
    jenjang: jenjang as Jenjang,
    kelas,
    edisi: edisi as Edisi,
    varian,
    bab,
    versi,
    jenis: jenis as JenisAset,
    status: status as StatusAset,
    sumberId,
    objek,
    jumlah,
    judulBab,
    pasangan,
    halamanBab,
  };
}

function kelasCocok(jenjang: Jenjang, kelas: number): boolean {
  if (jenjang === "sd") return kelas <= 6;
  if (jenjang === "smp") return kelas >= 7 && kelas <= 9;
  return kelas >= 10;
}

export function sumberBerbahaya(nilai: string): boolean {
  const n = nilai.toLowerCase();
  return n.includes("://") || n.includes("drive.google") || n.includes("docs.google") || n.startsWith("http") || n.includes("\\");
}

function teks(nilai: unknown): string | null {
  if (typeof nilai !== "string") return null;
  const hasil = nilai.trim();
  if (!hasil || /[\u0000-\u001f\u007f]/.test(hasil)) return null;
  return hasil;
}

function angka(nilai: unknown, min: number, max: number): number | null {
  if (typeof nilai !== "number" || !Number.isInteger(nilai) || nilai < min || nilai > max) return null;
  return nilai;
}
