import { cariKodeBukuSD, daftarKodeBukuSD, KATEGORI_SD, labelBagian, labelEdisi, type KodeBukuSD } from "../buku/indeks-sd"
import { kontenBukuInteraktif } from "../buku/status-sd"
import { cariAktivitasSD, cariJudulCetakSD } from "../buku/aktivitas-menengah"
import { cariPaketTkaSD } from "../buku/tka-sd"
import { cariVideoBuku } from "../buku/video-menengah"
import { cariNaskahBuku } from "../buku/audio-naskah"
import type { PilotGrade } from "./pilot"

export const JUNIOR_BOOK_PREVIEW = "/junior/pratinjau/buku"
export const juniorBookCode = /^BC-K[1-6]-(?:B[0-9]+|S[12])-[0-9]+$/
export type BookPreviewState = "primer" | "pendamping" | "indeks"
export function sdBookGrade(grade: PilotGrade): number | null {
  return /^K[1-6]$/.test(grade) ? Number(grade.slice(1)) : null
}
export function juniorBookEntry(kode: string): KodeBukuSD | null {
  return juniorBookCode.test(kode) ? cariKodeBukuSD(kode) : null
}

/** Safe metadata projection only: no answer keys, private media, class or pupil data. */
export function juniorBookMetadata(e: KodeBukuSD) {
  const c = kontenBukuInteraktif(e)
  const a = c.status !== "siap" ? cariAktivitasSD(e.kode) : undefined
  const v = c.status !== "siap" ? cariVideoBuku(e.kode) : undefined
  const n = c.status !== "siap" ? cariNaskahBuku(e.kode) : undefined
  const t = cariPaketTkaSD(e.kode)
  const state: BookPreviewState = c.status === "siap" ? "primer" :
    (v || n || t.length || (a && a.jenis !== "panduan")) ? "pendamping" : "indeks"
  return {
    kode: e.kode, kelas: e.kelas, bagian: labelBagian(e.bagian), kategori: e.kategori,
    kategoriLabel: KATEGORI_SD[e.kategori], edisi: labelEdisi(e.edisi),
    judul: cariJudulCetakSD(e.kode) ?? c.judul ?? KATEGORI_SD[e.kategori],
    state, audioReference: Boolean(n), videoReference: Boolean(v), tkaPackageCount: t.length,
  }
}
export function listJuniorBookMetadata(grade: PilotGrade, category = "", query = "") {
  const g = sdBookGrade(grade)
  if (!g) return []
  const q = query.trim().slice(0,80).toLocaleLowerCase("id")
  return daftarKodeBukuSD(g).map(juniorBookMetadata).filter(e=>
    (!category || e.kategori === category) &&
    (!q || [e.kode,e.judul,e.bagian,e.kategoriLabel].some(t=>t.toLocaleLowerCase("id").includes(q))))
}
export const BOOK_PREVIEW_STATE = {
  primer: "Materi primer di kode",
  pendamping: "Latihan pendamping di kode",
  indeks: "Kode terdaftar",
} as const
