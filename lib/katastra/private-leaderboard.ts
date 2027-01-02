import type { Prisma, Role } from "@prisma/client"
import { db } from "@/lib/db"
import { GRADE_OPTIONS } from "@/lib/kurikulum/jenjang"

type Session = { id: string; role: Role; isFounder: boolean }
type Membership = { group: { grade: string; isActive: boolean; tahunAjaran: string | null } }
const regularGrades = new Set(GRADE_OPTIONS.filter(g => g.jenjang === "SMP" || g.jenjang === "SMA").map(g => g.value))

/** Calendar policy for the eligibility check, not a substitute for an
 * authoritative designated class/term. A missing/ambiguous year denies. */
export function currentSchoolYear(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "numeric" }).formatToParts(now)
  const year = Number(parts.find(p => p.type === "year")?.value)
  const month = Number(parts.find(p => p.type === "month")?.value)
  const first = month >= 7 ? year : year - 1
  return `${first}/${first + 1}`
}

export function currentRegularGrade(memberships: readonly Membership[], year: string): string | null {
  const active = memberships.filter(m => m.group.isActive)
  const grades = new Set<string>()
  for (const { group } of active) {
    const term = group.tahunAjaran?.trim() ?? ""
    const match = /^(\d{4})\/(\d{4})$/.exec(term)
    if (!match || Number(match[2]) !== Number(match[1]) + 1) return null
    if (term !== year) continue
    grades.add(group.grade.trim().toUpperCase())
  }
  if (grades.size !== 1) return null
  const grade = [...grades][0]
  return regularGrades.has(grade) ? grade : null
}

const denied = { status: 403, body: { error: "Akses Katastra belum tersedia untuk akun atau kelas ini." } } as const
type Store = Pick<Prisma.TransactionClient, "user" | "groupMember" | "arenaJuniorAkun">

/** This endpoint serves one learner's metrics rather than peer rankings. A signed-in and
 * verified regular-school learner may view only their own XP data. Do not
 * query all MURID, class roster, names, avatars, or rank/count of peers. */
export async function readOwnKatastraLeaderboard(
  session: Session | null, now = new Date(), store: Store = db,
) {
  if (!session) return { status: 401, body: { error: "Masuk dahulu." } } as const
  if (session.role !== "MURID" || session.isFounder) return denied

  const [memberships, juniorAccount] = await Promise.all([
    store.groupMember.findMany({
      where: { userId: session.id, group: { isActive: true } },
      select: { group: { select: { grade: true, isActive: true, tahunAjaran: true } } },
    }),
    store.arenaJuniorAkun.findUnique({
      where: { userId: session.id }, select: { id: true },
    }),
  ])
  if (juniorAccount || !currentRegularGrade(memberships, currentSchoolYear(now))) return denied

  // Only after class eligibility is proved, fetch the requester statistics;
  // even on role revocation the database predicate returns no row.
  const own = await store.user.findUnique({
    where: { id: session.id, role: "MURID", isFounder: false },
    select: { xp: true, level: true, streak: true, league: true },
  })
  if (!own) return denied

  // Preserve legacy score fields only for the requester. No claim of rank:
  // aggregate comparison has been deliberately removed, not faked as #1.
  return {
    status: 200,
    body: {
      scope: "self",
      rankAvailable: false,
      data: [{ rank: null, name: "Kamu", avatar: null,
        xp: own.xp, level: own.level, streak: own.streak, league: own.league }],
    },
  } as const
}
