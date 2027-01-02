import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getUser } from "@/lib/supabase/server"
import { loginUrlWithNext } from "@/lib/auth/login-next"
import { teacherAllowed } from "@/lib/nalar/preview-gate.mjs"
import { Card } from "@/components/ui/card"
import { buttonClass } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"

export const dynamic = "force-dynamic"
export const metadata = { title: "NALAR | BahasaCerdas", robots: { index: false, follow: false } }

export default async function NalarTeacherPage() {
  const user = await getUser()
  if (!user) redirect(loginUrlWithNext("/nalar/guru"))
  if (!teacherAllowed(user)) notFound()
  return (
    <main className="mx-auto max-w-lg px-5 py-12">
      <Card variant="surface" as="section" className="p-7">
        <Badge tone="warning" className="mb-2">Akses awal untuk guru</Badge>
        <h1 className="text-4xl font-extrabold text-bc-text">NALAR</h1>
        <p className="mt-1 font-semibold text-bc-text-2">dari BahasaCerdas</p>
        <p className="mt-4 text-bc-text">Jelajahi 90 tingkat latihan kelas I–XII dan 10 kegiatan PAUD bersama pendamping. Gunakan sebagai latihan mandiri dan penelaahan materi. Audio pendamping masih dalam penelaahan.</p>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Authenticated standalone HTML is a document navigation. */}
        <a href="/api/nalar/practice/index.html" className={buttonClass({ variant: "primary", size: "lg", block: true, className: "mt-6" })}>Mainkan NALAR</a>
        <p className="mt-3 text-sm text-bc-text-3">Hasil selama sesi ini bukan nilai sekolah, tidak tersimpan sebagai progres akun, dan tidak mengubah XP atau koin. Akses akun murid belum dibuka.</p>
        <Link href="/guru/beranda" className={buttonClass({ variant: "secondary", block: true, className: "mt-6" })}>Kembali ke dasbor</Link>
      </Card>
    </main>
  )
}
