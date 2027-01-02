import { NextResponse } from "next/server"
import { getUser } from "@/lib/supabase/server"
import { rateLimitRoute } from "@/lib/rate-limit"
import { bacaSubmitInput, submitJuniorLesson } from "@/lib/arena-junior/submit"

/** Grading and first-pass XP settlement happen atomically on the server. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: "Masuk dahulu." }, { status: 401 })
  const limited = await rateLimitRoute(req, {
    maxRequests: 30, windowSeconds: 60, identifier: "arena-junior-submit", subject: user.id,
  })
  if (limited) return limited

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Body JSON tidak valid" }, { status: 400 })
  }
  const input = bacaSubmitInput(body)
  if (!input) {
    // Previous web/app clients lacking the revision must reload, rather than
    // silently submit options from a potentially different edition.
    const withoutRevision = body && typeof body === "object" && !Array.isArray(body) &&
      !("revision" in body)
    return withoutRevision
      ? NextResponse.json({ error: "Muat ulang pelajaran sebelum mengirim jawaban." }, { status: 409 })
      : NextResponse.json({ error: "Format jawaban tidak valid." }, { status: 400 })
  }

  const { id: lessonId } = await params
  try {
    const hasil = await submitJuniorLesson(user, lessonId, input)
    return NextResponse.json(hasil.body, { status: hasil.status, headers: { "Cache-Control": "no-store" } })
  } catch {
    // Unknown transport/commit outcome: do not pretend a failure certainly
    // means nothing was saved. A replay is guarded by the attempt number.
    return NextResponse.json({
      error: "Hasil belum terkonfirmasi. Muat ulang halaman untuk memeriksa kemajuanmu.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } })
  }
}
