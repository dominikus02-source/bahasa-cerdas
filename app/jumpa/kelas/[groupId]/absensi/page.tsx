import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { loadClassRecap } from "@/lib/jumpa/attendance";
import JumpaLogo from "@/components/jumpa/JumpaLogo";

export const dynamic = "force-dynamic";

export default async function JumpaRekapPage({ params, searchParams }: { params: Promise<{ groupId: string }>; searchParams: Promise<{ rentang?: string }> }) {
  const { groupId } = await params;
  const sp = await searchParams;
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/jumpa/kelas/${groupId}/absensi`)}`);
  const range = sp.rentang === "bulan" ? "bulan" : "minggu";
  const recap = await loadClassRecap(user, groupId, range);
  if ("ok" in recap) notFound();
  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col gap-4 px-4 py-6">
      <header className="flex items-center gap-3">
        <JumpaLogo size={36} />
        <div>
          <p className="text-xs font-bold uppercase tracking-[.14em] text-bc-text-3">Rekap kelas</p>
          <h1 className="text-2xl font-extrabold">{recap.groupName}</h1>
        </div>
      </header>
      <div className="flex gap-2">
        <Link href={`/jumpa/kelas/${groupId}/absensi?rentang=minggu`} className="ui-btn ui-btn--secondary">Minggu ini</Link>
        <Link href={`/jumpa/kelas/${groupId}/absensi?rentang=bulan`} className="ui-btn ui-btn--secondary">Bulan ini</Link>
      </div>
      <p className="text-sm text-bc-text-2">{recap.meetings} pertemuan · kehadiran {recap.percent}%</p>
      <ul className="grid gap-2">
        {recap.students.map((s) => (
          <li key={s.userId} className="flex items-center justify-between rounded-bc-card border border-bc-line bg-bc-surface px-4 py-3">
            <span className="font-semibold">{s.name}</span>
            <span className="text-sm text-bc-text-2">{s.present}/{s.meetings} · {s.percent}%</span>
          </li>
        ))}
      </ul>
      <a className="ui-btn ui-btn--primary" href={`/api/jumpa/absensi/kelas/${groupId}?rentang=${range}&format=csv`}>Unduh CSV</a>
      <Link href="/jumpa/riwayat" className="ui-btn ui-btn--ghost">Kembali</Link>
    </main>
  );
}
