/**
 * Angka keseimbangan Kuis Tempur.
 * Ubah di sini saja. Salinan identik ada di game-server/src/kuis-tempur-balance.ts
 * karena wadah web dan wadah gim tidak berbagi berkas. Tes membandingkan keduanya.
 *
 * Musuh tidak memukul mengikuti jam. Nyawa hanya berkurang saat jawaban salah
 * atau waktu soal habis, dan ronde pertama memberi masa tenang.
 */

export const KESEIMBANGAN = {
  durasiDetik: 180,
  nyawaAwal: 160,
  nyawaMaksMutlak: 220,
  tambahNyawaPerTingkat: 8,
  amunisiMaks: 6,
  waktuSoalDetik: 24,
  kurangWaktuPerTingkat: 2,
  waktuSoalMinimum: 14,
  masaTenangDetik: 20,
  kerusakanSalahAwal: 8,
  tambahKerusakanPerTingkat: 2,
  kerusakanSalahMaks: 18,
  penyembuhanSetiapRentetan: 3,
  jumlahSembuh: 24,
  rentetanPerisai: 5,
  jedaKebalMs: 900,
  hpMusuhAwal: 56,
  hpMusuhNaik: 6,
  hpMusuhMaks: 140,
  kerusakanPeluruAwal: 30,
  kerusakanPeluruNaik: 2,
  jarakTembak: 560,
  jedaUmpanMs: 1400,
  salahPerTingkat: 4,
} as const

export function tingkatDariKo(ko: number) {
  return Math.max(1, 1 + Math.floor(Math.max(0, ko) / 3))
}

/** Di arena bersama tidak ada tingkat KO. Kesulitan naik pelan setelah beberapa salah. */
export function tingkatDariKesalahan(salah: number) {
  return Math.max(1, 1 + Math.floor(Math.max(0, salah) / KESEIMBANGAN.salahPerTingkat))
}

export function waktuSoal(tingkat: number) {
  const t = Math.max(1, tingkat)
  return Math.max(
    KESEIMBANGAN.waktuSoalMinimum,
    KESEIMBANGAN.waktuSoalDetik - (t - 1) * KESEIMBANGAN.kurangWaktuPerTingkat,
  )
}

export function nyawaMaks(tingkat: number) {
  const t = Math.max(1, tingkat)
  return Math.min(
    KESEIMBANGAN.nyawaMaksMutlak,
    KESEIMBANGAN.nyawaAwal + (t - 1) * KESEIMBANGAN.tambahNyawaPerTingkat,
  )
}

/** 0 selama masa tenang. Setelah itu naik pelan per tingkat. */
export function kerusakanKesalahan(tingkat: number, detikBerlalu: number) {
  if (detikBerlalu < KESEIMBANGAN.masaTenangDetik) return 0
  const t = Math.max(1, tingkat)
  return Math.min(
    KESEIMBANGAN.kerusakanSalahMaks,
    KESEIMBANGAN.kerusakanSalahAwal + (t - 1) * KESEIMBANGAN.tambahKerusakanPerTingkat,
  )
}

export function penyembuhan(rentetan: number) {
  if (rentetan > 0 && rentetan % KESEIMBANGAN.penyembuhanSetiapRentetan === 0) {
    return KESEIMBANGAN.jumlahSembuh
  }
  return 0
}

export function perisaiAktif(rentetan: number) {
  return rentetan >= KESEIMBANGAN.rentetanPerisai
}

export function hpMusuh(tingkat: number) {
  const t = Math.max(1, tingkat)
  return Math.min(
    KESEIMBANGAN.hpMusuhMaks,
    KESEIMBANGAN.hpMusuhAwal + (t - 1) * KESEIMBANGAN.hpMusuhNaik,
  )
}

export function kerusakanPeluru(tingkat: number) {
  const t = Math.max(1, tingkat)
  return KESEIMBANGAN.kerusakanPeluruAwal + (t - 1) * KESEIMBANGAN.kerusakanPeluruNaik
}

export function pesanBenar(rentetan: number, sembuh: number) {
  if (sembuh > 0) return `Rentetan ${rentetan}! Nyawa pulih ${sembuh}.`
  if (rentetan >= 2) return `Bagus, rentetan ${rentetan}! Peluru +1.`
  return "Benar! Peluru +1."
}

export function pesanSalah(kunci: string, rusak: number, perisai: boolean) {
  if (perisai) return `Perisai rentetan menahan serangan. Jawaban yang benar: ${kunci}.`
  if (rusak <= 0) return `Masa tenang. Jawaban yang benar: ${kunci}.`
  return `Belum tepat. Jawaban yang benar: ${kunci}. Nyawa berkurang ${rusak}.`
}

export function pesanWaktuHabis(kunci: string, rusak: number) {
  if (rusak <= 0) return `Waktu soal habis. Masa tenang, nyawa utuh. Jawaban yang benar: ${kunci}.`
  return `Waktu soal habis. Jawaban yang benar: ${kunci}. Nyawa berkurang ${rusak}.`
}

/** Berapa jawaban salah berturut-turut (setelah masa tenang) sampai nyawa habis. */
export function salahSampaiKalah(tingkat: number) {
  const rusak = kerusakanKesalahan(tingkat, KESEIMBANGAN.masaTenangDetik)
  if (rusak <= 0) return Number.POSITIVE_INFINITY
  return Math.ceil(nyawaMaks(tingkat) / rusak)
}
