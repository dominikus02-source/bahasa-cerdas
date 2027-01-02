import { db } from "@/lib/db"
import { arenaJuniorGradeFor } from "@/lib/kurikulum/jenjang"
import type { ArenaJuniorGrade, Prisma, Role } from "@prisma/client"
import { nilaiRilisJenjang, type PosisiPelajaran, type StatusPelajaran } from "@/lib/arena-junior/release"

export const GRADES = ["TK", "K1", "K2", "K3", "K4", "K5", "K6"] as const

export const LABEL_JENJANG: Record<ArenaJuniorGrade, string> = {
  TK: "TK",
  K1: "Kelas 1",
  K2: "Kelas 2",
  K3: "Kelas 3",
  K4: "Kelas 4",
  K5: "Kelas 5",
  K6: "Kelas 6",
}

/**
 * Jenjang Arena Junior seorang murid, diturunkan dari kelas yang diikutinya.
 * Bukan dari input klien — supaya jenjang tidak bisa diubah lewat URL.
 */
// Tahun ajaran nasional Juli—Juni, kalender Asia/Jakarta. Kelompok tanpa
// tahun ajaran atau yang masih aktif dari tahun lama belum membuktikan
// kelas saat ini. Belum ada semester/currentClassId di schema, maka jangan
// menebak dari joinedAt atau URL apabila dua jenjang aktual bertentangan.
export function tahunAjaranAktual(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "numeric",
  }).formatToParts(now)
  const year = Number(parts.find((p) => p.type === "year")?.value)
  const month = Number(parts.find((p) => p.type === "month")?.value)
  const mulai = month >= 7 ? year : year - 1
  return `${mulai}/${mulai + 1}`
}

type Keanggotaan = { group: { grade: string; isActive: boolean; tahunAjaran: string | null } }
export function pilihJenjangTerverifikasi(
  memberships: readonly Keanggotaan[],
  tahun: string,
): ArenaJuniorGrade | null {
  // Term belum bisa dipilih secara authoritative dari model Group yang ada.
  // Kelas aktif dengan jenjang berbeda ditolak, termasuk SD vs SMP.
  const grades = new Set(
    memberships
      .filter(({ group }) => group.isActive && group.tahunAjaran?.trim() === tahun)
      .map(({ group }) => group.grade.trim().toUpperCase()),
  )
  return grades.size === 1 ? arenaJuniorGradeFor([...grades][0]) : null
}

export async function jenjangMurid(
  userId: string,
  client: Pick<Prisma.TransactionClient, "groupMember"> = db,
  now = new Date(),
): Promise<ArenaJuniorGrade | null> {
  const memberships = await client.groupMember.findMany({
    where: { userId, group: { isActive: true } },
    select: { group: { select: { grade: true, isActive: true, tahunAjaran: true } } },
  })
  return pilihJenjangTerverifikasi(memberships, tahunAjaranAktual(now))
}

/** Routing signal only. Keep a pupil with stale or ambiguous but active
 * Junior enrollment in the Junior shell (which requests class verification).
 * Never treat this signal as entitlement to play or write progress. */
export async function punyaKelasJuniorAktif(userId: string): Promise<boolean> {
  const [juniorAccount, memberships] = await Promise.all([
    db.arenaJuniorAkun.findUnique({ where: { userId }, select: { id: true } }),
    db.groupMember.findMany({
      where: { userId, group: { isActive: true } },
      select: { group: { select: { grade: true } } },
    }),
  ])
  // Dedicated child account stays in Junior even if its class is missing;
  // only the separate verified access check can authorize a lesson.
  return Boolean(juniorAccount) || memberships.some(({ group }) => arenaJuniorGradeFor(group.grade) !== null)
}

export function jenjangValid(v: string | null | undefined): ArenaJuniorGrade | null {
  return v && (GRADES as readonly string[]).includes(v) ? (v as ArenaJuniorGrade) : null
}

export type AksesArenaJunior =
  /** Murid sungguhan: jenjang dari kelas yang diikutinya. */
  | { mode: "murid"; grade: ArenaJuniorGrade }
  /** Guru/admin/founder sedang meninjau tampilan. Tidak ada data yang ditulis. */
  | { mode: "pratinjau"; grade: ArenaJuniorGrade }
  /** Murid belum tergabung di kelas TK/SD mana pun. */
  | { mode: "butuh-kelas" }

/**
 * Menentukan siapa boleh melihat apa.
 *
 * MURID: jenjang SELALU diturunkan dari kelas yang diikuti — parameter dari
 * klien diabaikan, supaya murid tidak bisa membuka jenjang lain lewat URL.
 *
 * GURU / ADMIN / founder: boleh memilih jenjang lewat parameter `jenjang`
 * untuk memeriksa tampilan. Mereka bukan anggota kelas (guru *memiliki* kelas,
 * bukan menjadi anggotanya), jadi tanpa jalur ini mereka akan selamanya
 * mentok di layar "belum punya kelas".
 */
export async function aksesArenaJunior(
  user: { id: string; role: Role; isFounder: boolean },
  jenjangDiminta?: string | null,
  client: Pick<Prisma.TransactionClient, "groupMember"> = db,
): Promise<AksesArenaJunior> {
  if (user.role === "MURID" && !user.isFounder) {
    const grade = await jenjangMurid(user.id, client)
    return grade ? { mode: "murid", grade } : { mode: "butuh-kelas" }
  }
  // Explicit allowlist: UMUM bukan peninjau.
  if (user.isFounder || user.role === "GURU" || user.role === "ADMIN") {
    return { mode: "pratinjau", grade: jenjangValid(jenjangDiminta) ?? "TK" }
  }
  return { mode: "butuh-kelas" }
}

type CurriculumClient = Pick<Prisma.TransactionClient, "user" | "arenaJuniorLesson" | "arenaJuniorProgress">

const lessonSelect = {
  id: true, grade: true, sourceKey: true, isActive: true, content: true, questionCount: true,
  stageOrder: true, stageTitle: true, unitOrder: true, unitTitle: true, lessonOrder: true,
  title: true, subtitle: true, estimatedMinutes: true, xpReward: true,
  lessonType: true, characterHint: true, themeColor: true, icon: true,
} as const
const progressSelect = {
  lessonId: true, completed: true, bestScore: true, stars: true, attempts: true, xpEarned: true, completedAt: true,
} as const

export async function statusAksesPelajaran(
  client: CurriculumClient, userId: string, akses: AksesArenaJunior, pelajaran: PosisiPelajaran,
): Promise<StatusPelajaran> {
  if (akses.mode === "butuh-kelas") return "terkunci-urutan"
  const target = GRADES.indexOf(pelajaran.grade)
  const actual = GRADES.indexOf(akses.grade)
  if (target < 0 || actual < 0 || (akses.mode === "murid" && target > actual)) return "terkunci-urutan"
  // TK scored XP is disabled for actual child, including older-grade
  // remediation. Adult-guided participant flow must be a separate feature.
  if (akses.mode === "murid" && pelajaran.grade === "TK") return "pendamping"

  const user = await client.user.findUnique({ where: { id: userId }, select: { id: true, role: true, isFounder: true } })
  if (!user ||
      (akses.mode === "murid" && (user.role !== "MURID" || user.isFounder)) ||
      (akses.mode === "pratinjau" && !user.isFounder && user.role !== "GURU" && user.role !== "ADMIN")) return "terkunci-urutan"
  const [rows, progress] = await Promise.all([
    client.arenaJuniorLesson.findMany({ where: { grade: pelajaran.grade }, select: lessonSelect }),
    client.arenaJuniorProgress.findMany({ where: { userId, lesson: { grade: pelajaran.grade } }, select: progressSelect }),
  ])
  const mode = akses.mode === "pratinjau" ? "pratinjau" : target < actual ? "remediasi" : "urutan"
  const nodes = await nilaiRilisJenjang(pelajaran.grade, rows, progress, user, mode)
  return nodes.find(n => n.row?.id === pelajaran.id)?.status ?? "belum-tersedia"
}

/** Otorisasi dari server, bukan sekadar status tombol di peta. */
export async function pelajaranTerbuka(
  client: CurriculumClient,
  userId: string, akses: AksesArenaJunior, pelajaran: PosisiPelajaran,
): Promise<boolean> {
  return (await statusAksesPelajaran(client, userId, akses, pelajaran)) === "siap"
}

export type PelajaranJalur = Awaited<ReturnType<typeof ambilKurikulum>>["stages"][number]["units"][number]["lessons"][number]

/** Released progression must be contiguous. Preserve historic data, but do
 * not count inaccessible/unreleased historical solves as current progression.
 * Lower SD remediation is explicitly separate; TK needs adult guidance. */
export async function ambilKurikulum(userId: string, grade: ArenaJuniorGrade) {
  const gradesTersedia = GRADES.slice(0, GRADES.indexOf(grade) + 1) as ArenaJuniorGrade[]
  const [user, lessons, progressRows] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { id: true, role: true, isFounder: true } }),
    db.arenaJuniorLesson.findMany({ where: { grade: { in: gradesTersedia } }, select: lessonSelect }),
    db.arenaJuniorProgress.findMany({ where: { userId, lesson: { grade: { in: gradesTersedia } } }, select: progressSelect }),
  ])
  // This function is called after access checks. Fail closed if the account
  // disappeared; do not use a fake preview account or personal progress.
  if (!user) throw new Error("Akun tidak tersedia")
  const pratinjau = user.isFounder || user.role === "GURU" || user.role === "ADMIN"
  const progressByLesson = new Map(progressRows.map((p) => [p.lessonId, p]))
  const nodes = (await Promise.all(gradesTersedia.map(g => nilaiRilisJenjang(
    g, lessons.filter(l => l.grade === g), progressRows, user,
    pratinjau ? "pratinjau" : g === grade ? "urutan" : "remediasi",
  )))).flat()
  const withState = nodes.map(({ planned, row, ready, reason, status, released, completed }) => {
    // Only explicit presentation DTO fields cross the client boundary.
    // Never spread row.content, which contains question keys.
    const p = row ? progressByLesson.get(row.id) : null
    return {
      id: row?.id ?? "rencana:" + planned.sourceKey,
      grade: planned.grade, sourceKey: planned.sourceKey,
      stageOrder: planned.stageOrder, stageTitle: row?.stageTitle ?? planned.stageTitle,
      unitOrder: planned.unitOrder, unitTitle: row?.unitTitle ?? planned.unitTitle,
      lessonOrder: planned.lessonOrder, title: row?.title ?? planned.title,
      subtitle: row?.subtitle ?? planned.subtitle,
      estimatedMinutes: row?.estimatedMinutes ?? planned.estimatedMinutes,
      xpReward: planned.grade === "TK" || pratinjau || !released ? 0 : row?.xpReward ?? planned.xpReward,
      questionCount: row?.questionCount ?? planned.questionCount,
      lessonType: row?.lessonType ?? planned.lessonType,
      characterHint: row?.characterHint ?? planned.characterHint,
      themeColor: row?.themeColor ?? null, icon: row?.icon ?? null,
      status, ready, released, reason,
      locked: status !== "siap", completed,
      bestScore: completed ? p?.bestScore ?? 0 : 0,
      stars: completed ? p?.stars ?? 0 : 0,
      attempts: released && !pratinjau ? p?.attempts ?? 0 : 0,
    }
  })
  type Pelajaran = (typeof withState)[number]
  const stages: Array<{
    grade: ArenaJuniorGrade; stageOrder: number; stageTitle: string; themeColor: string | null; icon: string | null;
    jenjangMurid: boolean; units: Array<{ unitOrder: number; unitTitle: string; lessons: Pelajaran[] }>
  }> = []
  for (const lesson of withState) {
    let stage = stages.find((s) => s.stageOrder === lesson.stageOrder)
    if (!stage) {
      stage = { grade: lesson.grade, stageOrder: lesson.stageOrder, stageTitle: lesson.stageTitle,
        themeColor: lesson.themeColor, icon: lesson.icon, jenjangMurid: lesson.grade === grade, units: [] }
      stages.push(stage)
    }
    let unit = stage.units.find((u) => u.unitOrder === lesson.unitOrder)
    if (!unit) {
      unit = { unitOrder: lesson.unitOrder, unitTitle: lesson.unitTitle, lessons: [] }
      stage.units.push(unit)
    }
    unit.lessons.push(lesson)
  }

  const milikJenjang = withState.filter((l) => l.grade === grade)
  const released = milikJenjang.filter(l => l.released)
  const completed = released.filter(l => l.completed)
  const berikutnya = milikJenjang.find((l) => !l.completed && l.status === "siap") ?? null
  const penghambat = milikJenjang.find(l => l.status === "belum-tersedia") ?? null
  const completedIds = new Set(withState.filter(l => l.completed).map(l => l.id))
  const now = new Date()
  const shifted = new Date(now.getTime() + 7 * 60 * 60 * 1000)
  shifted.setUTCHours(0, 0, 0, 0)
  const awalHariIni = new Date(shifted.getTime() - 7 * 60 * 60 * 1000)
  const selesaiHariIni = progressRows.filter(
    (p) => completedIds.has(p.lessonId) && p.completedAt && p.completedAt >= awalHariIni,
  ).length

  return {
    grade, stages,
    ringkasan: {
      // Legacy fields now mean actually released, not all planned nodes.
      totalPelajaran: released.length,
      totalPelajaranRencana: milikJenjang.length,
      totalPelajaranSiap: milikJenjang.filter(l => l.ready).length,
      selesai: completed.length,
      selesaiJenjang: !pratinjau && grade !== "TK" && milikJenjang.length > 0 &&
        released.length === milikJenjang.length && completed.length === released.length,
      adaPelajaranBelumTersedia: released.length < milikJenjang.length,
      jenjangPendamping: grade === "TK" && !pratinjau,
      judulPenghambat: penghambat?.title ?? null,
      totalPelajaranTersedia: withState.filter(l => l.released).length,
      selesaiSemua: completedIds.size,
      xpTerkumpul: completed.reduce((sum, l) => sum + (progressByLesson.get(l.id)?.xpEarned ?? 0), 0),
      xpSemuaJenjang: progressRows.filter(p => completedIds.has(p.lessonId)).reduce((sum, p) => sum + p.xpEarned, 0),
      totalXP: released.reduce((sum, l) => sum + l.xpReward, 0),
      selesaiHariIni, targetHarian: 2,
      pelajaranBerikutnya: berikutnya?.id ?? null,
      judulBerikutnya: berikutnya?.title ?? null,
      karakterBerikutnya: berikutnya?.characterHint ?? "zelby",
    },
  }
}
