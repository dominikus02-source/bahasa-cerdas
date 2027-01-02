import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getUser } from "@/lib/supabase/server"
import { juniorPilotAllowed } from "@/lib/arena-junior/pilot"
import { kesiapanPelajaran } from "@/lib/arena-junior/release"
import { acakOpsi, bacaIsiPelajaran, benihPercobaan, nilaiJawaban } from "@/lib/arena-junior/soal"
import { rateLimitRoute } from "@/lib/rate-limit"

export const dynamic = "force-dynamic"
const headers = { "Cache-Control": "private, no-store" }
const fail = (status: number, error: string) => NextResponse.json({ error }, { status, headers })

/** Founder-only sandbox. Model skor yang sama, tanpa upsert atau hadiah. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser()
  if (!user || !juniorPilotAllowed(user)) return fail(404, "Tidak ditemukan")
  const limited = await rateLimitRoute(req, { maxRequests: 30, windowSeconds: 60, identifier: "arena-junior-pilot-submit" })
  if (limited) return limited
  let body: { jawaban?: unknown; percobaan?: unknown; revision?: unknown }
  try {
    const text = await req.text()
    if (text.length > 32_000) return fail(413, "Jawaban terlalu panjang")
    body = JSON.parse(text)
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Jawaban tidak valid")
  } catch { return fail(400, "Jawaban tidak valid") }
  if (body.percobaan !== 1 || typeof body.revision !== "string" || !body.jawaban || typeof body.jawaban !== "object" || Array.isArray(body.jawaban)) return fail(400, "Jawaban tidak valid")
  const jawaban = body.jawaban as Record<string, unknown>
  const { id } = await params
  const lesson = await db.arenaJuniorLesson.findUnique({ where: { id }, select: { id: true, grade: true, sourceKey: true, stageOrder: true, unitOrder: true, lessonOrder: true, questionCount: true, isActive: true, content: true, updatedAt: true } })
  const isi = lesson?.isActive ? bacaIsiPelajaran(lesson.content) : null
  if (!lesson || !isi || !(await kesiapanPelajaran(lesson, user)).ready) return fail(404, "Pelajaran belum tersedia")
  if (body.revision !== lesson.updatedAt.toISOString()) return fail(409, "Soal sudah diperbarui. Muat ulang halaman lalu coba lagi.")
  const soal = acakOpsi(isi.soal, benihPercobaan(user.id, lesson.id, 1))
  if (Object.keys(jawaban).length !== soal.length || soal.some(s => !Object.hasOwn(jawaban, s.id) || !s.opsi.some(o => o.id === jawaban[s.id]))) {
    return fail(400, "Pilih satu jawaban yang valid pada setiap soal")
  }
  return NextResponse.json({ ...nilaiJawaban(soal, jawaban), xpDiberikan: 0, pratinjau: true }, { headers })
}
