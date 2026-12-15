import {
  JENIS_TERBATAS,
  type BarisAgen,
  type BarisAset,
  type IzinRekan,
  type JenisAset,
  type ModeRekan,
  type PenggunaRekan,
} from "./tipe";

export type Keputusan =
  | { boleh: true }
  | { boleh: false; status: 401 | 403 | 404; pesan: string };

export function adminRekan(pengguna: PenggunaRekan | null): boolean {
  return Boolean(pengguna && (pengguna.isFounder === true || pengguna.role === "ADMIN"));
}

export function jenisTerbatas(jenis: JenisAset): jenis is IzinRekan {
  return (JENIS_TERBATAS as readonly string[]).includes(jenis);
}

/** Boleh melihat metadata judul. Berkas gambar diperiksa lagi di `bolehAmbilBerkas`. */
export function bolehLihat(
  pengguna: PenggunaRekan | null,
  agen: BarisAgen | null,
  aset: BarisAset | null,
  mode: ModeRekan,
): Keputusan {
  if (!pengguna) return { boleh: false, status: 401, pesan: "Masuk diperlukan." };
  const admin = adminRekan(pengguna);
  const aktif = agen?.status === "aktif";
  if (!admin && !aktif) return { boleh: false, status: 403, pesan: "Akses rekan belum aktif." };
  if (!aset) return { boleh: false, status: 404, pesan: "Materi tidak ditemukan." };
  if (mode === "klien" && jenisTerbatas(aset.jenis)) {
    return { boleh: false, status: 403, pesan: "Materi ini disembunyikan pada mode presentasi." };
  }
  if (!admin && jenisTerbatas(aset.jenis) && !agen?.izin.includes(aset.jenis)) {
    return { boleh: false, status: 403, pesan: "Izin untuk materi ini belum diberikan." };
  }
  return { boleh: true };
}

export function bolehAmbilBerkas(
  pengguna: PenggunaRekan | null,
  agen: BarisAgen | null,
  aset: BarisAset | null,
  mode: ModeRekan,
): Keputusan {
  return bolehLihat(pengguna, agen, aset, mode);
}

export type SaringanRak = {
  q: string;
  jenjang: string;
  kelas: number | null;
  edisi: string;
  varian: string;
  bab: number | null;
};

export function saringanDariUrl(url: URL): SaringanRak {
  const kelas = nomorLonggar(url.searchParams.get("kelas"), 1, 12);
  const bab = nomorLonggar(url.searchParams.get("bab"), 1, 40);
  return {
    q: (url.searchParams.get("q") ?? "").trim().toLocaleLowerCase("id"),
    jenjang: url.searchParams.get("jenjang") ?? "",
    kelas,
    edisi: url.searchParams.get("edisi") ?? "",
    varian: url.searchParams.get("varian") || "full_color",
    bab,
  };
}

function nomorLonggar(nilai: string | null, min: number, max: number): number | null {
  if (!nilai) return null;
  if (!/^[1-9]\d{0,1}$/.test(nilai)) return null;
  const n = Number(nilai);
  return n >= min && n <= max ? n : null;
}

export function saringRak(baris: BarisAset[], saringan: SaringanRak, lihat: (aset: BarisAset) => boolean): BarisAset[] {
  return baris.filter((aset) => {
    if (!lihat(aset)) return false;
    if (saringan.varian !== "semua" && aset.varian !== saringan.varian) return false;
    if (saringan.jenjang && aset.jenjang !== saringan.jenjang) return false;
    if (saringan.kelas !== null && aset.kelas !== saringan.kelas) return false;
    if (saringan.edisi && aset.edisi !== saringan.edisi) return false;
    if (saringan.bab !== null && aset.bab !== null && aset.bab !== saringan.bab) return false;
    if (!saringan.q) return true;
    const teks = `${aset.judul} ${aset.judulBab ?? ""}`.toLocaleLowerCase("id");
    return teks.includes(saringan.q);
  }).sort(urutRak);
}

function urutRak(a: BarisAset, b: BarisAset): number {
  const jenjang = { sd: 0, smp: 1, sma: 2 };
  const edisi = { umum: 0, kk: 1 };
  return jenjang[a.jenjang] - jenjang[b.jenjang]
    || a.kelas - b.kelas
    || edisi[a.edisi] - edisi[b.edisi]
    || Number(b.varian === "full_color") - Number(a.varian === "full_color")
    || a.judul.localeCompare(b.judul, "id")
    || jenisUrut(a.jenis) - jenisUrut(b.jenis)
    || (a.bab ?? 0) - (b.bab ?? 0)
    || a.kode.localeCompare(b.kode, "id");
}

function jenisUrut(jenis: JenisAset): number {
  if (jenis === "buku_siswa") return 0;
  if (jenis === "ppt") return 1;
  if (jenis === "buku_guru") return 2;
  if (jenis === "kunci_jawaban") return 3;
  return 4;
}

export function nomorHalaman(nilai: string, jumlah: number | null): number | null {
  if (!/^[1-9]\d{0,2}$/.test(nilai)) return null;
  const n = Number(nilai);
  if (n > 600) return null;
  if (jumlah !== null && n > jumlah) return null;
  return n;
}

export function modeDariUrl(url: URL): ModeRekan {
  return url.searchParams.get("mode") === "klien" ? "klien" : "kerja";
}

export function pesanStatus(status: BarisAset["status"] | "berkas_tidak_ada"): string {
  if (status === "hilang") return "Berkas ini belum ada. Edisi lain tidak dibuka sebagai pengganti.";
  if (status === "menunggu") return "Berkas masih menunggu pemasukan.";
  if (status === "ditolak") return "Berkas ini tidak dipakai.";
  return "Indeks menandai siap, tetapi berkas di penyimpanan tidak ditemukan.";
}
