import { bolehAmbilBerkas, bolehLihat, adminRekan, modeDariUrl, nomorHalaman, pesanStatus, saringRak, saringanDariUrl } from "./kebijakan";
import { metaPublik, type IzinRekan, type PenggunaRekan, type StatusAgen } from "./tipe";
import type { TokoRekan } from "./toko";

export const HEADER_PRIVAT: Record<string, string> = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "Content-Disposition": "inline",
};

export type Hasil =
  | { jenis: "json"; status: number; tubuh: unknown }
  | { jenis: "jpeg"; tubuh: Buffer };

export type Aksi =
  | { nama: "saya" }
  | { nama: "ajukan" }
  | { nama: "rak" }
  | { nama: "meta"; kode: string }
  | { nama: "halaman"; kode: string; n: string }
  | { nama: "admin-agen" }
  | { nama: "admin-status" }
  | { nama: "admin-izin" };

export type Konteks = {
  url: URL;
  tubuh: unknown;
  pengguna: PenggunaRekan | null;
  toko: TokoRekan;
  baca: (objek: string, n: number) => Promise<Buffer | null>;
};

const IZIN: readonly IzinRekan[] = ["buku_guru", "kunci_jawaban", "catatan_presenter"];
const STATUS: readonly StatusAgen[] = ["menunggu", "aktif", "dicabut"];

export function keResponse(hasil: Hasil): Response {
  const header = { ...HEADER_PRIVAT };
  if (hasil.jenis === "jpeg") {
    header["Content-Type"] = "image/jpeg";
    return new Response(new Uint8Array(hasil.tubuh), { status: 200, headers: header });
  }
  header["Content-Type"] = "application/json; charset=utf-8";
  return new Response(JSON.stringify(hasil.tubuh), { status: hasil.status, headers: header });
}

export async function tanganiRekan(aksi: Aksi, ctx: Konteks): Promise<Hasil> {
  if (aksi.nama === "saya") return saya(ctx);
  if (aksi.nama === "ajukan") return ajukan(ctx);
  if (aksi.nama === "rak") return rak(ctx);
  if (aksi.nama === "meta") return meta(aksi.kode, ctx);
  if (aksi.nama === "halaman") return halaman(aksi.kode, aksi.n, ctx);
  if (aksi.nama === "admin-agen") return daftarAdmin(ctx);
  if (aksi.nama === "admin-status") return ubahStatus(ctx);
  return ubahIzin(ctx);
}

function json(status: number, tubuh: unknown): Hasil {
  return { jenis: "json", status, tubuh };
}

async function saya(ctx: Konteks): Promise<Hasil> {
  if (!ctx.pengguna) return json(401, { pesan: "Masuk diperlukan." });
  const agen = await ctx.toko.agen(ctx.pengguna.id);
  return json(200, {
    admin: adminRekan(ctx.pengguna),
    status: agen?.status ?? null,
    nama: agen?.nama ?? ctx.pengguna.fullName ?? "",
    sekolah: agen?.sekolah ?? null,
    izin: agen?.izin ?? [],
  });
}

async function ajukan(ctx: Konteks): Promise<Hasil> {
  if (!ctx.pengguna) return json(401, { pesan: "Masuk diperlukan." });
  const ada = await ctx.toko.agen(ctx.pengguna.id);
  if (ada) return json(200, { status: ada.status, nama: ada.nama, sekolah: ada.sekolah });
  const tubuh = objek(ctx.tubuh);
  const nama = teks(tubuh?.nama, 2, 120);
  if (!nama) return json(400, { pesan: "Nama wajib diisi." });
  const sekolah = tubuh?.sekolah == null || tubuh.sekolah === "" ? null : teks(tubuh.sekolah, 2, 160);
  if (tubuh?.sekolah && !sekolah) return json(400, { pesan: "Nama sekolah terlalu panjang." });
  const baru = await ctx.toko.ajukan(ctx.pengguna.id, nama, sekolah, ctx.pengguna.email ?? null);
  return json(200, { status: baru.status, nama: baru.nama, sekolah: baru.sekolah });
}

async function rak(ctx: Konteks): Promise<Hasil> {
  const gerbang = await gerbangRak(ctx);
  if (gerbang.hasil) return gerbang.hasil;
  const mode = modeDariUrl(ctx.url);
  const butir = saringRak(await ctx.toko.semuaAset(), saringanDariUrl(ctx.url), (aset) => {
    return bolehLihat(ctx.pengguna, gerbang.agen, aset, mode).boleh;
  }).map(metaPublik);
  return json(200, { butir, mode });
}

async function meta(kode: string, ctx: Konteks): Promise<Hasil> {
  const { agen, aset, putusan } = await putuskan(kode, ctx);
  if (!putusan.boleh) return json(putusan.status, { pesan: putusan.pesan });
  if (!aset) return json(404, { pesan: "Materi tidak ditemukan." });
  void agen;
  return json(200, metaPublik(aset));
}

async function halaman(kode: string, nTeks: string, ctx: Konteks): Promise<Hasil> {
  const { aset, putusan } = await putuskan(kode, ctx);
  if (!putusan.boleh) return json(putusan.status, { pesan: putusan.pesan });
  if (!aset) return json(404, { pesan: "Materi tidak ditemukan." });
  if (aset.status !== "siap" || !aset.objek || aset.jumlah === null) {
    return json(200, { status: aset.status, pesan: pesanStatus(aset.status) });
  }
  const n = nomorHalaman(nTeks, aset.jumlah);
  if (n === null) return json(404, { pesan: "Posisi tidak ada." });
  const bytes = await ctx.baca(aset.objek, n);
  if (!bytes) return json(200, { status: "berkas_tidak_ada", pesan: pesanStatus("berkas_tidak_ada") });
  return { jenis: "jpeg", tubuh: bytes };
}

async function daftarAdmin(ctx: Konteks): Promise<Hasil> {
  if (!ctx.pengguna) return json(401, { pesan: "Masuk diperlukan." });
  if (!adminRekan(ctx.pengguna)) return json(403, { pesan: "Hanya admin." });
  const agen = await ctx.toko.daftarAgen();
  return json(200, {
    agen: agen.map((a) => ({
      userId: a.userId,
      nama: a.nama,
      sekolah: a.sekolah,
      email: a.email,
      status: a.status,
      izin: a.izin,
    })),
  });
}

async function ubahStatus(ctx: Konteks): Promise<Hasil> {
  const cek = adminSaja(ctx);
  if (cek) return cek;
  const tubuh = objek(ctx.tubuh);
  const userId = idAman(tubuh?.userId);
  const status = teks(tubuh?.status, 4, 12);
  if (!userId || !status || !(STATUS as readonly string[]).includes(status)) {
    return json(400, { pesan: "Data status tidak sah." });
  }
  const baru = await ctx.toko.ubahStatus(userId, status as StatusAgen, ctx.pengguna!.id);
  if (!baru) return json(404, { pesan: "Pengajuan tidak ditemukan." });
  return json(200, { userId: baru.userId, status: baru.status });
}

async function ubahIzin(ctx: Konteks): Promise<Hasil> {
  const cek = adminSaja(ctx);
  if (cek) return cek;
  const tubuh = objek(ctx.tubuh);
  const userId = idAman(tubuh?.userId);
  const izin = teks(tubuh?.izin, 4, 32);
  if (!userId || !izin || !(IZIN as readonly string[]).includes(izin) || typeof tubuh?.aktif !== "boolean") {
    return json(400, { pesan: "Data izin tidak sah." });
  }
  const baru = await ctx.toko.ubahIzin(userId, izin as IzinRekan, tubuh.aktif);
  if (!baru) return json(404, { pesan: "Pengajuan tidak ditemukan." });
  return json(200, { userId: baru.userId, izin: baru.izin });
}

function adminSaja(ctx: Konteks): Hasil | null {
  if (!ctx.pengguna) return json(401, { pesan: "Masuk diperlukan." });
  if (!adminRekan(ctx.pengguna)) return json(403, { pesan: "Hanya admin." });
  return null;
}

async function gerbangRak(ctx: Konteks): Promise<{ hasil: Hasil | null; agen: Awaited<ReturnType<TokoRekan["agen"]>> }> {
  if (!ctx.pengguna) return { hasil: json(401, { pesan: "Masuk diperlukan." }), agen: null };
  const agen = await ctx.toko.agen(ctx.pengguna.id);
  if (!adminRekan(ctx.pengguna) && agen?.status !== "aktif") {
    return { hasil: json(403, { pesan: "Akses rekan belum aktif." }), agen };
  }
  return { hasil: null, agen };
}

async function putuskan(kode: string, ctx: Konteks) {
  if (!ctx.pengguna) {
    return { agen: null, aset: null, putusan: bolehAmbilBerkas(null, null, null, modeDariUrl(ctx.url)) };
  }
  const agen = await ctx.toko.agen(ctx.pengguna.id);
  const bolehCari = adminRekan(ctx.pengguna) || agen?.status === "aktif";
  const aset = bolehCari && kodeAman(kode) ? await ctx.toko.aset(kode) : null;
  const putusan = bolehAmbilBerkas(ctx.pengguna, agen, aset, modeDariUrl(ctx.url));
  return { agen, aset, putusan };
}

function kodeAman(kode: string): boolean {
  return /^[A-Z0-9][A-Z0-9-]{2,80}$/.test(kode);
}

function idAman(nilai: unknown): string | null {
  if (typeof nilai !== "string" || !/^[A-Za-z0-9_-]{4,40}$/.test(nilai)) return null;
  return nilai;
}

function objek(nilai: unknown): Record<string, unknown> | null {
  if (!nilai || typeof nilai !== "object" || Array.isArray(nilai)) return null;
  return nilai as Record<string, unknown>;
}

function teks(nilai: unknown, min: number, max: number): string | null {
  if (typeof nilai !== "string") return null;
  const hasil = nilai.trim();
  if (hasil.length < min || hasil.length > max || /[\u0000-\u001f\u007f]/.test(hasil)) return null;
  return hasil;
}
