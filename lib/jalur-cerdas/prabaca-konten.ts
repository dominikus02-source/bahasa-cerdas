/**
 * Isi Level 1 Jalur Cerdas untuk anak pra-baca.
 * Sumber tampilan dan kunci jawaban. Baris LearningUnit di database tidak diganti id-nya.
 */

export type TipePraBaca =
  | "ketuk-huruf"
  | "dengar-pilih"
  | "hitung"
  | "susun-suku"
  | "dengar-gambar"
  | "dengar-frasa"

export interface OpsiPraBaca {
  id: string
  ucap: string
  huruf?: string
  angka?: string
  /** webp junior atau kunci gambar SVG di komponen. */
  gambar?: string
}

export interface SoalPraBaca {
  id: string
  tipe: TipePraBaca
  ucap: string
  jawaban: string
  opsi?: OpsiPraBaca[]
  /** Untuk hitung: banyak benda yang diketuk. */
  jumlah?: number
  benda?: "bintang" | "apel" | "bola"
  suku?: OpsiPraBaca[]
  gambarHasil?: string
}

export interface UnitPraBaca {
  /** Judul yang tampil. */
  judul: string
  ringkas: string
  /** Judul lama di database, tetap dikenali. */
  judulLama: string[]
  soal: SoalPraBaca[]
}

const H = (id: string, huruf: string, ucap: string): OpsiPraBaca => ({ id, huruf, ucap })

export const UNIT_PRABACA: UnitPraBaca[] = [
  {
    judul: "Mengenal Huruf Vokal dan Bunyi",
    ringkas: "Dengar bunyinya, lalu ketuk hurufnya.",
    judulLama: ["Mengenal Bunyi dan Huruf", "Mengenal Huruf Vokal dan Bunyi"],
    soal: [
      { id: "l1u1q1", tipe: "ketuk-huruf", ucap: "Ini huruf a.", jawaban: "a", opsi: [H("a", "a", "Huruf a.")] },
      { id: "l1u1q2", tipe: "ketuk-huruf", ucap: "Ini huruf i.", jawaban: "i", opsi: [H("i", "i", "Huruf i.")] },
      { id: "l1u1q3", tipe: "ketuk-huruf", ucap: "Ini huruf u.", jawaban: "u", opsi: [H("u", "u", "Huruf u.")] },
      { id: "l1u1q4", tipe: "ketuk-huruf", ucap: "Ini huruf o.", jawaban: "o", opsi: [H("o", "o", "Huruf o.")] },
      {
        id: "l1u1q5",
        tipe: "dengar-pilih",
        ucap: "Ketuk huruf a.",
        jawaban: "a",
        opsi: [H("a", "a", "Huruf a."), H("i", "i", "Huruf i."), H("u", "u", "Huruf u.")],
      },
      {
        id: "l1u1q6",
        tipe: "dengar-pilih",
        ucap: "Ketuk huruf u.",
        jawaban: "u",
        opsi: [H("o", "o", "Huruf o."), H("u", "u", "Huruf u."), H("i", "i", "Huruf i.")],
      },
      {
        id: "l1u1q7",
        tipe: "dengar-pilih",
        ucap: "Huruf e, seperti pada kata bebek. Ketuk huruf e.",
        jawaban: "e",
        opsi: [H("e", "e", "Huruf e."), H("a", "a", "Huruf a."), H("o", "o", "Huruf o.")],
      },
    ],
  },
  {
    judul: "Mengenal Huruf Konsonan dan Pasangan",
    ringkas: "Huruf kecil dan huruf besar. Dengar, lalu ketuk.",
    judulLama: ["Huruf Vokal dan Konsonan", "Mengenal Huruf Konsonan dan Pasangan"],
    soal: [
      { id: "l1u2q1", tipe: "ketuk-huruf", ucap: "Ini huruf m.", jawaban: "m", opsi: [H("m", "m", "Huruf m.")] },
      { id: "l1u2q2", tipe: "ketuk-huruf", ucap: "Ini huruf s.", jawaban: "s", opsi: [H("s", "s", "Huruf s.")] },
      {
        id: "l1u2q3",
        tipe: "dengar-pilih",
        ucap: "Huruf b kecil dan huruf B besar. Ketuk huruf b.",
        jawaban: "b",
        opsi: [H("b", "b", "Huruf b kecil."), H("B", "B", "Huruf B besar."), H("p", "p", "Huruf p.")],
      },
      {
        id: "l1u2q4",
        tipe: "dengar-gambar",
        ucap: "Bola. Ketuk bola.",
        jawaban: "bola",
        opsi: [
          { id: "bola", ucap: "Bola.", gambar: "bola" },
          { id: "sapi", ucap: "Sapi.", gambar: "/junior/soal/hewan/sapi.webp" },
          { id: "buku", ucap: "Buku.", gambar: "buku" },
        ],
      },
      {
        id: "l1u2q5",
        tipe: "dengar-gambar",
        ucap: "Sapi. Ketuk sapi.",
        jawaban: "sapi",
        opsi: [
          { id: "kucing", ucap: "Kucing.", gambar: "/junior/soal/hewan/kucing.webp" },
          { id: "sapi", ucap: "Sapi.", gambar: "/junior/soal/hewan/sapi.webp" },
          { id: "bola", ucap: "Bola.", gambar: "bola" },
        ],
      },
      {
        id: "l1u2q6",
        tipe: "dengar-pilih",
        ucap: "Ketuk huruf k.",
        jawaban: "k",
        opsi: [H("k", "k", "Huruf k."), H("r", "r", "Huruf r."), H("t", "t", "Huruf t.")],
      },
      {
        id: "l1u2q7",
        tipe: "dengar-pilih",
        ucap: "Ketuk huruf n.",
        jawaban: "n",
        opsi: [H("d", "d", "Huruf d."), H("l", "l", "Huruf l."), H("n", "n", "Huruf n.")],
      },
    ],
  },
  {
    judul: "Mengenal Angka 0 sampai 20",
    ringkas: "Ketuk bendanya, lalu pilih angkanya.",
    judulLama: ["Suku Kata Sederhana", "Mengenal Angka 0 sampai 20"],
    soal: [
      { id: "l1u3q1", tipe: "hitung", ucap: "Tidak ada bintang. Angkanya nol.", jawaban: "0", jumlah: 0, benda: "bintang" },
      { id: "l1u3q2", tipe: "hitung", ucap: "Ketuk bintangnya. Hitung bersama.", jawaban: "2", jumlah: 2, benda: "bintang" },
      { id: "l1u3q3", tipe: "hitung", ucap: "Ketuk apelnya satu per satu.", jawaban: "3", jumlah: 3, benda: "apel" },
      {
        id: "l1u3q4",
        tipe: "dengar-pilih",
        ucap: "Ada lima bola. Ketuk angka lima.",
        jawaban: "5",
        opsi: [H("3", "3", "Angka tiga."), H("5", "5", "Angka lima."), H("8", "8", "Angka delapan.")],
      },
      {
        id: "l1u3q5",
        tipe: "dengar-pilih",
        ucap: "Ketuk angka sepuluh.",
        jawaban: "10",
        opsi: [H("9", "9", "Angka sembilan."), H("10", "10", "Angka sepuluh."), H("12", "12", "Angka dua belas.")],
      },
      {
        id: "l1u3q6",
        tipe: "dengar-pilih",
        ucap: "Ketuk angka sebelas.",
        jawaban: "11",
        opsi: [H("11", "11", "Angka sebelas."), H("12", "12", "Angka dua belas."), H("20", "20", "Angka dua puluh.")],
      },
      {
        id: "l1u3q7",
        tipe: "dengar-pilih",
        ucap: "Ketuk angka dua puluh.",
        jawaban: "20",
        opsi: [H("15", "15", "Angka lima belas."), H("18", "18", "Angka delapan belas."), H("20", "20", "Angka dua puluh.")],
      },
    ],
  },
  {
    judul: "Suku Kata dan Kata Pendek",
    ringkas: "Ketuk dua suku kata. Jadilah sebuah kata.",
    judulLama: ["Membaca Kata Pendek", "Suku Kata dan Kata Pendek"],
    soal: [
      suku("l1u4q1", "Susun bola.", "bo+la", "bola", [
        { id: "bo", ucap: "Suku kata bo." },
        { id: "la", ucap: "Suku kata la." },
        { id: "su", ucap: "Suku kata su." },
      ]),
      suku("l1u4q2", "Susun buku.", "bu+ku", "buku", [
        { id: "bu", ucap: "Suku kata bu." },
        { id: "ku", ucap: "Suku kata ku." },
        { id: "ma", ucap: "Suku kata ma." },
      ]),
      suku("l1u4q3", "Susun mata.", "ma+ta", "mata", [
        { id: "ma", ucap: "Suku kata ma." },
        { id: "ta", ucap: "Suku kata ta." },
        { id: "ki", ucap: "Suku kata ki." },
      ]),
      suku("l1u4q4", "Susun susu.", "su+su", "susu", [
        { id: "su", ucap: "Suku kata su." },
        { id: "pi", ucap: "Suku kata pi." },
      ]),
      suku("l1u4q5", "Susun ibu.", "i+bu", "ibu", [
        { id: "i", ucap: "Suku kata i." },
        { id: "bu", ucap: "Suku kata bu." },
        { id: "ka", ucap: "Suku kata ka." },
      ]),
      suku("l1u4q6", "Susun kaki.", "ka+ki", "kaki", [
        { id: "ka", ucap: "Suku kata ka." },
        { id: "ki", ucap: "Suku kata ki." },
        { id: "la", ucap: "Suku kata la." },
      ]),
      suku("l1u4q7", "Susun sapi.", "sa+pi", "/junior/soal/hewan/sapi.webp", [
        { id: "sa", ucap: "Suku kata sa." },
        { id: "pi", ucap: "Suku kata pi." },
        { id: "bo", ucap: "Suku kata bo." },
      ]),
    ],
  },
  {
    judul: "Mendengar dan Memilih Kata",
    ringkas: "Dengar katanya, lalu ketuk gambarnya.",
    judulLama: ["Mendengar dan Memilih Kata"],
    soal: [
      gambar("l1u5q1", "Kucing. Ketuk kucing.", "kucing", [
        ["kucing", "Kucing.", "/junior/soal/hewan/kucing.webp"],
        ["sapi", "Sapi.", "/junior/soal/hewan/sapi.webp"],
        ["bebek", "Bebek.", "/junior/soal/hewan/bebek.webp"],
      ]),
      gambar("l1u5q2", "Bebek. Ketuk bebek.", "bebek", [
        ["gajah", "Gajah.", "/junior/soal/hewan/gajah.webp"],
        ["bebek", "Bebek.", "/junior/soal/hewan/bebek.webp"],
        ["kucing", "Kucing.", "/junior/soal/hewan/kucing.webp"],
      ]),
      gambar("l1u5q3", "Jeruk. Ketuk jeruk.", "jeruk", [
        ["mangga", "Mangga.", "/junior/soal/buah/mangga.webp"],
        ["semangka", "Semangka.", "/junior/soal/buah/semangka.webp"],
        ["jeruk", "Jeruk.", "/junior/soal/buah/jeruk.webp"],
      ]),
      gambar("l1u5q4", "Mangga. Ketuk mangga.", "mangga", [
        ["jeruk", "Jeruk.", "/junior/soal/buah/jeruk.webp"],
        ["mangga", "Mangga.", "/junior/soal/buah/mangga.webp"],
        ["semangka", "Semangka.", "/junior/soal/buah/semangka.webp"],
      ]),
      gambar("l1u5q5", "Sapi. Ketuk sapi.", "sapi", [
        ["sapi", "Sapi.", "/junior/soal/hewan/sapi.webp"],
        ["gajah", "Gajah.", "/junior/soal/hewan/gajah.webp"],
        ["bebek", "Bebek.", "/junior/soal/hewan/bebek.webp"],
      ]),
      gambar("l1u5q6", "Semangka. Ketuk semangka.", "semangka", [
        ["jeruk", "Jeruk.", "/junior/soal/buah/jeruk.webp"],
        ["semangka", "Semangka.", "/junior/soal/buah/semangka.webp"],
        ["mangga", "Mangga.", "/junior/soal/buah/mangga.webp"],
      ]),
      gambar("l1u5q7", "Gajah. Ketuk gajah.", "gajah", [
        ["kucing", "Kucing.", "/junior/soal/hewan/kucing.webp"],
        ["sapi", "Sapi.", "/junior/soal/hewan/sapi.webp"],
        ["gajah", "Gajah.", "/junior/soal/hewan/gajah.webp"],
      ]),
    ],
  },
  {
    judul: "Mengenal Frasa Sederhana",
    ringkas: "Dengar frasanya, lalu ketuk gambarnya.",
    judulLama: ["Latihan Cepat Level 1", "Mengenal Frasa Sederhana"],
    soal: [
      frasa("l1u6q1", "Bola merah.", "bola-merah", ["bola-merah", "buku-biru", "dua-apel"]),
      frasa("l1u6q2", "Dua apel.", "dua-apel", ["tiga-bintang", "dua-apel", "buku-biru"]),
      frasa("l1u6q3", "Ibu baca.", "ibu-baca", ["kucing-tidur", "ibu-baca", "bola-merah"]),
      frasa("l1u6q4", "Kucing tidur.", "kucing-tidur", ["ibu-baca", "tiga-bintang", "kucing-tidur"]),
      frasa("l1u6q5", "Buku biru.", "buku-biru", ["bola-merah", "buku-biru", "dua-apel"]),
      frasa("l1u6q6", "Tiga bintang.", "tiga-bintang", ["dua-apel", "kucing-tidur", "tiga-bintang"]),
      frasa("l1u6q7", "Bola merah.", "bola-merah", ["tiga-bintang", "ibu-baca", "bola-merah"]),
    ],
  },
]

function suku(id: string, ucap: string, jawaban: string, gambarHasil: string, sukuOpsi: OpsiPraBaca[]): SoalPraBaca {
  return { id, tipe: "susun-suku", ucap, jawaban, gambarHasil, suku: sukuOpsi }
}

function gambar(
  id: string,
  ucap: string,
  jawaban: string,
  opsi: [string, string, string][],
): SoalPraBaca {
  return {
    id,
    tipe: "dengar-gambar",
    ucap,
    jawaban,
    opsi: opsi.map(([oid, ucapan, berkas]) => ({ id: oid, ucap: ucapan, gambar: berkas })),
  }
}

function frasa(id: string, ucap: string, jawaban: string, opsi: string[]): SoalPraBaca {
  const ucapan: Record<string, string> = {
    "bola-merah": "Bola merah.",
    "dua-apel": "Dua apel.",
    "ibu-baca": "Ibu baca.",
    "kucing-tidur": "Kucing tidur.",
    "buku-biru": "Buku biru.",
    "tiga-bintang": "Tiga bintang.",
  }
  return {
    id,
    tipe: "dengar-frasa",
    ucap,
    jawaban,
    opsi: opsi.map((oid) => ({ id: oid, ucap: ucapan[oid] || oid, gambar: oid })),
  }
}

export const KLIP_BERSAMA: { id: string; ucap: string }[] = [
  { id: "mulai", ucap: "Ayo mulai. Dengarkan, lalu ketuk." },
  { id: "hebat", ucap: "Hebat!" },
  { id: "coba", ucap: "Coba lagi, dengarkan ya." },
  { id: "selesai", ucap: "Kamu hebat. Yuk lanjut." },
  { id: "satu", ucap: "Satu." },
  { id: "dua", ucap: "Dua." },
  { id: "tiga", ucap: "Tiga." },
]

export function urlAudioL1(id: string): string {
  return `/audio/jalur-cerdas/l1/${id}.mp3`
}

export function idAudioDariUcap(ucap: string): string {
  const bersih = ucap
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80)
  return bersih || "kosong"
}

export function unitPraBaca(judul: string): UnitPraBaca | null {
  return UNIT_PRABACA.find((u) => u.judul === judul || u.judulLama.includes(judul)) ?? null
}

export function judulTampilanL1(judulDb: string): string | null {
  return unitPraBaca(judulDb)?.judul ?? null
}

/** Semua klip unik yang harus ada di disk. */
export function klipLevel1(): { id: string; ucap: string }[] {
  const peta = new Map<string, string>()
  for (const k of KLIP_BERSAMA) peta.set(k.id, k.ucap)
  for (const unit of UNIT_PRABACA) {
    for (const soal of unit.soal) {
      peta.set(idAudioDariUcap(soal.ucap), soal.ucap)
      for (const opsi of [...(soal.opsi ?? []), ...(soal.suku ?? [])]) {
        peta.set(idAudioDariUcap(opsi.ucap), opsi.ucap)
      }
    }
  }
  return [...peta.entries()].map(([id, ucap]) => ({ id, ucap }))
}

export function soalUntukKlien(soal: SoalPraBaca[]) {
  return soalDenganKunci(soal).map((item) => {
    const { jawaban: _jawaban, ...aman } = item
    return aman
  })
}

const GAMBAR_HURUF: Record<string, string> = {
  a: "apel",
  i: "ikan",
  u: "ular",
  o: "orang",
  e: "/junior/soal/hewan/bebek.webp",
  m: "/junior/soal/buah/mangga.webp",
  s: "/junior/soal/hewan/sapi.webp",
  b: "bola",
  B: "bola",
  p: "/junior/soal/buah/pir.webp",
  k: "/junior/soal/hewan/kucing.webp",
  r: "/junior/soal/hewan/rubah.webp",
  t: "topi",
  l: "/junior/soal/buah/lemon.webp",
  n: "/junior/soal/buah/nangka.webp",
  d: "/junior/soal/buah/delima.webp",
}

export function gambarHuruf(huruf: string | undefined): string | null {
  if (!huruf) return null
  return GAMBAR_HURUF[huruf] ?? null
}

export function gambarUntukOpsi(opsi: { id?: string; huruf?: string; angka?: string; gambar?: string }) {
  if (opsi.gambar) return opsi.gambar
  const dariHuruf = gambarHuruf(opsi.huruf) || gambarHuruf(opsi.id)
  if (dariHuruf) return dariHuruf
  const angka = opsi.angka || (/^\d+$/.test(opsi.huruf || "") ? opsi.huruf : undefined)
  if (!angka) return undefined
  return angka === "0" ? "kosong" : `jumlah-${angka}`
}

function opsiKlien(opsi: OpsiPraBaca) {
  return { ...opsi, gambar: gambarUntukOpsi(opsi), audioUrl: urlAudioL1(idAudioDariUcap(opsi.ucap)) }
}

/** Soal Level 1 lengkap dengan kunci, gambar, dan audio. Dipakai server. */
export function soalDenganKunci(soal: SoalPraBaca[]) {
  return soal.map((item) => ({
    ...item,
    tipe: item.tipe,
    jawaban: item.jawaban,
    audioUrl: urlAudioL1(idAudioDariUcap(item.ucap)),
    opsi: item.opsi?.map(opsiKlien),
    suku: item.suku?.map(opsiKlien),
    jumlahKetuk: item.tipe === "susun-suku" ? item.jawaban.split("+").length : undefined,
    penjelasan: null,
  }))
}
