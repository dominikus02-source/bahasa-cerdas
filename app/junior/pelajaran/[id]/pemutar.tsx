"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Check, X, Star, ArrowLeft, BookOpen } from "lucide-react"
import { jenisStimulusMedia, type SoalAman } from "@/lib/arena-junior/soal"
import { StimulusMedia } from "@/components/arena-junior/StimulusMedia"
import { ProtectedOptionImage } from "@/components/arena-junior/ProtectedOptionImage"
import { gambarKarakter } from "@/lib/arena-junior/karakter"

type Hasil = {
  nilai: number
  benar: number
  total: number
  lulus: boolean
  bintang: number
  xpDiberikan: number
  rincian: Array<{ soalId: string; benar: boolean; jawabanBenar: string; pembahasan?: string }>
}

export function Pemutar({
  pelajaranId,
  judul,
  karakter,
  percobaan,
  soal,
  previewMode = false,
  guidedMode = false,
  backHref = "/junior",
  submitEndpoint,
  revision,
  previewCharacterSrc,
}: {
  pelajaranId: string
  judul: string
  karakter: string
  /** Nomor percobaan yang menentukan urutan opsi; dikirim balik saat submit. */
  percobaan: number
  soal: SoalAman[]
  previewMode?: boolean
  guidedMode?: boolean
  backHref?: string
  submitEndpoint?: string
  revision?: string
  previewCharacterSrc?: string | null
}) {
  const router = useRouter()
  const [ke, setKe] = useState(0)
  const [jawaban, setJawaban] = useState<Record<string, string>>({})
  const [mengirim, setMengirim] = useState(false)
  const [hasil, setHasil] = useState<Hasil | null>(null)
  const [galat, setGalat] = useState<string | null>(null)
  const [kedaluwarsa, setKedaluwarsa] = useState(false)
  const terkunci = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [berganti, setBerganti] = useState(false)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  useEffect(() => { if (previewMode) terkunci.current = false }, [ke, previewMode])

  const sekarang = soal[ke]
  const terakhir = ke === soal.length - 1
  const dipilih = sekarang ? jawaban[sekarang.id] : undefined
  const periksaMedia = sekarang && jenisStimulusMedia(sekarang.tipe)
  const mediaKey = sekarang ? `${sekarang.id}:${revision ?? ""}:${percobaan}` : ""
  const [mediaReadyFor, setMediaReadyFor] = useState<string | null>(null)
  const mediaReady = !periksaMedia || (Boolean(revision) && mediaReadyFor === mediaKey)
  const activeMediaKey = useRef(mediaKey)
  activeMediaKey.current = mediaKey
  const protectedOptions = sekarang?.opsi.filter(o => o.imageMediaId) ?? []
  const [optionRetryToken, setOptionRetryToken] = useState(0)
  const optionScope = `${mediaKey}:${optionRetryToken}`
  const activeOptionScope = useRef(optionScope)
  activeOptionScope.current = optionScope
  const [loadedOptions, setLoadedOptions] = useState<{ scope: string; ids: string[] }>({ scope: "", ids: [] })
  const optionsReady = protectedOptions.length === 0 || (Boolean(revision) && loadedOptions.scope === optionScope &&
    protectedOptions.every(o => loadedOptions.ids.includes(o.id)))
  const interactionReady = mediaReady && optionsReady

  function reportOptionReady(id: string, ready: boolean, scope: string) {
    if (activeOptionScope.current !== scope) return
    setLoadedOptions(previous => {
      const ids = new Set(previous.scope === scope ? previous.ids : [])
      const has = ids.has(id)
      if (ready === has && previous.scope === scope) return previous
      if (ready) ids.add(id)
      else ids.delete(id)
      return { scope, ids: [...ids] }
    })
  }

  async function kirim(semua: Record<string, string>) {
    if (terkunci.current || !interactionReady) return
    terkunci.current = true
    setMengirim(true)
    setGalat(null)
    setKedaluwarsa(false)
    try {
      const res = await fetch(submitEndpoint ?? `/api/arena-junior/pelajaran/${pelajaranId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jawaban: semua, percobaan, revision }),
      })
      const data = await res.json()
      if (!res.ok) {
        if (res.status === 409) setKedaluwarsa(true)
        throw new Error(data?.error ?? "Gagal mengirim jawaban")
      }
      setHasil(data as Hasil)
      if (!previewMode) router.refresh() // segarkan jalur & XP di dasbor
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Gagal mengirim jawaban")
    } finally {
      terkunci.current = false
      setMengirim(false)
    }
  }

  function pilih(opsiId: string) {
    if (!sekarang || mengirim || kedaluwarsa || terkunci.current || !interactionReady) return
    const semua = { ...jawaban, [sekarang.id]: opsiId }
    setJawaban(semua)
    if (previewMode) return // pilih dulu, konfirmasi eksplisit
    if (terakhir) {
      void kirim(semua)
    } else {
      // Jeda pendek supaya anak melihat pilihannya tersorot dulu.
      terkunci.current = true
      setBerganti(true)
      timer.current = setTimeout(() => {
        setKe(n => n + 1)
        setBerganti(false)
        terkunci.current = false
      }, 220)
    }
  }

  if (hasil) {
    return <LayarHasil hasil={hasil} judul={judul} karakter={karakter} soal={soal} previewMode={previewMode} guidedMode={guidedMode} backHref={backHref} previewCharacterSrc={previewCharacterSrc} />
  }

  if (!sekarang) return null

  const persen = Math.round((ke / soal.length) * 100)

  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <div className="mb-6 flex items-center gap-3">
        <Link
          href={backHref}
          aria-label="Keluar dari pelajaran"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </Link>
        <div
          className="h-4 flex-1 overflow-hidden rounded-full bg-white"
          role="progressbar"
          aria-valuenow={ke + 1}
          aria-valuemin={1}
          aria-valuemax={soal.length}
          aria-label={`Soal ${ke + 1} dari ${soal.length}`}
        >
          <div
            className="h-4 rounded-full bg-[#4ECDC4] transition-all duration-300"
            style={{ width: `${persen}%` }}
          />
        </div>
        <span className="text-sm font-bold text-slate-500">
          {ke + 1}/{soal.length}
        </span>
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex items-start gap-3">
          {previewCharacterSrc !== undefined ? (previewCharacterSrc && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewCharacterSrc} alt="" width={128} height={128} className="h-14 w-14 shrink-0 object-contain" />
          )) : <Image src={gambarKarakter(karakter, "happy")} alt="" width={128} height={128} className="h-14 w-14 shrink-0 object-contain" />}
          <h1 className="pt-2 text-xl font-extrabold leading-snug text-slate-800">
            {sekarang.perintah}
          </h1>
        </div>

        {guidedMode && <p className="mt-2 text-sm font-semibold text-bc-text-2">Dengarkan arahan pendamping. Tidak ada skor atau batas waktu.</p>}
        {periksaMedia && (revision
          ? <StimulusMedia key={mediaKey} soal={sekarang} pelajaranId={pelajaranId} revision={revision} percobaan={percobaan}
              onReadyChange={ready => { if (activeMediaKey.current === mediaKey) setMediaReadyFor(ready ? mediaKey : null) }} />
          : <p role="status" className="my-4 text-bc-text-2">Media belum tersedia. Kembali ke jalur atau minta bantuan pendamping.</p>)}
        {sekarang.sorot && (
          <p className={sekarang.sorot.length > 35 || sekarang.sorot.includes("\n")
            ? "my-5 whitespace-pre-wrap break-words rounded-2xl bg-slate-50 px-4 py-5 text-left text-base leading-relaxed text-slate-800 sm:text-lg"
            : "my-6 break-words text-center text-4xl font-extrabold tracking-wide text-amber-800 sm:text-5xl"}>
            {sekarang.sorot}
          </p>
        )}

        {sekarang.gambar && (
          <div className="my-5 flex justify-center">
            <Image
              src={sekarang.gambar}
              alt=""
              width={512}
              height={512}
              className="h-40 w-40 object-contain"
            />
          </div>
        )}

        <div
          className={
            sekarang.tipe === "pilih-gambar" || protectedOptions.length > 0
              ? "mt-5 grid grid-cols-2 gap-3"
              : "mt-5 flex flex-col gap-3"
          }
        >
          {sekarang.opsi.map((o) => {
            const aktif = dipilih === o.id
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => pilih(o.id)}
                disabled={mengirim || berganti || kedaluwarsa || !interactionReady}
                aria-pressed={aktif}
                aria-label={o.label || "Pilihan gambar ke-" + (sekarang.opsi.indexOf(o) + 1)}
                className={`rounded-2xl border-4 p-3 text-lg font-bold transition active:translate-y-0.5 disabled:opacity-60 ${
                  aktif
                    ? "border-[#4ECDC4] bg-[#4ECDC4]/10"
                    : "border-slate-100 bg-slate-50 hover:border-[#FFD54A]"
                }`}
              >
                {o.gambar && (
                  <Image
                    src={o.gambar}
                    alt=""
                    width={256}
                    height={256}
                    className="mx-auto h-24 w-24 object-contain"
                  />
                )}
                {o.imageMediaId && (revision ? <ProtectedOptionImage
                  key={`${optionScope}:${o.id}`} mediaId={o.imageMediaId} pelajaranId={pelajaranId}
                  revision={revision} percobaan={percobaan} retryToken={optionRetryToken}
                  alt={`Pilihan gambar ${sekarang.opsi.indexOf(o) + 1}`}
                  onReadyChange={ready => reportOptionReady(o.id, ready, optionScope)} />
                  : <span className="block text-sm text-bc-text-2">Gambar belum tersedia</span>)}
                <span className={o.gambar || o.imageMediaId ? "mt-1 block text-sm" : ""}>{o.label}</span>
              </button>
            )
          })}
        </div>

        {protectedOptions.length > 0 && !optionsReady && (
          <div role="status" className="mt-4 space-y-2 rounded-2xl bg-bc-surface-2 p-4 text-bc-text-2">
            <p>Semua gambar perlu terlihat sebelum menjawab. Jika belum termuat, coba muat ulang gambar atau minta bantuan pendamping.</p>
            <button type="button" onClick={() => setOptionRetryToken(n => n + 1)}
              className="min-h-12 rounded-xl bg-bc-surface px-4 py-2 font-bold text-bc-text">Muat ulang gambar</button>
          </div>
        )}

        {previewMode && (
          <button type="button" disabled={!dipilih || mengirim || kedaluwarsa || !interactionReady} onClick={() => {
            if (!dipilih || terkunci.current || !interactionReady) return
            if (terakhir) void kirim(jawaban)
            else { terkunci.current = true; setKe(n => Math.min(n + 1, soal.length - 1)) }
          }} className="mt-5 min-h-12 w-full rounded-2xl bg-emerald-700 px-5 py-3 text-lg font-bold text-white disabled:opacity-50">
            {terakhir ? "Periksa jawaban" : "Lanjut"}
          </button>
        )}

        {mengirim && (
          <p className="mt-5 text-center text-sm font-semibold text-slate-500">
            Memeriksa jawabanmu…
          </p>
        )}
        {galat && (
          <div className="mt-5 rounded-2xl bg-red-50 p-4 text-center">
            <p className="font-bold text-red-700">{galat}</p>
            <button
              type="button"
              onClick={() => kedaluwarsa ? window.location.reload() : void kirim(jawaban)}
              className="mt-2 rounded-xl bg-red-600 px-5 py-2 font-bold text-white"
            >
              {kedaluwarsa ? "Muat ulang soal" : "Coba kirim lagi"}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function LayarHasil({
  hasil,
  judul,
  karakter,
  soal,
  previewMode,
  guidedMode,
  backHref,
  previewCharacterSrc,
}: {
  hasil: Hasil
  judul: string
  karakter: string
  soal: SoalAman[]
  previewMode: boolean
  guidedMode: boolean
  backHref: string
  previewCharacterSrc?: string | null
}) {
  const perSoal = new Map(hasil.rincian.map((r) => [r.soalId, r]))

  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <div className="rounded-3xl bg-white p-6 text-center shadow-sm">
        {previewCharacterSrc !== undefined ? (previewCharacterSrc && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewCharacterSrc} alt="" width={256} height={256} className="mx-auto h-36 w-36 object-contain" />
        )) : <Image src={gambarKarakter(karakter, guidedMode ? "happy" : hasil.lulus ? "celebrate" : "thinking")} alt="" width={256} height={256} className="mx-auto h-36 w-36 object-contain" priority />}
        <h1 className="mt-2 text-2xl font-extrabold text-slate-800">
          {guidedMode ? "Latihan selesai!" : hasil.lulus ? "Hebat sekali!" : "Ayo coba lagi!"}
        </h1>
        <p className="mt-1 text-slate-600">
          {guidedMode ? "Tinjau jawaban bersama pendamping." : `Benar ${hasil.benar} dari ${hasil.total} soal · ${judul}`}
        </p>

        {!guidedMode && <div className="mt-4 flex justify-center gap-1" aria-label={`${hasil.bintang} dari 3 bintang`}>
          {[1, 2, 3].map((n) => (
            <Star
              key={n}
              className={`h-9 w-9 ${
                n <= hasil.bintang ? "fill-[#FFD54A] text-[#FFD54A]" : "text-slate-200"
              }`}
              aria-hidden
            />
          ))}
        </div>}

        {!guidedMode && !previewMode && hasil.xpDiberikan > 0 && (
          <p className="mt-3 inline-block rounded-full bg-[#FFF1D2] px-4 py-1 font-extrabold text-[#8B5A2B]">
            +{hasil.xpDiberikan} XP
          </p>
        )}
        {!guidedMode && !previewMode && hasil.xpDiberikan === 0 && hasil.lulus && (
          <p className="mt-3 text-sm text-slate-400">
            Pelajaran ini sudah pernah selesai, jadi tidak ada XP tambahan.
          </p>
        )}

        {previewMode && <p className="mt-3 text-sm font-semibold text-bc-text-2">{guidedMode ? "Tidak ada skor, bintang, XP, atau data yang disimpan." : "Hasil uji ini tidak disimpan sebagai XP atau nilai murid."}</p>}
        <Link
          href={backHref}
          className="mt-6 block rounded-2xl bg-[#FF8C42] px-8 py-4 text-lg font-extrabold text-white shadow-lg"
        >
          Kembali ke jalur
        </Link>
      </div>

      <div className="mt-4 space-y-3">
        {soal.map((s, i) => {
          const r = perSoal.get(s.id)
          const benar = r?.benar ?? false
          const labelBenar = s.opsi.find((o) => o.id === r?.jawabanBenar)?.label
          return (
            <div key={s.id} className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    benar ? "bg-bc-accent-strong" : guidedMode ? "bg-bc-surface-2" : "bg-red-400"
                  }`}
                >
                  {benar ? (
                    <Check className="h-4 w-4 text-white" strokeWidth={3} aria-hidden />
                  ) : (
                    <X className="h-4 w-4 text-white" strokeWidth={3} aria-hidden />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-700">
                    {i + 1}. {s.perintah}
                  </p>
                  {!benar && labelBenar && (
                    <p className="mt-1 text-sm text-slate-600">
                      Jawaban yang benar: <strong>{labelBenar}</strong>
                    </p>
                  )}
                  {r?.pembahasan && <p className="mt-1 text-sm text-slate-500">{r.pembahasan}</p>}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
