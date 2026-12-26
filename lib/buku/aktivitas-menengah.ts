import type { KodeBukuMenengah } from "./indeks-menengah";
import smp from "./aktivitas-smp.json";
import sma from "./aktivitas-sma.json";
import sd from "./aktivitas-sd.json";
import manifest from "./manifest-sd.json";

type Base = { judul: string; deskripsi: string; catatan?: string };
export type PertanyaanBuku = { soal: string; stimulus?: string; pilihan: readonly string[]; jawaban: number; penjelasan: string };
export type RondeSusun = { soal: string; kartu: readonly string[]; urutan: readonly number[]; penjelasan: string };
export type KartuPilah = { teks: string; kategori: number; penjelasan: string };
export type AktivitasMenengah = Base & (
  | { jenis: "kuis"; questions: readonly PertanyaanBuku[] }
  | { jenis: "susun"; rounds: readonly RondeSusun[] }
  | { jenis: "pilah"; kategori: readonly string[]; kartu: readonly KartuPilah[] }
  | { jenis: "latihan"; prompt: string; contoh?: string | readonly string[] }
  | { jenis: "refleksi"; pertanyaan: readonly string[] }
  | { jenis: "kamus"; lema: readonly { kata: string; makna: string; contoh: string }[] }
  | { jenis: "panduan" }
);
const aktivitas = {...smp,...sma} as unknown as Readonly<Record<string,AktivitasMenengah>>;

const aktivitasSD=sd as unknown as Readonly<Record<string,AktivitasMenengah>>;
const judulSD=manifest as unknown as Readonly<Record<string,string>>;
export function cariAktivitasSD(kode:string){
  return Object.hasOwn(aktivitasSD,kode)?aktivitasSD[kode]:undefined;
}
export function cariJudulCetakSD(kode:string){return Object.hasOwn(judulSD,kode)?judulSD[kode]:undefined}
export function cariAktivitasMenengah(kode: string) {
  return Object.hasOwn(aktivitas,kode) ? aktivitas[kode] : undefined;
}
export function punyaAktivitasMenengah(e: KodeBukuMenengah) {
  const a = cariAktivitasMenengah(e.kode);
  return Boolean(a && a.jenis !== "panduan");
}
