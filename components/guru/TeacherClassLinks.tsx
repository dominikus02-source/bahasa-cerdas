import Link from "next/link";
import { ArrowUpRight, UsersRound } from "lucide-react";
import { db } from "@/lib/db";
import { cardClass } from "@/components/ui/card";

// Sama dengan cakupan Kelasku. Jangan muat daftar anggota atau kode akses ke beranda.
async function latestClasses(teacherId: string) {
  const now = new Date();
  return db.group.findMany({
    where: { teacherId, isActive: true },
    orderBy: { createdAt: "desc" },
    take: 3,
    select: {
      id: true,
      name: true,
      _count: {
        select: {
          members: true,
          quizAssignments: { where: { isPublished: true, dueDate: { gte: now } } },
          penugasans: { where: { tenggat: { gte: now } } },
        },
      },
    },
  });
}

export async function TeacherClassLinks({ teacherId }: { teacherId: string }) {
  const groups = await latestClasses(teacherId).catch(() => null);
  if (!groups) {
    return <p className="text-sm text-bc-text-2 sm:col-span-2">Pintasan belum tersedia. Pilih Buka kelas untuk melihat daftar lengkap.</p>;
  }
  if (!groups.length) {
    return <p className="border-t border-bc-line pt-3 text-sm text-bc-text-2 sm:col-span-2">Mulai dari Buka kelas, lalu buat kelas dan bagikan kode kepada murid.</p>;
  }

  return (
    <nav aria-label="Kelas terbaru" className="min-w-0 border-t border-bc-line pt-4 sm:col-span-2">
      <h2 className="mb-2 text-sm font-bold text-bc-text">Kelas terbaru</h2>
      <ul className="grid min-w-0 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
        {groups.map(({ id, name, _count }) => {
          const upcoming = _count.quizAssignments + _count.penugasans;
          return (
            <li key={id} className="min-w-0">
              <Link
                href={`/guru/kelasku?kelas=${encodeURIComponent(id)}`}
                prefetch={false}
                className={cardClass({ variant: "flat", pad: false, interactive: true, className: "block h-full min-w-0 px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-bc-info" })}
              >
                <span className="flex items-center justify-between gap-2 text-sm font-bold text-bc-text">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
                  <ArrowUpRight aria-hidden size={16} className="shrink-0 text-bc-text-2" />
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-bc-text-2">
                  <span className="inline-flex items-center gap-1">
                    <UsersRound aria-hidden size={14} /> {_count.members} murid
                  </span>
                  {upcoming > 0 && <span className="font-semibold text-bc-accent-strong">{upcoming} tenggat mendatang</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
