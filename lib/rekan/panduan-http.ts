import { HEADER_PRIVAT } from "./http";
import { bolehBukaPanduan } from "./panduan-akses";
import { berkasPanduan } from "./panduan-berkas";
import type { TokoRekan } from "./toko";
import type { PenggunaRekan } from "./tipe";

export type KonteksPanduan = {
  pengguna: PenggunaRekan | null;
  toko: TokoRekan;
  bacaPdf: (kode: string) => Promise<Buffer | null>;
  unduh: boolean;
};

/** GET /api/rekan/panduan/<kode>. Identitas hanya dari sesi; izin diperiksa di server setiap permintaan. */
export async function layaniBerkasPanduan(kode: string, ctx: KonteksPanduan): Promise<Response> {
  const tolak = (status: number, pesan: string) =>
    new Response(JSON.stringify({ pesan }), {
      status,
      headers: { ...HEADER_PRIVAT, "Content-Type": "application/json; charset=utf-8" },
    });
  if (!ctx.pengguna) return tolak(401, "Masuk diperlukan.");
  const agen = await ctx.toko.agen(ctx.pengguna.id);
  const akses = bolehBukaPanduan(ctx.pengguna, agen);
  if (!akses.boleh) return tolak(akses.status, akses.pesan);
  const berkas = berkasPanduan(kode);
  if (!berkas) return tolak(404, "Berkas tidak ditemukan.");
  const bytes = await ctx.bacaPdf(berkas.kode);
  if (!bytes) return tolak(404, "Berkas belum tersedia.");
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      ...HEADER_PRIVAT,
      "Content-Type": "application/pdf",
      "Content-Disposition": `${ctx.unduh ? "attachment" : "inline"}; filename="${berkas.unduhan}"`,
    },
  });
}
