/** Jenis materi Program Rekan. Nilai ini bukan peran pengguna. */
export const JENIS_ASET = ["buku_siswa", "ppt", "buku_guru", "kunci_jawaban", "catatan_presenter"] as const;
export type JenisAset = (typeof JENIS_ASET)[number];

export const JENIS_TERBATAS = ["buku_guru", "kunci_jawaban", "catatan_presenter"] as const;
export type IzinRekan = (typeof JENIS_TERBATAS)[number];

export const STATUS_ASET = ["siap", "hilang", "menunggu", "ditolak"] as const;
export type StatusAset = (typeof STATUS_ASET)[number];

export const STATUS_AGEN = ["menunggu", "aktif", "dicabut"] as const;
export type StatusAgen = (typeof STATUS_AGEN)[number];

export const JENJANG = ["sd", "smp", "sma"] as const;
export type Jenjang = (typeof JENJANG)[number];

export const EDISI = ["umum", "kk"] as const;
export type Edisi = (typeof EDISI)[number];

export type ModeRekan = "kerja" | "klien";

export type PenggunaRekan = {
  id: string;
  email?: string | null;
  fullName?: string | null;
  role?: string | null;
  isFounder?: boolean | null;
};

export type BarisAgen = {
  id: string;
  userId: string;
  status: StatusAgen;
  nama: string;
  sekolah: string | null;
  izin: IzinRekan[];
  email: string | null;
};

/** Baris katalog. `objek` dan `sumberId` tidak pernah dikirim ke peramban. */
export type BarisAset = {
  kode: string;
  judul: string;
  jenjang: Jenjang;
  kelas: number;
  edisi: Edisi;
  varian: string;
  bab: number | null;
  versi: string;
  jenis: JenisAset;
  status: StatusAset;
  sumberId: string | null;
  objek: string | null;
  jumlah: number | null;
  judulBab: string | null;
  pasangan: string | null;
  /** PPT saja: halaman awal bab ini di buku pasangan. */
  halamanBab: number | null;
};

export type MetaAset = {
  kode: string;
  judul: string;
  jenjang: Jenjang;
  kelas: number;
  edisi: Edisi;
  varian: string;
  bab: number | null;
  judulBab: string | null;
  jenis: JenisAset;
  status: StatusAset;
  jumlah: number | null;
  pasangan: string | null;
  halamanBab: number | null;
  versi: string;
};

export function metaPublik(baris: BarisAset): MetaAset {
  return {
    kode: baris.kode,
    judul: baris.judul,
    jenjang: baris.jenjang,
    kelas: baris.kelas,
    edisi: baris.edisi,
    varian: baris.varian,
    bab: baris.bab,
    judulBab: baris.judulBab,
    jenis: baris.jenis,
    status: baris.status,
    jumlah: baris.jumlah,
    pasangan: baris.pasangan,
    halamanBab: baris.halamanBab ?? null,
    versi: baris.versi,
  };
}
