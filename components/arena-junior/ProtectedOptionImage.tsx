"use client"

import { useEffect, useRef, useState } from "react"
import { mediaIdValid } from "@/lib/arena-junior/soal"

type Props = {
  mediaId: string
  pelajaranId: string
  revision: string
  percobaan: number
  /** Use neutral descriptive label where identifying the object is the task;
   * a separate educator-approved accessible equivalent is needed. */
  alt: string
  /** Parent owns any retry button outside the answer-button, avoiding nested
   * interactive controls. Change token to remount a failed native image. */
  retryToken?: number
  onReadyChange?: (ready: boolean) => void
  className?: string
}

function Frame({ url, alt, onReadyChange, className }: {
  url: string; alt: string; onReadyChange?: (ready: boolean) => void; className?: string
}) {
  const image = useRef<HTMLImageElement>(null)
  const callback = useRef(onReadyChange)
  callback.current = onReadyChange
  const [failed, setFailed] = useState(false)

  function scan() {
    const node = image.current
    if (!node?.complete) {
      callback.current?.(false)
      return
    }
    const ready = node.naturalWidth > 0 && node.naturalHeight > 0
    setFailed(!ready)
    callback.current?.(ready)
  }

  // Native load may finish before hydration attaches onLoad; scan the DOM,
  // rather than relying exclusively on client event timing.
  useEffect(() => {
    scan()
    return () => { callback.current?.(false) }
    // Frame is keyed by URL and retry token; each mount has one native image.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <span className="block">
      {/* eslint-disable-next-line @next/next/no-img-element -- authenticated same-origin bytes; never public optimizer */}
      <img ref={image} src={url} alt={alt}
        className={className ?? "mx-auto h-24 w-24 object-contain"}
        onLoad={scan} onError={() => { setFailed(true); callback.current?.(false) }} />
      {failed && <span className="block text-bc-small text-bc-text-2" role="status">Gambar belum tersedia.</span>}
    </span>
  )
}

function Missing({ onReadyChange }: Pick<Props, "onReadyChange">) {
  const callback = useRef(onReadyChange)
  callback.current = onReadyChange
  useEffect(() => { callback.current?.(false) }, [])
  return <span role="status">Gambar belum tersedia.</span>
}

/** Only opaque IDs reach the UI; same authenticated lesson media route as
 * storyboards. No URL from user/author data, no public path fallback, no
 * automatic text substitute; parent waits for every private choice to decode.
 */
export function ProtectedOptionImage(props: Props) {
  if (!mediaIdValid(props.mediaId)) return <Missing onReadyChange={props.onReadyChange} />
  const url = `/api/arena-junior/pelajaran/${encodeURIComponent(props.pelajaranId)}/media/${props.mediaId}?${new URLSearchParams({
    revision: props.revision, percobaan: String(props.percobaan),
  })}`
  return <Frame key={url + ":" + (props.retryToken ?? 0)} url={url} alt={props.alt}
    onReadyChange={props.onReadyChange} className={props.className} />
}
