import type { BarisAgen, BarisAset, IzinRekan, StatusAgen } from "./tipe";

export interface TokoRekan {
  agen(userId: string): Promise<BarisAgen | null>;
  daftarAgen(): Promise<BarisAgen[]>;
  ajukan(userId: string, nama: string, sekolah: string | null, email: string | null): Promise<BarisAgen>;
  ubahStatus(userId: string, status: StatusAgen, oleh: string): Promise<BarisAgen | null>;
  ubahIzin(userId: string, izin: IzinRekan, aktif: boolean): Promise<BarisAgen | null>;
  semuaAset(): Promise<BarisAset[]>;
  aset(kode: string): Promise<BarisAset | null>;
  simpanAset(baris: BarisAset[]): Promise<{ masuk: number; diperbarui: number }>;
}
