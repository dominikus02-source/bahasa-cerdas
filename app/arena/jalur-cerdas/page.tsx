import { db } from "@/lib/db";
import { getUser } from "@/lib/supabase/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Lock, Play, RotateCcw, Trophy } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { judulTampilanL1, unitPraBaca } from "@/lib/jalur-cerdas/prabaca-konten";
import { rencanaBelajar } from "@/lib/jalur-cerdas/rencana";

export const dynamic = "force-dynamic";

function jumlahSoal(level: number, title: string, content: string | null) {
  const pra = level === 1 ? unitPraBaca(title) : null;
  if (pra) return pra.soal.length;
  try {
    const data = JSON.parse(content || "{}");
    return Array.isArray(data?.questions) ? data.questions.length : 0;
  } catch {
    return 0;
  }
}

export default async function JalurCerdasPage() {
  const user = await getUser();
  if (!user) redirect("/arena/login");

  const [levels, progress, answers] = await Promise.all([
    db.learningLevel.findMany({
      where: { type: "JALUR" },
      orderBy: { level: "asc" },
      select: {
        id: true, title: true, level: true,
        units: {
          where: { isActive: true },
          orderBy: { order: "asc" },
          select: { id: true, title: true, content: true },
        },
      },
    }),
    db.userUnitProgress.findMany({
      where: { userId: user.id, unit: { level: { type: "JALUR" }, isActive: true } },
      select: { unitId: true, completed: true, completedAt: true },
    }),
    db.learningEvidence.findMany({
      where: { userId: user.id, source: "JALUR_CERDAS" },
      select: { activityId: true, isCorrect: true, answeredAt: true },
    }),
  ]);
  const plan = rencanaBelajar(levels, progress, answers, new Date());
  const stages = levels.filter(l => l.units.length).map(l => ({
    ...l,
    units: l.units.map(u => ({
      id: u.id,
      title: l.level === 1 ? judulTampilanL1(u.title) ?? u.title : u.title,
      count: jumlahSoal(l.level, u.title, u.content),
      level: l.level,
    })),
  }));
  const units = stages.flatMap(l => l.units);
  const next = units.find(u => u.id === plan.berikut);
  const review = units.find(u => u.id === plan.ulang);
  const done = units.filter(u => plan.selesai.has(u.id)).length;
  const href = (id: string) => `/arena/jalur-cerdas/${id}`;
  const mistakes = next ? plan.salah.get(next.id) : 0;

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-3 pb-24 pt-2 text-[var(--clr-text)] sm:px-6 [overflow-wrap:anywhere]">
      <header>
        <Link href="/arena" className="inline-flex min-h-11 items-center gap-2 text-sm text-[var(--clr-text-2)]">
          <ArrowLeft size={16} /> Arena
        </Link>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Jalur Cerdas</h1>
      </header>
      {!units.length ? (
        <Card variant="surface">Belum ada unit yang tersedia. Coba lagi nanti.</Card>
      ) : (
        <>
          <Card as="section" variant="tint" accent className="space-y-4">
            {next ? (
              <>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium">
                  <span>{plan.tercapai ? "Target hari ini tercapai" : "Target hari ini · 1 unit baru"}</span>
                  {plan.beruntun > 0 && <span className="inline-flex items-center gap-1.5"><Trophy size={16} />{plan.beruntun} hari beruntun</span>}
                </div>
                <div>
                  <p className="text-sm text-[var(--clr-text-2)]">Tingkat {next.level}{next.count > 0 && ` · ${next.count} soal`}</p>
                  <h2 className="mt-1 text-xl font-bold sm:text-2xl">{next.title}</h2>
                  {!!mistakes && <p className="mt-2 text-sm">Ada {mistakes} jawaban yang perlu kamu periksa lagi di unit ini.</p>}
                </div>
                <Link href={href(next.id)} className={buttonClass({ variant: "accent", className: "w-full sm:w-fit" })}>
                  {plan.dimulai || done ? "Lanjutkan belajar" : "Mulai belajar"} <ArrowRight size={17} />
                </Link>
              </>
            ) : (
              <>
                <Trophy size={26} />
                <h2 className="text-xl font-bold">Semua unit selesai!</h2>
                <Link href="/arena/simulasi/ukbi" className={buttonClass({ variant: "accent" })}>Coba simulasi UKBI</Link>
              </>
            )}
          </Card>
          {review && (
            <Link href={href(review.id)} className="block rounded-2xl">
              <Card variant="surface" interactive className="flex items-center gap-3">
                <RotateCcw size={19} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-[var(--clr-text-2)]">Latihan ulang · {plan.salah.get(review.id)} jawaban belum tepat</p>
                  <h2 className="font-semibold">{review.title}</h2>
                </div>
                <ArrowRight size={17} className="shrink-0" />
              </Card>
            </Link>
          )}
          <section aria-label="Peta belajar" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">Peta belajar</h2>
              <p className="text-sm text-[var(--clr-text-2)]">{done} dari {units.length} unit selesai</p>
            </div>
            {stages.map(stage => {
              const finished = stage.units.filter(u => plan.selesai.has(u.id)).length;
              const current = stage.units.some(u => u.id === next?.id);
              return (
                <Card variant="surface" key={stage.id} pad={false}>
                  <details open={current}>
                    <summary className="group flex cursor-pointer list-none items-center gap-3 p-4">
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-medium text-[var(--clr-text-2)]">
                          Tingkat {stage.level}{current ? " · Sekarang" : finished === stage.units.length ? " · Selesai" : ""}
                        </span>
                        <span className="block font-semibold">{stage.title}</span>
                      </span>
                      <span className="text-sm tabular-nums">{finished}/{stage.units.length}</span>
                      <ChevronDown className="shrink-0 group-open:rotate-180" size={18} />
                    </summary>
                    <ol className="space-y-1 px-2 pb-3">
                      {stage.units.map((unit, i) => {
                        const complete = plan.selesai.has(unit.id);
                        const locked = !plan.terbuka.has(unit.id);
                        const active = next?.id === unit.id;
                        const Icon = locked ? Lock : complete ? Check : Play;
                        const row = (
                          <>
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--clr-surface-2)]">
                              <Icon size={16} aria-hidden="true" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-xs text-[var(--clr-text-2)]">
                                Unit {i + 1} · {locked ? "Terkunci" : complete ? "Selesai" : active ? "Langkah berikutnya" : "Tersedia"}
                                {unit.count > 0 && ` · ${unit.count} soal`}
                              </span>
                              <span className="block font-medium">{unit.title}</span>
                            </span>
                          </>
                        );
                        return (
                          <li key={unit.id}>
                            {locked ? (
                              <div className="flex items-center gap-3 p-3 text-[var(--clr-text-2)]">{row}</div>
                            ) : (
                              <Link href={href(unit.id)} aria-current={active ? "step" : undefined}
                                className="flex items-center gap-3 rounded-xl p-3 hover:bg-[var(--clr-surface-2)] aria-[current=step]:bg-[var(--clr-aud-soft)]">
                                {row}
                              </Link>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </details>
                </Card>
              );
            })}
          </section>
        </>
      )}
    </main>
  );
}
