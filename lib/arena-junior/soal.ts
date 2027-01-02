// Bentuk soal Arena Junior + penyaring kunci jawaban + penilai.
//
// ATURAN KERAS: `jawaban` tidak boleh pernah sampai ke klien. Semua yang
// dikirim ke browser harus lewat `sanitasiSoal()`, dan penilaian hanya
// dilakukan di server lewat `nilaiJawaban()`.

export type TipeSoal = "pilih-gambar" | "pilih-teks" | "pilih-kata" | "simak-audio" | "cerita-gambar"

export function mediaIdValid(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{32}$/.test(value)
}

export function jenisStimulusMedia(tipe: TipeSoal): "audio" | "frame" | null {
  return tipe === "simak-audio" ? "audio" : tipe === "cerita-gambar" ? "frame" : null
}

export type OpsiSoal = {
  id: string
  /** Teks pada tombol pilihan. Kosongkan bila opsi berupa gambar saja. */
  label?: string
  /** Existing public image path for legacy options only. */
  gambar?: string
  /** Opaque private illustration ID, mutually exclusive with gambar. */
  imageMediaId?: string
}

export type Soal = {
  id: string
  tipe: TipeSoal
  /** Kalimat perintah, dibacakan/ditampilkan besar. */
  perintah: string
  /** Teks besar yang jadi bahan soal (mis. huruf "A" atau sebuah kata). */
  sorot?: string
  /** Gambar acuan untuk soal "pilih-kata". */
  gambar?: string
  /** Opaque stimulus references. No filename, transcript, signed URL or key. */
  audioClipId?: string
  storyboardFrameIds?: string[]
  opsi: OpsiSoal[]
  jawaban: string
  /** Ditampilkan setelah dijawab, bahasa anak. */
  pembahasan?: string
}

export type IsiPelajaran = { versi: 1; soal: Soal[] }

export type SoalAman = Omit<Soal, "jawaban" | "pembahasan">

/** Bentuk `content` yang tersimpan di database belum tentu valid — cek dulu. */
export function bacaIsiPelajaran(content: unknown): IsiPelajaran | null {
  if (!content || typeof content !== "object") return null
  const isi = content as Partial<IsiPelajaran>
  if (isi.versi !== 1 || !Array.isArray(isi.soal) || isi.soal.length === 0) return null
  const semuaValid = isi.soal.every(
    (s) =>
      s && typeof s === "object" &&
      typeof s.id === "string" && s.id.length > 0 &&
      typeof s.perintah === "string" && s.perintah.trim().length > 0 &&
      (s.tipe === "pilih-gambar" || s.tipe === "pilih-teks" || s.tipe === "pilih-kata" || s.tipe === "simak-audio" || s.tipe === "cerita-gambar") &&
      // Media cannot silently degrade to a highlighted text/generic image.
      validasiStimulusMedia(s) &&
      Array.isArray(s.opsi) && s.opsi.length >= 2 && s.opsi.length <= HURUF_OPSI.length &&
      s.opsi.every(validasiOpsiMedia) &&
      opsiMediaUnik(s.opsi) &&
      new Set(s.opsi.map((o) => o.id)).size === s.opsi.length &&
      typeof s.jawaban === "string" && s.opsi.some((o) => o.id === s.jawaban),
  )
  if (!semuaValid || new Set(isi.soal.map((s) => s.id)).size !== isi.soal.length) return null
  return isi as IsiPelajaran
}

/** A private image never falls back to public gambar. Existing legacy
 * options which do not reference private media keep their original schema. */
export function validasiOpsiMedia(o: OpsiSoal): boolean {
  if (!o || typeof o !== "object" || typeof o.id !== "string" || !o.id.length) return false
  if (o.imageMediaId !== undefined) {
    return mediaIdValid(o.imageMediaId) && o.gambar === undefined &&
      (o.label === undefined || typeof o.label === "string")
  }
  return typeof o.label === "string" || typeof o.gambar === "string"
}

export function opsiMediaUnik(opsi: readonly OpsiSoal[]): boolean {
  const ids = opsi.filter(o => o && mediaIdValid(o.imageMediaId)).map(o => o.imageMediaId)
  return new Set(ids).size === ids.length
}

/** A media question must not contain a text/image fallback of its stimulus.
 * Editorial review still verifies the instruction/options do not transcribe
 * the actual stimulus or unintentionally reveal the answer.
 */
export function validasiStimulusMedia(s: Soal): boolean {
  if (s.tipe === "simak-audio") {
    return mediaIdValid(s.audioClipId) && s.storyboardFrameIds === undefined &&
      s.sorot === undefined && s.gambar === undefined
  }
  if (s.tipe === "cerita-gambar") {
    return s.audioClipId === undefined && s.sorot === undefined && s.gambar === undefined &&
      Array.isArray(s.storyboardFrameIds) &&
      s.storyboardFrameIds.length >= 2 && s.storyboardFrameIds.length <= 5 &&
      s.storyboardFrameIds.every(mediaIdValid) &&
      new Set(s.storyboardFrameIds).size === s.storyboardFrameIds.length
  }
  return s.audioClipId === undefined && s.storyboardFrameIds === undefined
}

export type ReferensiMedia = { id: string; kind: "audio" | "frame" }

export function mediaDalamSoal(soal: readonly SoalAman[]): ReferensiMedia[] {
  return soal.flatMap<ReferensiMedia>((s) => {
    const stimulus: ReferensiMedia[] =
      s.tipe === "simak-audio" && mediaIdValid(s.audioClipId) ? [{ id: s.audioClipId, kind: "audio" }] :
      s.tipe === "cerita-gambar" && Array.isArray(s.storyboardFrameIds)
        ? s.storyboardFrameIds.filter(mediaIdValid).map((id) => ({ id, kind: "frame" })) : []
    const optionFrames: ReferensiMedia[] = s.opsi.filter(o => mediaIdValid(o.imageMediaId))
      .map(o => ({ id: o.imageMediaId!, kind: "frame" }))
    return [...stimulus, ...optionFrames]
  })
}

/** Explicit allowlist, so extra scoring/answer flags in stored JSON cannot
 * accidentally survive sanitization of a question or its nested options. */
export function sanitasiSoal(soal: Soal[]): SoalAman[] {
  return soal.map((s) => ({
    id: s.id, tipe: s.tipe, perintah: s.perintah,
    ...(s.tipe === "simak-audio" && mediaIdValid(s.audioClipId) ? { audioClipId: s.audioClipId } : {}),
    ...(s.tipe === "cerita-gambar" && Array.isArray(s.storyboardFrameIds) && s.storyboardFrameIds.every(mediaIdValid)
      ? { storyboardFrameIds: [...s.storyboardFrameIds] } : {}),
    ...(typeof s.sorot === "string" ? { sorot: s.sorot } : {}),
    ...(typeof s.gambar === "string" ? { gambar: s.gambar } : {}),
    opsi: s.opsi.map((o) => ({
      id: o.id,
      ...(typeof o.label === "string" ? { label: o.label } : {}),
      ...(mediaIdValid(o.imageMediaId) ? { imageMediaId: o.imageMediaId } : {}),
      ...(o.imageMediaId === undefined && typeof o.gambar === "string" ? { gambar: o.gambar } : {}),
    })),
  }))
}

/** PRNG deterministik (mulberry32) dengan benih dari teks. */
function prng(benih: string) {
  let h = 1779033703 ^ benih.length
  for (let i = 0; i < benih.length; i++) {
    h = Math.imul(h ^ benih.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  let a = h >>> 0
  return () => {
    a += 0x6d2b79f5
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const HURUF_OPSI = ["a", "b", "c", "d", "e"]

/**
 * Mengacak urutan opsi DAN menomori ulang id-nya, deterministik dari `benih`.
 *
 * Dipakai dua kali dengan tujuan berbeda:
 *  1. Saat seed — supaya kunci tidak selalu opsi pertama di database.
 *  2. Saat menyajikan soal ke murid, dengan benih yang memuat nomor percobaan —
 *     supaya kunci yang terlihat pada percobaan ke-N tidak berlaku lagi di
 *     percobaan ke-N+1. Tanpa ini, murid bisa menjawab asal, membaca kunci dari
 *     pembahasan, lalu mengulang dengan jawaban contekan.
 */
export function acakOpsi(soal: Soal[], benih: string): Soal[] {
  return soal.map((s, indeks) => {
    const rng = prng(`${benih}:${s.id}:${indeks}`)
    const opsi = [...s.opsi]
    for (let i = opsi.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      ;[opsi[i], opsi[j]] = [opsi[j], opsi[i]]
    }
    const posisiBenar = opsi.findIndex((o) => o.id === s.jawaban)
    return {
      ...s,
      opsi: opsi.map((o, i) => ({ ...o, id: HURUF_OPSI[i] })),
      jawaban: HURUF_OPSI[posisiBenar],
    }
  })
}

/** Benih pengacakan untuk satu percobaan milik satu murid. */
export function benihPercobaan(userId: string, lessonId: string, percobaan: number) {
  return `${userId}|${lessonId}|${percobaan}`
}

export const NILAI_LULUS = 70

export function bintangDari(nilai: number) {
  if (nilai >= 95) return 3
  if (nilai >= 85) return 2
  if (nilai >= NILAI_LULUS) return 1
  return 0
}

export type HasilPenilaian = {
  nilai: number
  benar: number
  total: number
  lulus: boolean
  bintang: number
  rincian: Array<{ soalId: string; benar: boolean; jawabanBenar: string; pembahasan?: string }>
}

/**
 * Menilai jawaban murid. Satu-satunya tempat kunci jawaban dibandingkan.
 * Soal yang tidak dijawab dihitung salah.
 */
export function nilaiJawaban(soal: Soal[], jawabanMurid: Record<string, unknown>): HasilPenilaian {
  const rincian = soal.map((s) => {
    const dijawab = jawabanMurid[s.id]
    const benar = typeof dijawab === "string" && dijawab === s.jawaban
    return { soalId: s.id, benar, jawabanBenar: s.jawaban, pembahasan: s.pembahasan }
  })

  const benar = rincian.filter((r) => r.benar).length
  const total = soal.length
  const nilai = total > 0 ? Math.round((benar / total) * 100) : 0

  return { nilai, benar, total, lulus: nilai >= NILAI_LULUS, bintang: bintangDari(nilai), rincian }
}
