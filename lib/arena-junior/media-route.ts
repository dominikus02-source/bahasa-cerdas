import { db } from "@/lib/db"
import type { Role } from "@prisma/client"
import { aksesArenaJunior, pelajaranTerbuka } from "@/lib/arena-junior/kurikulum"
import { bacaIsiPelajaran, mediaDalamSoal, mediaIdValid } from "@/lib/arena-junior/soal"
import { ambilMedia, bukaMediaStore, mediaRoleAllowed, type MediaAsset } from "@/lib/arena-junior/media-store"

type Session = { id: string; role: Role; isFounder: boolean }
const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Vary": "Cookie, Authorization",
}
export function mediaNotFound() { return new Response(null, { status: 404, headers: privateHeaders }) }

export function renderMediaResponse(asset: MediaAsset, range: string | null, head = false): Response {
  const length = asset.bytes.length
  const headers = new Headers({
    ...privateHeaders, "Content-Type": asset.mime, "Accept-Ranges": "bytes",
    "Content-Disposition": "inline",
  })
  let start = 0, end = length - 1
  if (range) {
    // Only single byte ranges, including Safari initial range and suffix.
    const parsed = /^bytes=(\d*)-(\d*)$/.exec(range)
    if (!parsed || (!parsed[1] && !parsed[2])) return invalidRange(headers, length)
    if (!parsed[1]) {
      const suffix = Number(parsed[2])
      if (!Number.isSafeInteger(suffix) || suffix <= 0) return invalidRange(headers, length)
      start = Math.max(0, length - suffix)
    } else {
      start = Number(parsed[1])
      end = parsed[2] ? Number(parsed[2]) : end
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= length || end < start) return invalidRange(headers, length)
      end = Math.min(end, length - 1)
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${length}`)
  }
  const slice = asset.bytes.subarray(start, end + 1)
  headers.set("Content-Length", String(slice.length))
  // ArrayBuffer copy gives a Web-standard Response body (Buffer is platform-specific).
  return new Response(head ? null : Uint8Array.from(slice), { status: range ? 206 : 200, headers })
}

function invalidRange(headers: Headers, length: number) {
  headers.set("Content-Range", `bytes */${length}`)
  headers.set("Content-Length", "0")
  return new Response(null, { status: 416, headers })
}

/** ID enumeration cannot reveal the mount or even whether an asset exists.
 * Current session, lesson, grade, prerequisite, revision and attempt checked
 * before a private byte read. */
export async function serveJuniorMedia(
  request: Request, lessonId: string, mediaId: string, session: Session | null, head = false,
): Promise<Response> {
  if (!mediaRoleAllowed(session) || !session || !mediaIdValid(mediaId)) return mediaNotFound()
  try {
    const url = new URL(request.url)
    const revision = url.searchParams.get("revision")
    const attemptText = url.searchParams.get("percobaan")
    const attempt = Number(attemptText)
    if (url.searchParams.getAll("revision").length !== 1 || url.searchParams.getAll("percobaan").length !== 1 ||
        !revision || !attemptText || !/^[1-9]\d*$/.test(attemptText) || !Number.isSafeInteger(attempt)) return mediaNotFound()

    const lesson = await db.arenaJuniorLesson.findUnique({
      where: { id: lessonId }, select: {
        id: true, grade: true, stageOrder: true, unitOrder: true, lessonOrder: true,
        isActive: true, updatedAt: true, content: true,
      },
    })
    if (!lesson?.isActive || lesson.updatedAt.toISOString() !== revision) return mediaNotFound()
    const access = await aksesArenaJunior(session, lesson.grade)
    if (!(await pelajaranTerbuka(db, session.id, access, lesson))) return mediaNotFound()
    const isi = bacaIsiPelajaran(lesson.content)
    if (!isi) return mediaNotFound()
    const refs = mediaDalamSoal(isi.soal).filter((r) => r.id === mediaId)
    if (!refs.length || refs.some((r) => r.kind !== refs[0].kind)) return mediaNotFound()
    const progress = access.mode === "murid"
      ? await db.arenaJuniorProgress.findUnique({
        where: { userId_lessonId: { userId: session.id, lessonId } }, select: { attempts: true },
      }) : null
    if (attempt !== (progress?.attempts ?? 0) + 1) return mediaNotFound()
    const store = await bukaMediaStore()
    if (!store) return mediaNotFound()
    const asset = await ambilMedia(store, refs[0])
    if (!asset) return mediaNotFound()
    return renderMediaResponse(asset, request.headers.get("range"), head)
  } catch {
    return mediaNotFound()
  }
}
