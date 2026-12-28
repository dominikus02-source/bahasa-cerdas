import manifestSD from "./manifest-sd.json";
import { normalisasiKodeBuku, cariAudioBuku } from "./audio";
import { cariKodeBukuSD, daftarKodeBukuSD } from "./indeks-sd";
import { cariKodeBukuMenengah, daftarKodeBukuMenengah } from "./indeks-menengah";

export type EdisiOriginal = "U" | "K" | "UK";
export type EdisiPemutar = "U" | "K";
export type JenisOriginal = "audio" | "video";
export type StatusOriginal = "UPLOADING" | "PENDING" | "VERIFIED" | "PUBLISHED" | "RETIRED" | "FAILED";
export type MimeOriginal = "video/mp4" | "audio/mpeg" | "audio/mp4" | "audio/wav";
export const MAX_MEDIA_BYTES = 32 * 1024 * 1024;
export const MAX_MEDIA_TOTAL_BYTES = 2 * 1024 * 1024 * 1024;
export const MEDIA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const MEDIA_SHA256 = /^[a-f0-9]{64}$/;
export const REVIEW_REFERENCE = /^[A-Za-z0-9_-]{6,80}$/;
const SPLIT_EDITION = new Set(["BC-SMP7-FANTASI-MODEL"]); // exact source U/KK differs

export interface KodeMediaAsli {
  kode: string; kelas: number; bagian: string; jenis: JenisOriginal; judul: string; edisi: EdisiOriginal;
  slots: readonly EdisiOriginal[];
}
export function cariKodeMediaAsli(raw: unknown): KodeMediaAsli | null {
  if (typeof raw !== "string" || normalisasiKodeBuku(raw) !== raw) return null;
  const row = cariKodeBukuMenengah(raw) ?? cariKodeBukuSD(raw);
  if (!row || (row.kategori !== "audio" && row.kategori !== "video")) return null;
  const slots: EdisiOriginal[] = row.edisi === "UK"
    ? SPLIT_EDITION.has(raw) ? ["U", "K"] : ["U", "K", "UK"]
    : [row.edisi];
  return { kode: row.kode, kelas: row.kelas, bagian: row.bagian, jenis: row.kategori,
    judul: "judul" in row && typeof row.judul === "string" ? row.judul : cariAudioBuku(row.kode)?.judul ?? (manifestSD as Record<string,string>)[row.kode] ?? (row.kategori === "audio" ? "Audio" : "Video") + " buku",
    edisi: row.edisi, slots };
}
export function daftarKodeMediaAsli(): KodeMediaAsli[] {
  return [...daftarKodeBukuSD(), ...daftarKodeBukuMenengah()].flatMap(e => {
    const entry = cariKodeMediaAsli(e.kode);
    return entry ? [entry] : [];
  });
}
export function edisiUnggah(entry: KodeMediaAsli, raw: unknown): EdisiOriginal | null {
  return typeof raw === "string" && entry.slots.includes(raw as EdisiOriginal) ? raw as EdisiOriginal : null;
}
export function edisiPemutar(entry: KodeMediaAsli, raw: unknown): EdisiPemutar | null {
  return (raw === "U" || raw === "K") && entry.slots.includes(raw) ? raw : null;
}
export function tipeMedia(jenis: JenisOriginal, raw: unknown): MimeOriginal | null {
  if (jenis === "video") return raw === "video/mp4" ? raw : null;
  return raw === "audio/mpeg" || raw === "audio/mp4" || raw === "audio/wav" ? raw : null;
}
export function ukuranMedia(raw: unknown): number | null {
  if (typeof raw !== "string" || !/^[1-9]\d{0,7}$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n <= MAX_MEDIA_BYTES ? n : null;
}
export type ActorMedia = { id: string; role: string; isFounder?: boolean | null };
export function mediaAdmin(a: ActorMedia | null | undefined): a is ActorMedia {
  return Boolean(a && (a.isFounder === true || a.role === "ADMIN"));
}
export function mediaMember(a: ActorMedia | null | undefined): a is ActorMedia {
  return Boolean(a && (a.isFounder === true || ["MURID","GURU","UMUM","ADMIN"].includes(a.role)));
}
export function sameOriginMutation(req: Request) {
  const origin = req.headers.get("origin");
  if (process.env.NODE_ENV === "production") {
    return origin === "https://www.bahasacerdas.com" || origin === "https://bahasacerdas.com";
  }
  try {
    const url = new URL(req.url);
    return origin === url.origin && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch { return false; }
}
export function acceptableReview(row: { uploadedBy: string; status: StatusOriginal; edisi: EdisiOriginal }, reviewer: ActorMedia, raw: unknown) {
  if (!mediaAdmin(reviewer) || row.status !== "PENDING" || reviewer.id === row.uploadedBy || !raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const o = raw as Record<string, unknown>;
  return typeof o.reviewReference === "string" && REVIEW_REFERENCE.test(o.reviewReference)
    && o.matchChecked === true && o.editionChecked === true && o.rightsChecked === true
    && o.privacyChecked === true && o.playbackChecked === true && (row.edisi !== "UK" || o.sharedChecked === true);
}
export function conflictingSlot(a: EdisiOriginal, b: EdisiOriginal) {
  return a !== b && (a === "UK" || b === "UK");
}
