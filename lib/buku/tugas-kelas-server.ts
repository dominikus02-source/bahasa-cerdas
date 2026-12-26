import { db } from "@/lib/db";
import { hasStudentConsentAccess } from "@/lib/auth/student-consent-access";
import { nomorKelas } from "@/lib/kelas/nomor";
import { kodeTugasBuku } from "./tugas-kelas";

export async function cariTugasKelasBuku(actor: { id: string; role: string; supabaseId: string | null }, code: string) {
  const entry = kodeTugasBuku(code);
  if (!entry || actor.role !== "MURID" || !actor.supabaseId ||
      !(await hasStudentConsentAccess(actor.role, actor.supabaseId))) return [];
  const now = new Date();
  const rows = await db.quizAssignment.findMany({
    where: {
      bookCode: entry.kode, isPublished: true,
      OR: [{ dueDate: null }, { dueDate: { gte: now } }],
      quiz: { status: "PUBLISHED" },
      group: { isActive: true, members: { some: { userId: actor.id } } },
    },
    select: {
      id: true, dueDate: true,
      quiz: { select: { title: true, kelas: true, creatorId: true } },
      group: { select: { name: true, grade: true, teacherId: true } },
      submissions: {
        where: { userId: actor.id }, orderBy: { attemptNumber: "desc" }, take: 1,
        select: { id: true, status: true, attemptNumber: true },
      },
    },
    orderBy: [{ assignedAt: "desc" }, { id: "asc" }],
  });
  return rows.filter(row => row.quiz.creatorId === row.group.teacherId && nomorKelas(row.quiz.kelas) === entry.kelas && nomorKelas(row.group.grade) === entry.kelas)
    .map(row => {
      const sub = row.submissions[0];
      const final = sub && ["SUBMITTED","GRADED","LATE"].includes(sub.status);
      return { id: row.id, title: row.quiz.title, groupName: row.group.name, dueDate: row.dueDate,
        href: final ? `/arena/tugas/${sub.id}/result` : `/arena/tugas/${row.id}/take`,
        label: final ? "Lihat hasil" : sub?.status === "IN_PROGRESS" ? "Lanjutkan tugas" : "Kerjakan tugas" };
    });
}
