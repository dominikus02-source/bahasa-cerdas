import Link from "next/link"
import Image from "next/image"
import { redirect } from "next/navigation"
import { ArrowLeft, BookOpen, Eye, Leaf, Map, Settings } from "lucide-react"
import { getUser } from "@/lib/supabase/server"
import { dashboardForUser } from "@/lib/auth/redirect"
import { aksesArenaJunior, ambilKurikulum, GRADES, LABEL_JENJANG } from "@/lib/arena-junior/kurikulum"
import { gambarKarakter } from "@/lib/arena-junior/karakter"
import { JalurBelajar } from "./_components/jalur-belajar"
import { previewAllowed } from "@/lib/nalar/preview-gate.mjs"
import { juniorPilotAllowed, pilotBand, pilotGrade, pilotHref } from "@/lib/arena-junior/pilot"
import { cardClass } from "@/components/ui/card"

export const dynamic = "force-dynamic"

function BelumPunyaKelas({ nama }: { nama: string }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-5 px-6 text-center font-sans">
      <Image src={gambarKarakter("zelby", "wave")} alt="" width={200} height={200} priority className="h-40 w-40 object-contain" />
      <h1 className="text-2xl font-extrabold text-bc-text">Halo, {nama}!</h1>
      <p className="text-bc-text-2">Kelas TK/SD belum dapat diverifikasi untuk tahun ajaran ini. Minta bantuan guru atau pendamping untuk memeriksa kelasmu.</p>
      <Link href="/murid/gabung-kelas" className="min-h-12 rounded-2xl bg-bc-accent-strong px-6 py-4 font-bold text-white">Masukkan Kode Kelas</Link>
    </main>
  )
}

export default async function ArenaJuniorPage({ searchParams }: { searchParams: Promise<{ jenjang?: string }> }) {
  const user = await getUser()
  if (!user) redirect("/auth/arena-login")
  const namaDepan = user.fullName?.trim().split(/\s+/)[0] || "Teman"
  const { jenjang: jenjangDiminta } = await searchParams
  if (juniorPilotAllowed(user)) redirect(pilotHref(pilotGrade(jenjangDiminta)))
  const akses = await aksesArenaJunior(user, jenjangDiminta)
  if (akses.mode === "butuh-kelas") return <BelumPunyaKelas nama={namaDepan} />
  const grade = akses.grade
  const pratinjau = akses.mode === "pratinjau"
  const { stages, ringkasan } = await ambilKurikulum(user.id, grade)
  const guideOnly = ringkasan.jenjangPendamping
  const persen = ringkasan.totalPelajaran > 0 ? Math.round(100 * ringkasan.selesai / ringkasan.totalPelajaran) : 0

  const pesan = guideOnly
    ? "Kenali benda nyata, bunyi, dan kata bersama pendamping. Tidak ada skor, bintang, atau XP."
    : ringkasan.judulBerikutnya
      ? `Ayo coba "${ringkasan.judulBerikutnya}". Kamu boleh beristirahat kapan saja.`
      : ringkasan.selesaiJenjang
        ? "Seluruh pelajaran jenjang ini telah selesai. Kamu boleh mengulang materi yang kamu sukai."
        : "Pelajaran berikutnya masih disiapkan. Ulangi pelajaran yang sudah tersedia bila ingin berlatih."

  return (
    <div className="min-h-screen bg-bc-bg font-sans">
      <header className="bg-bc-surface px-4 py-4 shadow-sm">
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          {pratinjau && <Link href={dashboardForUser(user.role, user.isFounder)} aria-label="Kembali ke dasbor" className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-bc-surface-2 text-bc-text"><ArrowLeft aria-hidden size={22} /></Link>}
          <Image src="/brand/bc2026-icon.png" alt="BahasaCerdas" width={42} height={42} className="rounded-xl" />
          <div className="min-w-0 flex-1"><strong className="block text-xl text-bc-text">Arena Junior</strong><span className="text-sm font-semibold text-bc-text-2">{LABEL_JENJANG[grade]}</span></div>
          {!pratinjau && !guideOnly && <Link href="/murid/pengaturan" aria-label="Pengaturan" className="grid h-12 w-12 place-items-center rounded-xl bg-bc-surface-2 text-bc-text"><Settings aria-hidden size={22} /></Link>}
        </div>
      </header>
      {pratinjau && (
        <div className="bg-bc-surface-2 px-4 py-3 text-bc-text">
          <div className="mx-auto max-w-5xl">
            <p className="flex items-center gap-2 text-sm font-semibold"><Eye aria-hidden size={17} /> Mode pratinjau. Progres tidak disimpan.</p>
            <nav className="mt-2 flex flex-wrap gap-2" aria-label="Pilih jenjang pratinjau">
              {GRADES.map(g => <Link key={g} href={`/junior?jenjang=${g}`} aria-current={g === grade ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-bold ${g === grade ? "bg-bc-accent-strong text-white" : "bg-bc-surface text-bc-text"}`}>{LABEL_JENJANG[g]}</Link>)}
            </nav>
          </div>
        </div>
      )}
      <main className="mx-auto max-w-5xl space-y-5 px-4 py-5">
        <p className="text-sm font-bold text-bc-text-2">{pilotBand(grade)}</p>
        <section className="flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-bc-surface p-5 shadow-sm sm:flex-nowrap sm:p-7">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-bc-text-2">Halo, {namaDepan}!</p>
            <h1 className="text-2xl font-extrabold text-bc-text">{guideOnly ? "Belajar bersama pendamping" : "Ayo jelajahi bahasa"}</h1>
            <p className="mt-2 text-bc-text-2">{pesan}</p>
            {!guideOnly && ringkasan.pelajaranBerikutnya && <Link href={`/junior/pelajaran/${ringkasan.pelajaranBerikutnya}`} className="mt-4 inline-flex min-h-12 items-center rounded-2xl bg-bc-accent-strong px-5 py-3 font-extrabold text-white">{pratinjau ? "Coba pelajaran" : "Lanjut belajar"}</Link>}
          </div>
          <Image src={gambarKarakter(ringkasan.karakterBerikutnya, "wave")} alt="" width={180} height={180} className="h-28 w-28 shrink-0 object-contain sm:h-36 sm:w-36" priority />
        </section>
        {guideOnly ? (
          <section className={cardClass({ variant:"surface" })}><h2 className="flex items-center gap-2 text-xl font-extrabold text-bc-text"><Leaf aria-hidden /> Kegiatan bersama</h2><p className="mt-2 text-bc-text-2">Untuk usia di bawah 3 tahun, kenalkan benda nyata tanpa layar. Untuk usia 3 tahun ke atas, dampingi anak mengenali benda dan membacakan kata. Jalur digital pendamping belum tersedia untuk murid.</p></section>
        ) : (
          <>
            <section className={cardClass({ variant:"surface" })}>
              <h2 className="flex items-center gap-2 text-xl font-extrabold text-bc-text"><Map size={22} aria-hidden /> Jalur belajar</h2>
              {pratinjau ? <p className="mt-2 text-bc-text-2">{ringkasan.totalPelajaranSiap} dari {ringkasan.totalPelajaranRencana} pelajaran siap ditinjau.</p> : (
                <><p className="mt-2 font-semibold text-bc-text">{ringkasan.selesai} dari {ringkasan.totalPelajaran} pelajaran dirilis telah selesai.</p>
                {ringkasan.totalPelajaran>0 && <div className="mt-3 h-3 overflow-hidden rounded-full bg-bc-surface-2" role="progressbar" aria-label="Kemajuan jenjang" aria-valuemin={0} aria-valuenow={ringkasan.selesai} aria-valuemax={ringkasan.totalPelajaran}><div className="h-full rounded-full bg-bc-accent-strong" style={{width:`${persen}%`}} /></div>}
                <p className="mt-2 text-sm text-bc-text-2">{ringkasan.totalPelajaranRencana} pelajaran dalam rencana. Kemajuan pada pelajaran yang sudah tersedia tetap tercatat.</p></>
              )}
              {ringkasan.adaPelajaranBelumTersedia && <p className="mt-2 text-sm font-semibold text-bc-text-2">Beberapa pelajaran masih disiapkan, termasuk media yang belum tersedia.</p>}
              <div className="mt-4"><JalurBelajar stages={stages} idAktif={ringkasan.pelajaranBerikutnya} /></div>
            </section>
            {previewAllowed(user) && <Link href="/junior/nalar" className={cardClass({ variant:"surface", interactive:true, className:"block" })}><p className="text-bc-small font-semibold text-bc-accent-strong">Pratinjau pendiri</p><h2 className="text-xl font-extrabold text-bc-text">NALAR</h2><p className="text-bc-text-2">Pilot 40 tingkat kelas I–IV; tidak tersedia untuk murid.</p></Link>}
            <section className={cardClass({ variant:"surface" })}><h2 className="flex items-center gap-2 text-xl font-extrabold text-bc-text"><BookOpen aria-hidden size={22} /> Taman bermain</h2><p className="mt-2 text-bc-text-2">Permainan khusus Junior masih disiapkan. Arena reguler kelas VII–XII tetap terpisah.</p></section>
          </>
        )}
      </main>
    </div>
  )
}
