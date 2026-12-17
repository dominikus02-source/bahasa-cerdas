/**
 * Keseimbangan Kuis Tempur: masa tenang, kerusakan pelan, dan salinan server.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  KESEIMBANGAN,
  hpMusuh,
  kerusakanKesalahan,
  nyawaMaks,
  perisaiAktif,
  penyembuhan,
  pesanSalah,
  salahSampaiKalah,
  waktuSoal,
} from "../lib/game/kuis-tempur-balance"

const akar = join(__dirname, "..")
let gagal = 0

function cek(kondisi: boolean, nama: string) {
  if (kondisi) {
    console.log(`  OK  ${nama}`)
  } else {
    gagal++
    console.log(`  GAGAL  ${nama}`)
  }
}

cek(waktuSoal(1) === 24, "tingkat 1 memberi 24 detik per soal")
cek(waktuSoal(6) === 14, "tingkat 6 sudah di batas 14 detik")
cek(waktuSoal(20) === 14, "waktu soal tidak turun di bawah 14 detik")
cek(kerusakanKesalahan(1, 5) === 0, "masa tenang 20 detik: salah belum mengurangi nyawa")
cek(kerusakanKesalahan(1, 20) === 8, "setelah masa tenang, salah tingkat 1 mengurangi 8 nyawa")
cek(kerusakanKesalahan(4, 30) === 14, "kerusakan naik 2 per tingkat")
cek(kerusakanKesalahan(20, 30) === 18, "kerusakan salah mentok di 18")
cek(nyawaMaks(1) === 160, "nyawa awal 160")
cek(salahSampaiKalah(1) >= 16, "tingkat 1 butuh lebih dari 15 salah setelah masa tenang untuk kalah")
cek(salahSampaiKalah(1) * waktuSoal(1) >= 180, "salah terus di tingkat 1 tetap bertahan lebih dari 3 menit")
cek(penyembuhan(3) === 24 && penyembuhan(2) === 0, "rentetan 3 menyembuhkan, rentetan 2 belum")
cek(perisaiAktif(5) && !perisaiAktif(4), "perisai aktif mulai rentetan 5")
cek(hpMusuh(1) < hpMusuh(3) && hpMusuh(3) <= KESEIMBANGAN.hpMusuhMaks, "nyawa musuh naik pelan per tingkat")
cek(!pesanSalah("baku", 8, false).includes("—"), "pesan salah tanpa tanda pisah panjang")
cek(pesanSalah("baku", 8, false).includes("Jawaban yang benar: baku"), "kesalahan menampilkan jawaban yang benar")

const web = readFileSync(join(akar, "lib/game/kuis-tempur-balance.ts"), "utf8")
const server = readFileSync(join(akar, "game-server/src/kuis-tempur-balance.ts"), "utf8")
cek(web === server, "pengaturan web dan server gim identik")

const solo = readFileSync(join(akar, "components/game/KuisTempurSolo.tsx"), "utf8")
cek(!solo.includes("damagePlayer(6"), "solo tidak lagi memukul mengikuti jam")
cek(solo.includes("jawabSalah("), "solo menghukum lewat jawaban")
cek(solo.includes("lanjutkan"), "ada tombol lanjut yang mempertahankan progres")

const arena = readFileSync(join(akar, "game-server/src/kuis-tempur-arena.ts"), "utf8")
cek(!arena.includes("BOT_DAMAGE"), "server tidak lagi menembak bot pada jam tetap")
cek(arena.includes("hukumSoal("), "server menghukum saat soal salah atau waktu habis")
cek(
  arena.includes('from "./kuis-tempur-balance.js"'),
  "impor keseimbangan memakai akhiran .js agar Node ESM menemukannya"
)

console.log(gagal === 0 ? "\nSEMUA LULUS" : `\n${gagal} GAGAL`)
process.exit(gagal === 0 ? 0 : 1)
