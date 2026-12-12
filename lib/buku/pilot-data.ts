import { buatIdentitasEdisi } from "./book-editions";

export const BUKU_PILOT = {
  ...buatIdentitasEdisi(4, "UMUM"),
  katalog: "https://publikasi.bahasacerdas.com/buku/terang-kata-4-umum/",
  jumlah: 10,
} as const;

const WIB = 7 * 60 * 60 * 1000;
/** Tambah satu bulan kalender WIB tanpa melewati akhir bulan tujuan. */
export function satuBulanWib(d: Date) {
  const next = new Date(d.valueOf() + WIB);
  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const end = new Date(next);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  next.setUTCDate(Math.min(day, end.getUTCDate()));
  return new Date(next.valueOf() - WIB);
}
