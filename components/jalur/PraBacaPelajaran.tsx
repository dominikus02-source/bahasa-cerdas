"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, Sparkles, Turtle, Volume2 } from "lucide-react"
import { PraBacaGambar } from "@/components/jalur/PraBacaGambar"
import { urlAudioL1 } from "@/lib/jalur-cerdas/prabaca-konten"

interface Opsi {
  id: string
  ucap: string
  audioUrl: string
  huruf?: string
  angka?: string
  gambar?: string
}

interface SoalKlien {
  id: string
  tipe: string
  ucap: string
  audioUrl: string
  opsi?: Opsi[]
  suku?: Opsi[]
  jumlah?: number
  benda?: "bintang" | "apel" | "bola"
  gambarHasil?: string
  jumlahKetuk?: number
}

const ANGKA_UCAP = ["", "satu", "dua", "tiga"]

export function PraBacaPelajaran({
  unitId,
  judul,
  soal,
  sudahSelesai = false,
  langsung = false,
}: {
  unitId: string
  judul: string
  soal: SoalKlien[]
  sudahSelesai?: boolean
  langsung?: boolean
}) {
  const router = useRouter()
  const audio = useRef<HTMLAudioElement | null>(null)
  const [mulai, setMulai] = useState(langsung)
  const [indeks, setIndeks] = useState(0)
  const [pelan, setPelan] = useState(false)
  const [salah, setSalah] = useState(0)
  const [kunci, setKunci] = useState<string | null>(null)
  const [goyang, setGoyang] = useState(false)
  const [rayakan, setRayakan] = useState(false)
  const [terketuk, setTerketuk] = useState(0)
  const [urutan, setUrutan] = useState<string[]>([])
  const [jawaban, setJawaban] = useState<Record<string, string>>({})
  const [selesai, setSelesai] = useState(sudahSelesai)
  const [lanjut, setLanjut] = useState<string | null>(null)
  const [mengirim, setMengirim] = useState(false)

  const item = soal[indeks]

  useEffect(() => {
    if (!mulai || !item || selesai) return
    putar(item.audioUrl, item.ucap)
    setSalah(0)
    setKunci(null)
    setTerketuk(0)
    setUrutan([])
    setRayakan(false)
    // putar stabil lewat ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mulai, indeks, selesai])

  function laju(lambat: boolean) {
    if (audio.current) audio.current.playbackRate = lambat ? 0.75 : 1
  }

  function bicara(teks: string) {
    if (typeof window === "undefined" || !window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(teks)
    u.lang = "id-ID"
    u.rate = pelan ? 0.75 : 1
    window.speechSynthesis.speak(u)
  }

  function putar(url: string, teks: string) {
    const el = audio.current ?? new Audio()
    audio.current = el
    el.onerror = () => bicara(teks)
    el.src = url
    el.playbackRate = pelan ? 0.75 : 1
    void el.play().catch(() => bicara(teks))
  }

  async function kirim(soalId: string, nilai: string) {
    const res = await fetch(`/api/jalur-cerdas/${unitId}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: soalId, answer: nilai }),
    })
    if (!res.ok) return null
    return (await res.json()) as { correct: boolean; correctAnswer?: string }
  }

  async function benar(soalId: string, nilai: string) {
    setRayakan(true)
    putar(urlAudioL1("hebat"), "Hebat!")
    const berikutnya = { ...jawaban, [soalId]: nilai }
    setJawaban(berikutnya)
    window.setTimeout(() => {
      if (indeks + 1 >= soal.length) {
        void simpan(berikutnya)
      } else {
        setIndeks((n) => n + 1)
      }
    }, 900)
  }

  function gagal(hasil: { correctAnswer?: string } | null) {
    setGoyang(true)
    window.setTimeout(() => setGoyang(false), 450)
    putar(urlAudioL1("coba"), "Coba lagi, dengarkan ya.")
    window.setTimeout(() => item && putar(item.audioUrl, item.ucap), 1100)
    const berikutnya = salah + 1
    setSalah(berikutnya)
    if (berikutnya >= 2 && hasil?.correctAnswer) setKunci(String(hasil.correctAnswer))
  }

  async function pilih(opsi: Opsi) {
    if (!item || mengirim || rayakan) return
    putar(opsi.audioUrl, opsi.ucap)
    setMengirim(true)
    const hasil = await kirim(item.id, opsi.id)
    setMengirim(false)
    if (!hasil) return
    if (hasil.correct) await benar(item.id, opsi.id)
    else gagal(hasil)
  }

  async function ketukBenda() {
    if (!item || item.tipe !== "hitung" || rayakan) return
    const target = item.jumlah ?? 0
    if (target === 0) {
      setMengirim(true)
      const hasil = await kirim(item.id, "0")
      setMengirim(false)
      if (hasil?.correct) await benar(item.id, "0")
      return
    }
    const n = terketuk + 1
    if (n > target) return
    setTerketuk(n)
    const nama = ANGKA_UCAP[n]
    if (nama) putar(urlAudioL1(nama), nama)
    if (n === target) {
      setMengirim(true)
      const hasil = await kirim(item.id, String(target))
      setMengirim(false)
      if (hasil?.correct) await benar(item.id, String(target))
    }
  }

  async function ketukSuku(ubin: Opsi) {
    if (!item || item.tipe !== "susun-suku" || rayakan) return
    putar(ubin.audioUrl, ubin.ucap)
    const berikutnya = [...urutan, ubin.id]
    setUrutan(berikutnya)
    const perlu = item.jumlahKetuk ?? 2
    if (berikutnya.length < perlu) return
    const nilai = berikutnya.join("+")
    setMengirim(true)
    const hasil = await kirim(item.id, nilai)
    setMengirim(false)
    if (!hasil) return
    if (hasil.correct) {
      await benar(item.id, nilai)
      return
    }
    setUrutan([])
    gagal(hasil)
  }

  async function simpan(semua: Record<string, string>) {
    setSelesai(true)
    putar(urlAudioL1("selesai"), "Kamu hebat. Yuk lanjut.")
    try {
      const res = await fetch(`/api/jalur-cerdas/${unitId}/progress`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: semua }),
      })
      if (res.ok) {
        const data = await res.json()
        if (typeof data.nextUnitId === "string") setLanjut(data.nextUnitId)
      }
    } catch {
      /* hasil tetap tampil */
    }
  }

  const redup = (id: string) => Boolean(kunci && id !== kunci && !kunci.split("+").includes(id))

  if (!mulai && !selesai) {
    return (
      <Layar kelas="bg-bc-brand text-bc-on-brand">
        <TombolKembali onClick={() => router.push("/arena/jalur-cerdas")} terang />
        <img src="/junior/karakter/zelby_celebrate.webp" alt="" className="h-28 w-28 object-contain" />
        <h1 className="text-center text-bc-h2 font-black">{judul}</h1>
        <button
          type="button"
          onClick={() => {
            setMulai(true)
            putar(urlAudioL1("mulai"), "Ayo mulai. Dengarkan, lalu ketuk.")
          }}
          className="flex min-h-24 w-full items-center justify-center gap-3 rounded-bc-hero bg-bc-surface px-6 text-bc-h3 font-black text-bc-text shadow-bc-2"
        >
          <Volume2 className="h-10 w-10" />
          Mulai
        </button>
      </Layar>
    )
  }

  if (selesai) {
    return (
      <Layar kelas="bg-bc-accent text-bc-on-brand">
        <Sparkles className="h-16 w-16" />
        <img src="/junior/karakter/zelby_celebrate.webp" alt="" className="h-28 w-28 object-contain" />
        <p className="text-center text-bc-h2 font-black">Hebat!</p>
        {lanjut ? (
          <button
            type="button"
            onClick={() => router.push(`/arena/jalur-cerdas/${lanjut}`)}
            className="min-h-[84px] w-full rounded-bc-hero bg-bc-surface text-bc-h3 font-black text-bc-text"
          >
            Lanjut
          </button>
        ) : (
          <button
            type="button"
            onClick={() => router.push("/arena/jalur-cerdas")}
            className="min-h-[84px] w-full rounded-bc-hero bg-bc-surface text-bc-h3 font-black text-bc-text"
          >
            Selesai
          </button>
        )}
      </Layar>
    )
  }

  if (!item) return null

  const ubin = item.suku ?? []
  const opsi = (item.opsi ?? []).filter((o) => !redup(o.id))

  return (
    <div className={`min-h-screen bg-bc-bg px-4 py-4 ${goyang ? "animate-pulse" : ""}`}>
      <div className="mx-auto flex max-w-lg items-center gap-3">
        <TombolKembali onClick={() => router.push(`/arena/jalur-cerdas/${unitId}`)} />
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-bc-surface-2">
          <div className="h-full bg-bc-accent" style={{ width: `${Math.round((indeks / soal.length) * 100)}%` }} />
        </div>
        <button
          type="button"
          aria-label="Pelan"
          onClick={() => {
            setPelan((v) => {
              laju(!v)
              return !v
            })
          }}
          className={`flex h-12 w-12 items-center justify-center rounded-full ${pelan ? "bg-bc-accent text-bc-on-brand" : "bg-bc-surface text-bc-text"}`}
        >
          <Turtle className="h-7 w-7" />
        </button>
      </div>

      <div className="mx-auto mt-4 flex max-w-lg flex-col items-center gap-4">
        <img
          src={rayakan ? "/junior/karakter/zelby_celebrate.webp" : "/junior/karakter/zelby_thinking.webp"}
          alt=""
          className="h-20 w-20 object-contain"
        />
        <button
          type="button"
          aria-label="Ulangi"
          onClick={() => putar(item.audioUrl, item.ucap)}
          className="flex min-h-[84px] w-full items-center justify-center gap-3 rounded-bc-hero bg-bc-murid text-bc-on-brand shadow-bc-2"
        >
          <Volume2 className="h-10 w-10" />
          Ulangi
        </button>

        {item.tipe === "hitung" && (
          <div className="grid w-full grid-cols-3 gap-3">
            {item.jumlah === 0 ? (
              <button type="button" onClick={() => void ketukBenda()} className="col-span-3 flex min-h-[96px] items-center justify-center rounded-bc-card bg-bc-surface text-bc-hero font-black text-bc-text">
                0
              </button>
            ) : (
              Array.from({ length: item.jumlah ?? 0 }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => void ketukBenda()}
                  className={`flex min-h-[84px] items-center justify-center rounded-bc-card bg-bc-surface ${i < terketuk ? "ring-4 ring-bc-accent" : ""}`}
                >
                  <PraBacaGambar nama={item.benda || "bintang"} className="h-14 w-14" />
                </button>
              ))
            )}
          </div>
        )}

        {item.tipe === "susun-suku" && (
          <div className="flex w-full flex-col items-center gap-4">
            <PraBacaGambar nama={item.gambarHasil || "bola"} className="h-24 w-24" />
            <div className="flex min-h-[84px] w-full items-center justify-center gap-2 rounded-bc-card bg-bc-surface-2">
              {urutan.map((id) => (
                <span key={id} className="text-bc-h2 font-black text-bc-text">
                  {ubin.find((u) => u.id === id)?.id}
                </span>
              ))}
            </div>
            <div className="grid w-full grid-cols-3 gap-3">
              {ubin.filter((u) => !redup(u.id)).map((u) => (
                <Kartu key={u.id} onClick={() => void ketukSuku(u)} onSuara={() => putar(u.audioUrl, u.ucap)}>
                  <span className="text-bc-h2 font-black text-bc-text">{u.id}</span>
                </Kartu>
              ))}
            </div>
          </div>
        )}

        {item.tipe !== "hitung" && item.tipe !== "susun-suku" && (
          <div className={`grid w-full gap-3 ${opsi.length > 2 ? "grid-cols-2" : "grid-cols-1"}`}>
            {opsi.map((o) => (
              <Kartu key={o.id} onClick={() => void pilih(o)} onSuara={() => putar(o.audioUrl, o.ucap)} sorot={rayakan && o.id === item.id}>
                {o.gambar ? (
                  <PraBacaGambar nama={o.gambar} className="h-20 w-20" />
                ) : (
                  <span className="text-bc-hero font-black text-bc-text">{o.huruf || o.angka}</span>
                )}
              </Kartu>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Layar({ children, kelas }: { children: ReactNode; kelas: string }) {
  return <div className={`flex min-h-screen flex-col items-center justify-center gap-6 px-5 ${kelas}`}>{children}</div>
}

function TombolKembali({ onClick, terang = false }: { onClick: () => void; terang?: boolean }) {
  return (
    <button
      type="button"
      aria-label="Kembali"
      onClick={onClick}
      className={`flex h-12 w-12 items-center justify-center rounded-full ${terang ? "bg-bc-surface/20 text-bc-on-brand" : "bg-bc-surface text-bc-text"}`}
    >
      <ArrowLeft className="h-7 w-7" />
    </button>
  )
}

function Kartu({
  children,
  onClick,
  onSuara,
  sorot = false,
}: {
  children: ReactNode
  onClick: () => void
  onSuara: () => void
  sorot?: boolean
}) {
  return (
    <div className={`relative flex min-h-[96px] items-center justify-center rounded-bc-card bg-bc-surface shadow-bc-1 ${sorot ? "ring-4 ring-bc-accent" : ""}`}>
      <button type="button" onClick={onClick} className="flex min-h-[96px] w-full items-center justify-center p-3">
        {children}
      </button>
      <button
        type="button"
        aria-label="Dengarkan"
        onClick={onSuara}
        className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-bc-violet-soft text-bc-violet"
      >
        <Volume2 className="h-6 w-6" />
      </button>
    </div>
  )
}
