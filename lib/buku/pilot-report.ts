import { db } from "@/lib/db";

export type RingkasanEdisiPilot = {
  kodeBuku: string;
  dibuat: number;
  siap: number;
  aktif: number;
  batal: number;
};

/** Satu klaim sah = satu eksemplar, bukan satu akun ataupun satu judul. */
export async function ringkasanAktivasiBuku(lingkup: "pilot" | "produksi") {
  return db.$queryRaw<RingkasanEdisiPilot[]>`
    SELECT b.kode_buku AS "kodeBuku",
           count(*)::int AS dibuat,
           (count(*) FILTER (WHERE b.released_at IS NOT NULL AND NOT c.voided AND c.claimed_at IS NULL))::int AS siap,
           (count(*) FILTER (WHERE b.released_at IS NOT NULL AND NOT c.voided
              AND c.claimed_at IS NOT NULL AND c.claimed_by IS NOT NULL))::int AS aktif,
           (count(*) FILTER (WHERE c.voided))::int AS batal
      FROM bc_book_serial.batch b JOIN bc_book_serial.code c ON c.batch_id = b.id
     WHERE b.pilot = ${lingkup === "pilot"}
     GROUP BY b.kode_buku
     ORDER BY b.kode_buku`;
}

export function ringkasanAktivasiPilot() {
  return ringkasanAktivasiBuku("pilot");
}
