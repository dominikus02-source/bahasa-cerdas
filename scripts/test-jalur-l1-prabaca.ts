/**
 * Level 1 pra-baca: tanpa ketik, audio ada, skor cocok, kunci unit selaras.
 */
import * as fs from "node:fs"
import * as path from "node:path"
import { isJalurAnswerCorrect } from "../lib/jalur-cerdas/scoring"
import { unitTerbuka } from "../lib/jalur-cerdas/kunci-unit"
import {
  UNIT_PRABACA,
  idAudioDariUcap,
  klipLevel1,
  soalUntukKlien,
  urlAudioL1,
} from "../lib/jalur-cerdas/prabaca-konten"
import { terapkanPraBaca } from "../lib/jalur-cerdas/prabaca-terapkan"
import { soalDenganKunci } from "../lib/jalur-cerdas/prabaca-konten"
import { buatSaluranSuara } from "../lib/jalur-cerdas/saluran-suara"
import { skorSetelahUlang } from "../lib/jalur-cerdas/ulang-latihan"

const akar = path.join(__dirname, "..")
let gagal = 0

function cek(ok: boolean, nama: string) {
  if (ok) console.log(`  OK  ${nama}`)
  else {
    gagal++
    console.log(`  GAGAL  ${nama}`)
  }
}

cek(UNIT_PRABACA.length === 6, "enam unit")
for (const unit of UNIT_PRABACA) {
  cek(unit.soal.length >= 5 && unit.soal.length <= 8, `${unit.judul}: 5 sampai 8 soal`)
  cek(unit.soal.every((s) => s.tipe !== "isi_blank" && !("placeholder" in s)), `${unit.judul}: tanpa ketik`)
  cek(unit.soal.every((s) => typeof s.jawaban === "string" && s.jawaban.length > 0), `${unit.judul}: punya kunci`)
  const klien = JSON.stringify(soalUntukKlien(unit.soal))
  cek(!klien.includes("jawaban"), `${unit.judul}: klien tidak membawa kunci`)
  for (const soal of unit.soal) {
    cek(isJalurAnswerCorrect(soal.jawaban, soal.jawaban), `${soal.id} dinilai benar`)
    cek(!isJalurAnswerCorrect(soal.jawaban, "bukan-jawaban"), `${soal.id} menolak jawaban salah`)
  }
}

const konten = terapkanPraBaca(1, "Mengenal Bunyi dan Huruf", JSON.stringify({ questions: [{ id: "lama", jawaban: "x" }] }))
cek(konten.questions[0]?.id === "l1u1q1", "judul lama Level 1 diganti isi pra-baca")
cek(terapkanPraBaca(2, "Huruf Kapital", "{\"questions\":[{\"id\":\"u07a\",\"jawaban\":1}]}").questions[0]?.id === "u07a", "level 2 tidak ditimpa")

cek(unitTerbuka(null, false), "unit pertama jalur terbuka")
cek(!unitTerbuka("unit-sebelum", false), "unit awal level berikutnya terkunci")
cek(unitTerbuka("unit-sebelum", true), "unit terbuka setelah prasyarat selesai")

const halaman = fs.readFileSync(path.join(akar, "app/arena/jalur-cerdas/[unitId]/page.tsx"), "utf8")
cek(!halaman.includes("order === 1"), "halaman detail tidak membuka unit hanya karena urutan 1")
cek(halaman.includes("idPrasyaratUnit"), "halaman detail memakai aturan kunci yang sama dengan API")

const pelajaran = fs.readFileSync(path.join(akar, "components/jalur/PraBacaPelajaran.tsx"), "utf8")
const saluran = fs.readFileSync(path.join(akar, "lib/jalur-cerdas/saluran-suara.ts"), "utf8")
cek(!pelajaran.includes("<input"), "layar pra-baca tanpa kolom ketik")
cek(!pelajaran.includes("fromCharCode"), "tanpa label A B C D")
cek(saluran.includes('lang = "id-ID"'), "cadangan suara peramban bahasa Indonesia")
cek(pelajaran.includes("saluranPraBaca"), "layar memakai satu saluran suara")
cek(pelajaran.includes("Ulangi latihan"), "layar selesai punya tombol ulangi")
cek(halaman.includes("Ulangi latihan"), "halaman detail punya tombol ulangi")

const rute = fs.readFileSync(path.join(akar, "app/api/jalur-cerdas/[unitId]/progress/route.ts"), "utf8")
cek(rute.includes("skorSetelahUlang(existing.score"), "latihan ulang menjaga skor terbaik")
cek(rute.indexOf("skorSetelahUlang") < rute.indexOf("await awardXp"), "XP tidak dihitung sebelum cabang ulang")

const rendah = skorSetelahUlang(80, 40, true)
cek(rendah.completed && rendah.score === 80 && rendah.earnedXp === 0, "skor lebih rendah tidak menghapus yang terbaik")
const naik = skorSetelahUlang(80, 100, true)
cek(naik.score === 100 && naik.earnedXp === 0, "skor lebih tinggi tersimpan tanpa XP baru")
const tanpaBukti = skorSetelahUlang(80, 100, false)
cek(tanpaBukti.score === 80 && tanpaBukti.completed, "tanpa bukti, selesai dan skor tetap")

const gambarSrc = fs.readFileSync(path.join(akar, "components/jalur/PraBacaGambar.tsx"), "utf8")
cek(gambarSrc.includes("function Bola") && gambarSrc.includes("function Buku"), "bola dan buku punya gambar sendiri")
cek(gambarSrc.split("function Bola")[1]?.includes("ellipse"), "bola bukan lingkaran polos")
cek(gambarSrc.split("function Buku")[1]?.includes("fill-bc-warning"), "buku punya detail pita")

const ruteGet = fs.readFileSync(path.join(akar, "app/api/jalur-cerdas/[unitId]/route.ts"), "utf8")
cek(ruteGet.includes("soalUntukKlien(paketL1.soal)"), "GET Level 1 mengirim soal bergambar")
cek(pelajaran.includes("gambarUntukOpsi"), "layar memakai gambar opsi")
cek(fs.existsSync(path.join(akar, "public/junior/karakter/hazel_reading.webp")), "gambar ibu membaca ada")

let jumlahSoal = 0
for (const unit of UNIT_PRABACA) {
  const dariKunci = soalDenganKunci(unit.soal)
  const muatanApi = soalUntukKlien(unit.soal)
  cek(dariKunci.length === unit.soal.length, `${unit.judul}: kunci dan soal sama banyak`)
  cek(JSON.stringify(muatanApi).includes("jawaban") === false, `${unit.judul}: muatan API tanpa kunci`)
  for (let i = 0; i < unit.soal.length; i++) {
    jumlahSoal++
    const soal = muatanApi[i]
    const kunci = dariKunci[i]
    cek(Boolean(kunci?.jawaban), `${soal.id} server tetap punya kunci`)
    cek(!("jawaban" in soal), `${soal.id} klien tanpa kunci`)
    if (soal.tipe === "hitung") {
      cek(Boolean(soal.benda), `${soal.id} benda terhitung`)
      continue
    }
    if (soal.tipe === "susun-suku") {
      cek(Boolean(soal.gambarHasil), `${soal.id} gambar kata`)
      const hasil = soal.gambarHasil || ""
      if (hasil.startsWith("/")) {
        cek(fs.existsSync(path.join(akar, "public", hasil)), `${soal.id} berkas gambar`)
      } else {
        cek(gambarSrc.includes(`"${hasil}"`), `${soal.id} gambar ${hasil}`)
      }
      continue
    }
    for (const opsi of soal.opsi ?? []) {
      cek(Boolean(opsi.gambar), `${soal.id} ${opsi.id} punya gambar`)
      cek(Boolean(opsi.audioUrl), `${soal.id} ${opsi.id} punya audio`)
      const nama = opsi.gambar || ""
      if (nama.startsWith("/")) {
        cek(fs.existsSync(path.join(akar, "public", nama)), `${soal.id} berkas ${nama}`)
      } else if (nama.startsWith("jumlah-")) {
        cek(gambarSrc.includes("function Deret"), `${soal.id} deretan benda`)
      } else if (nama) {
        cek(gambarSrc.includes(`"${nama}"`) || gambarSrc.includes(`nama === "${nama}"`), `${soal.id} gambar ${nama}`)
      }
    }
  }
}
cek(jumlahSoal === 42, "42 soal Level 1 diperiksa lewat muatan API")

for (const unit of UNIT_PRABACA) {
  for (const soal of soalUntukKlien(unit.soal)) {
    if (soal.tipe === "hitung") {
      cek(Boolean(soal.benda), `${soal.id} benda terhitung`)
      continue
    }
    if (soal.tipe === "susun-suku") {
      cek(Boolean(soal.gambarHasil), `${soal.id} gambar kata`)
      const hasil = soal.gambarHasil || ""
      if (hasil.startsWith("/")) {
        cek(fs.existsSync(path.join(akar, "public", hasil)), `${soal.id} berkas gambar`)
      } else {
        cek(gambarSrc.includes(`"${hasil}"`), `${soal.id} gambar ${hasil}`)
      }
      continue
    }
    for (const opsi of soal.opsi ?? []) {
      cek(Boolean(opsi.gambar), `${soal.id} ${opsi.id} punya gambar`)
      const nama = opsi.gambar || ""
      if (nama.startsWith("/")) {
        cek(fs.existsSync(path.join(akar, "public", nama)), `${soal.id} berkas ${nama}`)
      } else if (nama.startsWith("jumlah-")) {
        cek(gambarSrc.includes("function Deret"), `${soal.id} deretan benda`)
      } else if (nama) {
        cek(gambarSrc.includes(`"${nama}"`), `${soal.id} gambar ${nama}`)
      }
    }
  }
}

for (const klip of klipLevel1()) {
  const berkas = path.join(akar, "public", urlAudioL1(klip.id))
  const ada = fs.existsSync(berkas) && fs.statSync(berkas).size >= 500
  cek(ada, `audio ${klip.id}`)
  cek(idAudioDariUcap(klip.ucap) === klip.id || klip.id === "mulai" || klip.id === "hebat" || klip.id === "coba" || klip.id === "selesai" || klip.id === "satu" || klip.id === "dua" || klip.id === "tiga", `id klip ${klip.id}`)
}

const bersama = new Set(["mulai", "hebat", "coba", "selesai", "satu", "dua", "tiga"])
for (const unit of UNIT_PRABACA) {
  for (const soal of unit.soal) {
    const id = idAudioDariUcap(soal.ucap)
    cek(bersama.has(id) || klipLevel1().some((k) => k.id === id), `ucapan soal ${soal.id} punya klip`)
  }
}

void ujiSaluran().then(() => {
  console.log(gagal === 0 ? "\nSEMUA LULUS" : `\n${gagal} GAGAL`)
  process.exit(gagal === 0 ? 0 : 1)
})

async function ujiSaluran() {
  let aktif = 0
  let puncak = 0
  let lepas: (() => void) | null = null
  const s = buatSaluranSuara({
    hentikanAudio() {
      lepas?.()
      lepas = null
      aktif = 0
    },
    batalUcapan() {},
    mainkan() {
      aktif += 1
      puncak = Math.max(puncak, aktif)
      return new Promise((selesai) => {
        lepas = () => {
          aktif = 0
          selesai()
        }
        setTimeout(() => {
          aktif = Math.max(0, aktif - 1)
          selesai()
        }, 40)
      })
    },
  })
  const berurutan = s.urut(
    [
      { url: "a", teks: "a" },
      { url: "b", teks: "b" },
    ],
    500,
  )
  await new Promise((t) => setTimeout(t, 15))
  await s.putar({ url: "c", teks: "c" })
  await berurutan
  cek(puncak === 1, "satu saluran, klip tidak tumpang tindih")

  const waktu: number[] = []
  const s2 = buatSaluranSuara({
    hentikanAudio() {},
    batalUcapan() {},
    mainkan() {
      waktu.push(Date.now())
      return Promise.resolve()
    },
  })
  await s2.urut(
    [
      { url: "1", teks: "satu" },
      { url: "2", teks: "dua" },
    ],
    480,
  )
  cek(waktu.length === 2 && waktu[1] - waktu[0] >= 450, "jeda antar klip minimal 450 ms")
}
