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
cek(!pelajaran.includes("<input"), "layar pra-baca tanpa kolom ketik")
cek(!pelajaran.includes("fromCharCode"), "tanpa label A B C D")
cek(pelajaran.includes('lang = "id-ID"'), "cadangan suara peramban bahasa Indonesia")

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

console.log(gagal === 0 ? "\nSEMUA LULUS" : `\n${gagal} GAGAL`)
process.exit(gagal === 0 ? 0 : 1)
