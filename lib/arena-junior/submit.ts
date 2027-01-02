import type { Prisma, Role } from "@prisma/client"
import { db } from "@/lib/db"
import { aksesArenaJunior, statusAksesPelajaran } from "@/lib/arena-junior/kurikulum"
import { mediaLessonReady } from "@/lib/arena-junior/media-store"
import { acakOpsi, bacaIsiPelajaran, benihPercobaan, bintangDari, nilaiJawaban } from "@/lib/arena-junior/soal"

type Sesi = { id: string; role: Role; isFounder: boolean }
type Jawaban = Record<string, unknown>
type SubmitInput = { jawaban: Jawaban; percobaan: number; revision: string }
type SubmitResponse = { status: number; body: Record<string, unknown> }

function result(status: number, body: Record<string, unknown>): SubmitResponse {
  return { status, body }
}

export function bacaSubmitInput(body: unknown): SubmitInput | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null
  const { jawaban, percobaan, revision } = body as Record<string, unknown>
  if (typeof jawaban !== "object" || !jawaban || Array.isArray(jawaban)) return null
  // Do not coerce booleans or strings to valid attempt numbers.
  if (typeof percobaan !== "number" || !Number.isSafeInteger(percobaan) || percobaan < 1) return null
  if (typeof revision !== "string" || revision.length !== 24) return null
  return { jawaban: jawaban as Jawaban, percobaan, revision }
}

/** No receipt table exists yet: stale retries get 409, never a second award.
 * The audit does not promise the original response body after a lost reply.
 */
export async function simpanPercobaan(
  tx: Prisma.TransactionClient,
  sesi: Sesi,
  lessonId: string,
  input: SubmitInput,
): Promise<SubmitResponse> {
  const user = await tx.user.findUnique({
    where: { id: sesi.id },
    select: { id: true, role: true, isFounder: true },
  })
  if (!user || user.role !== sesi.role || user.isFounder !== sesi.isFounder) {
    return result(403, { error: "Akses berubah. Masuk kembali untuk melanjutkan." })
  }

  const pelajaran = await tx.arenaJuniorLesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true, grade: true, xpReward: true, isActive: true, content: true,
      stageOrder: true, unitOrder: true, lessonOrder: true, updatedAt: true,
    },
  })
  if (!pelajaran || !pelajaran.isActive) {
    return result(404, { error: "Pelajaran tidak ditemukan" })
  }

  const akses = await aksesArenaJunior(user, pelajaran.grade, tx)
  const status = await statusAksesPelajaran(tx, user.id, akses, pelajaran)
  if (status === "pendamping") return result(403, { error: "Kegiatan TK dilakukan bersama pendamping, tanpa skor atau XP." })
  if (status === "belum-tersedia") return result(409, { error: "Soal atau media pelajaran ini belum tersedia." })
  if (status !== "siap") return result(403, { error: "Pelajaran belum terbuka. Kembali ke jalur belajarmu." })
  const pratinjau = akses.mode === "pratinjau"
  const isi = bacaIsiPelajaran(pelajaran.content)
  if (!isi || !(await mediaLessonReady(isi.soal, user))) {
    return result(409, { error: "Soal atau media pelajaran ini belum tersedia." })
  }

  const sebelumnya = pratinjau ? null : await tx.arenaJuniorProgress.findUnique({
    where: { userId_lessonId: { userId: user.id, lessonId } },
    select: { completed: true, bestScore: true, attempts: true },
  })
  const percobaanSekarang = (sebelumnya?.attempts ?? 0) + 1
  // Even the same number is stale if a teacher replaced/reseeded the lesson.
  if (input.percobaan !== percobaanSekarang || input.revision !== pelajaran.updatedAt.toISOString()) {
    return result(409, {
      error: "Soalnya sudah diperbarui atau jawaban sudah terkirim. Muat ulang halaman lalu coba lagi ya.",
      percobaanSekarang,
    })
  }

  const soal = acakOpsi(isi.soal, benihPercobaan(user.id, lessonId, percobaanSekarang))
  // Invalid IDs/extra keys must not disclose keys or consume an attempt.
  // Merely requiring strings lets clients send nonsense and harvest feedback.
  if (Object.keys(input.jawaban).length !== soal.length ||
      soal.some((s) =>
        !Object.prototype.hasOwnProperty.call(input.jawaban, s.id) ||
        !s.opsi.some((o) => o.id === input.jawaban[s.id]))) {
    return result(400, { error: "Pilih satu jawaban yang tersedia untuk setiap soal." })
  }

  const hasil = nilaiJawaban(soal, input.jawaban)
  const sudahPernahLulus = sebelumnya?.completed ?? false
  const xpBaru = !pratinjau && hasil.lulus && !sudahPernahLulus ? pelajaran.xpReward : 0
  const bestScore = Math.max(hasil.nilai, sebelumnya?.bestScore ?? 0)
  if (!pratinjau) {
    const now = new Date()
    await tx.arenaJuniorProgress.upsert({
      where: { userId_lessonId: { userId: user.id, lessonId } },
      create: {
        userId: user.id, lessonId, completed: hasil.lulus, score: hasil.nilai,
        bestScore, stars: bintangDari(bestScore), xpEarned: xpBaru,
        attempts: 1, completedAt: hasil.lulus ? now : null,
      },
      update: {
        completed: sudahPernahLulus || hasil.lulus, score: hasil.nilai,
        bestScore, stars: bintangDari(bestScore), xpEarned: { increment: xpBaru },
        attempts: { increment: 1 },
        ...(hasil.lulus && !sudahPernahLulus ? { completedAt: now } : {}),
      },
    })
    if (xpBaru > 0) {
      await tx.user.update({
        where: { id: user.id }, data: { xp: { increment: xpBaru }, lastActiveAt: now },
      })
    }
  }
  return result(200, { ...hasil, xpDiberikan: xpBaru, pratinjau })
}

// Serialize read/check/write across progress, prerequisites, class and XP.
// Retry only conflicts proving rollback, never arbitrary network errors where
// the previous transaction's commit outcome could be unknown.
export async function submitJuniorLesson(
  sesi: Sesi, lessonId: string, input: SubmitInput,
  store: Pick<typeof db, "$transaction"> = db,
): Promise<SubmitResponse> {
  for (let i = 0; i < 3; i++) {
    try {
      return await store.$transaction(
        (tx) => simpanPercobaan(tx, sesi, lessonId, input),
        { isolationLevel: "Serializable" },
      )
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : null
      if (code !== "P2034" && code !== "P2002") throw error
    }
  }
  return result(409, { error: "Ada jawaban yang sedang diproses. Muat ulang halaman lalu lanjutkan." })
}
