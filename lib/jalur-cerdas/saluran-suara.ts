/**
 * Satu saluran suara. Permintaan baru selalu menghentikan yang sedang jalan,
 * jadi dua klip tidak pernah berbunyi bersamaan.
 */

export interface MesinSuara {
  hentikanAudio: () => void
  batalUcapan: () => void
  mainkan: (url: string, teks: string, laju: number) => Promise<void>
}

export interface KlipSuara {
  url: string
  teks: string
}

export function buatSaluranSuara(mesin: MesinSuara) {
  let token = 0
  let terakhirKetuk = 0
  const jeda: { id: ReturnType<typeof setTimeout>; selesai: () => void }[] = []

  function hentikan() {
    token += 1
    for (const item of jeda) {
      clearTimeout(item.id)
      item.selesai()
    }
    jeda.length = 0
    mesin.hentikanAudio()
    mesin.batalUcapan()
  }

  function tunggu(ms: number, milik: number) {
    return new Promise<boolean>((selesai) => {
      const id = setTimeout(() => selesai(milik === token), ms)
      jeda.push({
        id,
        selesai: () => selesai(false),
      })
    })
  }

  async function satu(klip: KlipSuara, laju: number, milik: number) {
    if (milik !== token) return
    mesin.hentikanAudio()
    mesin.batalUcapan()
    await mesin.mainkan(klip.url, klip.teks, laju)
  }

  return {
    hentikan,
    bolehKetuk(jarakMs = 320) {
      const kini = Date.now()
      if (kini - terakhirKetuk < jarakMs) return false
      terakhirKetuk = kini
      return true
    },
    async putar(klip: KlipSuara, laju = 1) {
      hentikan()
      const milik = token
      await satu(klip, laju, milik)
      return milik === token
    },
    /** Putar satu klip, lalu jeda. Mengembalikan false bila dibatalkan. */
    async putarJeda(klip: KlipSuara, jedaMs: number, laju = 1) {
      hentikan()
      const milik = token
      await satu(klip, laju, milik)
      if (milik !== token) return false
      return tunggu(jedaMs, milik)
    },
    async urut(klip: KlipSuara[], jedaMs: number, laju = 1) {
      hentikan()
      const milik = token
      for (let i = 0; i < klip.length; i++) {
        if (milik !== token) return false
        await satu(klip[i], laju, milik)
        if (milik !== token) return false
        if (i < klip.length - 1) {
          const lanjut = await tunggu(jedaMs, milik)
          if (!lanjut) return false
        }
      }
      return milik === token
    },
    tunda(ms: number, klip: KlipSuara, laju = 1) {
      hentikan()
      const milik = token
      void tunggu(ms, milik).then((lanjut) => {
        if (lanjut) void satu(klip, laju, milik)
      })
    },
  }
}

export type SaluranSuara = ReturnType<typeof buatSaluranSuara>

let elemen: HTMLAudioElement | null = null
let paksaSelesai: (() => void) | null = null

function elemenAudio() {
  if (!elemen && typeof Audio !== "undefined") elemen = new Audio()
  return elemen
}

export const saluranPraBaca = buatSaluranSuara({
  hentikanAudio() {
    const el = elemenAudio()
    paksaSelesai?.()
    paksaSelesai = null
    if (!el) return
    el.onended = null
    el.onerror = null
    el.pause()
    try { el.currentTime = 0 } catch { /* belum siap */ }
  },
  batalUcapan() {
    if (typeof window !== "undefined") window.speechSynthesis?.cancel()
  },
  mainkan(url, teks, laju) {
    const el = elemenAudio()
    if (!el) return Promise.resolve()
    return new Promise((selesai) => {
      let tutup = false
      const akhiri = () => {
        if (tutup) return
        tutup = true
        if (paksaSelesai === akhiri) paksaSelesai = null
        selesai()
      }
      paksaSelesai = akhiri
      el.onended = akhiri
      el.onerror = () => {
        ucapkan(teks, laju)
        akhiri()
      }
      el.src = url
      el.playbackRate = laju
      void el.play().catch(() => {
        ucapkan(teks, laju)
        akhiri()
      })
    })
  },
})

function ucapkan(teks: string, laju: number) {
  if (typeof window === "undefined" || !window.speechSynthesis) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(teks)
  u.lang = "id-ID"
  u.rate = laju
  window.speechSynthesis.speak(u)
}
