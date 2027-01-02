"use client"

import { useEffect, useRef, useState } from "react"
import { Volume2, Square, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { mediaIdValid, type SoalAman } from "@/lib/arena-junior/soal"

type Props = {
  soal: SoalAman
  pelajaranId: string
  revision: string
  percobaan: number
  onReadyChange?: (ready: boolean) => void
}

function urlFor({ pelajaranId, revision, percobaan }: Props, id: string) {
  return `/api/arena-junior/pelajaran/${encodeURIComponent(pelajaranId)}/media/${id}?${new URLSearchParams({
    revision, percobaan: String(percobaan),
  })}`
}

/** One native audio element, no speech synthesis substitute, autoplay, timer
 * or analytics. Readiness means the browser reported "ended", not proof
 * that a particular child actually heard or understood the clip. */
function AudioStimulus(props: Props & { id: string }) {
  const audio = useRef<HTMLAudioElement>(null)
  const active = useRef(false)
  const generation = useRef(0)
  const [playing, setPlaying] = useState(false)
  const [finished, setFinished] = useState(false)
  const [error, setError] = useState(false)
  const callback = useRef(props.onReadyChange)
  callback.current = props.onReadyChange
  useEffect(() => {
    const element = audio.current
    callback.current?.(false)
    return () => {
      generation.current++
      active.current = false
      element?.pause()
      // Stop background requests when switching questions/unmounting.
      element?.removeAttribute("src")
      element?.load()
    }
  }, [])
  function fail() {
    if (!active.current) return
    generation.current++
    audio.current?.pause()
    active.current = false
    setPlaying(false)
    setFinished(false)
    setError(true)
    callback.current?.(false)
  }
  async function play() {
    if (!audio.current || active.current) return
    // Synchronous lock prevents two taps before React updates disabled state.
    active.current = true
    const token = ++generation.current
    setPlaying(true)
    setError(false)
    setFinished(false)
    callback.current?.(false)
    const element = audio.current
    element.src = urlFor(props, props.id)
    try {
      await element.play()
    } catch {
      if (generation.current === token) fail()
    }
  }
  function stop() {
    if (!active.current) return
    generation.current++
    active.current = false
    audio.current?.pause()
    audio.current?.removeAttribute("src")
    audio.current?.load()
    setPlaying(false)
    setFinished(false)
    callback.current?.(false)
  }
  function ended() {
    // A stale media event after changing src/stop must not unlock a new
    // question. Only the currently mounted element's ended state qualifies.
    const element = audio.current
    if (!active.current || !element?.ended || !Number.isFinite(element.duration)) return
    active.current = false
    setPlaying(false)
    setFinished(true)
    callback.current?.(true)
  }
  return (
    <section className="my-4 space-y-3 rounded-card bg-bc-surface-2 p-4 text-bc-text" aria-label="Stimulus menyimak">
      <audio ref={audio} preload="none" onEnded={ended} onError={() => { if (audio.current?.error) fail() }} aria-hidden />
      <p className="text-bc-body font-semibold">Dengarkan sampai selesai, lalu pilih jawaban.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="primary" onClick={play} disabled={playing}>
          <Volume2 className="h-5 w-5" aria-hidden />{finished || error ? "Putar lagi" : "Dengarkan"}
        </Button>
        {playing && <Button type="button" variant="secondary" onClick={stop}><Square className="h-4 w-4" aria-hidden /> Hentikan</Button>}
      </div>
      <p role="status" aria-live="polite" className="text-bc-small text-bc-text-2">
        {error ? "Suara belum dapat diputar. Coba lagi atau minta bantuan pendamping; tugas ini belum dapat dinilai."
          : playing ? "Suara sedang diputar." : finished ? "Suara sudah selesai. Pilih jawaban." : "Ketuk tombol untuk mendengarkan."}
      </p>
    </section>
  )
}

/** Protected frames use native same-origin image requests, not image
 * optimization/proxy caching that might discard the authenticated session. */
function FrameStimulus(props: Props & { ids: string[] }) {
  const loaded = useRef(new Set<string>())
  const failed = useRef(new Set<string>())
  const elements = useRef(new Map<string, HTMLImageElement>())
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const activeAttempt = useRef(0)
  const callback = useRef(props.onReadyChange)
  callback.current = props.onReadyChange
  useEffect(() => {
    // The server can send native img tags whose load/error event fires before
    // React hydrates. Inspect the actual DOM state after hydration and retry,
    // then keep using events for frames that are still loading. This prevents a
    // valid cached/fast frame from leaving all answer buttons locked forever.
    if (attempt !== activeAttempt.current) return
    for (const id of props.ids) {
      const element = elements.current.get(id)
      if (!element?.complete) continue
      if (element.naturalWidth > 0 && element.naturalHeight > 0) {
        loaded.current.add(id)
        failed.current.delete(id)
      } else {
        loaded.current.delete(id)
        failed.current.add(id)
      }
    }
    setError(failed.current.size > 0)
    callback.current?.(loaded.current.size === props.ids.length && !failed.current.size)
  }, [attempt, props.ids])
  function onLoad(id: string, generation: number) {
    if (generation !== activeAttempt.current) return
    failed.current.delete(id)
    loaded.current.add(id)
    const ready = loaded.current.size === props.ids.length && !failed.current.size
    setError(failed.current.size > 0)
    callback.current?.(ready)
  }
  function onError(id: string, generation: number) {
    if (generation !== activeAttempt.current) return
    loaded.current.delete(id)
    failed.current.add(id)
    setError(true)
    callback.current?.(false)
  }
  function retry() {
    loaded.current.clear()
    failed.current.clear()
    callback.current?.(false)
    setError(false)
    activeAttempt.current++
    setAttempt(activeAttempt.current)
  }
  return (
    <section className="my-4 space-y-3" aria-label="Cerita dalam gambar">
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {props.ids.map((id, i) => (
          <li key={`${id}:${attempt}`} className="overflow-hidden rounded-card bg-bc-surface-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- private session required; no public optimizer */}
            <img ref={element => { if (element) elements.current.set(id, element); else elements.current.delete(id) }} src={urlFor(props, id)} alt={`Adegan visual ${i + 1} dari ${props.ids.length}`}
              className="max-h-64 w-full object-contain"
              onLoad={() => onLoad(id, attempt)} onError={() => onError(id, attempt)} />
            <p className="p-2 text-center text-bc-small text-bc-text-2">Adegan {i + 1}</p>
          </li>
        ))}
      </ol>
      {error && <div role="status" className="space-y-2 rounded-card bg-bc-surface-2 p-3">
        <p>Gambar belum lengkap. Tugas ini belum dapat dinilai.</p>
        <Button variant="secondary" type="button" onClick={retry}><RotateCcw className="h-4 w-4" aria-hidden /> Coba lagi</Button>
      </div>}
    </section>
  )
}

function MissingMedia({ onReadyChange }: Props) {
  const callback = useRef(onReadyChange)
  callback.current = onReadyChange
  useEffect(() => { callback.current?.(false) }, [])
  return <p role="status">Media belum tersedia. Kembali ke jalur atau minta bantuan pendamping.</p>
}

/** Mount keyed by question/revision/attempt, or let these child keys remount
 * on a new stimulus. Never pass transcripts or raw file paths. */
export function StimulusMedia(props: Props) {
  const { soal, revision, percobaan } = props
  const key = `${soal.id}:${revision}:${percobaan}`
  if (soal.tipe === "simak-audio") {
    return mediaIdValid(soal.audioClipId)
      ? <AudioStimulus {...props} id={soal.audioClipId} key={key + soal.audioClipId} />
      : <MissingMedia {...props} key={key} />
  }
  if (soal.tipe === "cerita-gambar") {
    const ids = soal.storyboardFrameIds
    return ids && ids.length >= 2 && ids.length <= 5 && ids.every(mediaIdValid) && new Set(ids).size === ids.length
      ? <FrameStimulus {...props} ids={ids} key={key + ids.join(":")} />
      : <MissingMedia {...props} key={key} />
  }
  return null
}
