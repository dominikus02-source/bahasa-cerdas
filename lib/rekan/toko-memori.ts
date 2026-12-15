import { randomUUID } from "node:crypto";
import type { BarisAgen, BarisAset, IzinRekan, StatusAgen } from "./tipe";
import type { TokoRekan } from "./toko";

export class TokoMemori implements TokoRekan {
  agenBaris: BarisAgen[] = [];
  asetBaris: BarisAset[] = [];

  async agen(userId: string) {
    return this.agenBaris.find((a) => a.userId === userId) ?? null;
  }

  async daftarAgen() {
    return this.agenBaris.map((a) => ({ ...a, izin: [...a.izin] }));
  }

  async ajukan(userId: string, nama: string, sekolah: string | null, email: string | null) {
    const ada = await this.agen(userId);
    if (ada) return ada;
    const baris: BarisAgen = { id: randomUUID(), userId, status: "menunggu", nama, sekolah, izin: [], email };
    this.agenBaris.push(baris);
    return baris;
  }

  async ubahStatus(userId: string, status: StatusAgen, _oleh: string) {
    const baris = await this.agen(userId);
    if (!baris) return null;
    baris.status = status;
    return baris;
  }

  async ubahIzin(userId: string, izin: IzinRekan, aktif: boolean) {
    const baris = await this.agen(userId);
    if (!baris) return null;
    baris.izin = baris.izin.filter((item) => item !== izin);
    if (aktif) baris.izin.push(izin);
    return baris;
  }

  async semuaAset() {
    return this.asetBaris.map((a) => ({ ...a }));
  }

  async aset(kode: string) {
    return this.asetBaris.find((a) => a.kode === kode) ?? null;
  }

  async simpanAset(baris: BarisAset[]) {
    let masuk = 0;
    let diperbarui = 0;
    for (const item of baris) {
      const idx = this.asetBaris.findIndex((a) => a.kode === item.kode);
      if (idx === -1) {
        this.asetBaris.push({ ...item });
        masuk += 1;
      } else {
        this.asetBaris[idx] = { ...item };
        diperbarui += 1;
      }
    }
    return { masuk, diperbarui };
  }
}
