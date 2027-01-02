import type { Prisma, Role } from "@prisma/client"
import { db } from "@/lib/db"
import { currentRegularGrade, currentSchoolYear } from "@/lib/katastra/private-leaderboard"

type Session = { id: string; role: Role; isFounder: boolean }
type Store = Pick<Prisma.TransactionClient, "user" | "groupMember" | "arenaJuniorAkun" | "gameRoom">

export const ROOM_CODE = /^[A-HJ-NP-Z2-9]{6}$/
export const roomNotFound = { status: 404, body: { error: "Ruang tidak ditemukan." } } as const
const denied = { status: 403, body: { error: "Akses ruang bermain belum tersedia untuk akun atau kelas ini." } } as const

/** Only the host or existing participant can read a room summary. A room
 * code alone is not registration or authorization. Return no peer roster or
 * room title: user-generated titles can include personal information. */
export async function readPrivateRoomSummary(
  session: Session | null, code: string, now = new Date(), store: Store = db,
) {
  if (!session) return { status: 401, body: { error: "Masuk dahulu." } } as const
  if (session.role !== "MURID" && session.role !== "GURU" && session.role !== "ADMIN") return denied
  if (!ROOM_CODE.test(code)) return roomNotFound

  const actor = await store.user.findUnique({
    where: { id: session.id },
    select: { role: true, isFounder: true },
  })
  if (!actor || actor.role !== session.role || actor.isFounder !== session.isFounder) return denied
  if (session.role === "MURID") {
    const [memberships, junior] = await Promise.all([
      store.groupMember.findMany({
        where: { userId: session.id, group: { isActive: true } },
        select: { group: { select: { grade: true, tahunAjaran: true, isActive: true } } },
      }),
      store.arenaJuniorAkun.findUnique({ where: { userId: session.id }, select: { id: true } }),
    ])
    if (junior || !currentRegularGrade(memberships, currentSchoolYear(now))) return denied
  }

  // Apply authorization inside the database query. Do not fetch a room with
  // all sessions and filter afterward; only query current participant stats.
  const room = await store.gameRoom.findFirst({
    where: { code, OR: [
      { hostId: session.id },
      { sessions: { some: { userId: session.id } } },
    ] },
    select: {
      code: true, hostId: true, status: true, gameType: true,
      questionCount: true, timePerQuestion: true, currentQuestion: true,
      sessions: {
        where: { userId: session.id },
        take: 1,
        select: { score: true, correct: true, wrong: true, streak: true, maxStreak: true },
      },
    },
  })
  if (!room) return roomNotFound
  return {
    status: 200,
    body: {
      room: {
        code: room.code,
        isHost: room.hostId === session.id,
        status: room.status,
        gameType: room.gameType,
        questionCount: room.questionCount,
        timePerQuestion: room.timePerQuestion,
        currentQuestion: room.currentQuestion,
        mySession: room.sessions[0] ?? null,
      },
    },
  } as const
}
