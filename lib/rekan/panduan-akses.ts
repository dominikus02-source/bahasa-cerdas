import { adminRekan } from "./kebijakan";
import type { BarisAgen, PenggunaRekan } from "./tipe";

export type AksesPanduan =
  | { boleh: true }
  | { boleh: false; status: 401 | 403; pesan: string };

/** Panduan dan berkasnya hanya untuk rekan aktif dan admin. Sama dengan gerbang rak. */
export function bolehBukaPanduan(pengguna: PenggunaRekan | null, agen: BarisAgen | null): AksesPanduan {
  if (!pengguna) return { boleh: false, status: 401, pesan: "Masuk diperlukan." };
  if (adminRekan(pengguna) || agen?.status === "aktif") return { boleh: true };
  return { boleh: false, status: 403, pesan: "Akses rekan belum aktif." };
}
