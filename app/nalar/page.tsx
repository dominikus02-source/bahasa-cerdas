import Link from "next/link"
import { NalarTeacherContent } from "@/components/guru/NalarTeacherContent"
import { loginUrlWithNext } from "@/lib/auth/login-next"
import { notFound, redirect } from "next/navigation"
import { getUser } from "@/lib/supabase/server"
import { previewAllowed, teacherAllowed } from "@/lib/nalar/preview-gate.mjs"
import { Card } from "@/components/ui/card"
import { buttonClass } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"

export const dynamic = "force-dynamic"
export const metadata = { title: "NALAR | BahasaCerdas", robots: { index: false, follow: false } }

export default async function NalarFounderPreviewPage() {
  const user = await getUser()
  if (!user) redirect(loginUrlWithNext("/nalar"))
  if (teacherAllowed(user)) return <NalarTeacherContent />
  if (!previewAllowed(user)) notFound()
  return (
    <main className="mx-auto max-w-lg px-5 py-12">
      <Card variant="surface" as="section" className="p-7">
        <Badge tone="warning" className="mb-2">Pratinjau pendiri</Badge>
        <h1 className="text-4xl font-extrabold text-bc-text">NALAR</h1>
        <p className="mt-1 font-semibold text-bc-text-2">dari BahasaCerdas</p>
        <p className="mt-4 text-bc-text">40 tingkat untuk kelas I–IV. Pilot berdiri terpisah dari rilis Arena Junior. Suara pendamping tersedia pada kelas I–III. Belum tersedia untuk murid; hasil latihan pratinjau bukan nilai sekolah.</p>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- This route serves a standalone HTML document, not a Next.js page. Use a normal document navigation. */}
        <a href="/api/junior/nalar-preview/index.html" className={buttonClass({ variant: "primary", size: "lg", block: true, className: "mt-6" })}>Buka pratinjau NALAR</a>
        <p className="mt-3 text-sm text-bc-text-3">Tidak mengubah XP, koin, atau progres belajar BahasaCerdas.</p>
        <Link href="/guru/beranda" className={buttonClass({ variant: "secondary", block: true, className: "mt-6" })}>Kembali ke dasbor founder</Link>
      </Card>
    </main>
  )
}
