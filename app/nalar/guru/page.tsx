import { notFound, redirect } from "next/navigation"
import { getUser } from "@/lib/supabase/server"
import { loginUrlWithNext } from "@/lib/auth/login-next"
import { teacherAllowed } from "@/lib/nalar/preview-gate.mjs"
import { NalarTeacherContent } from "@/components/guru/NalarTeacherContent"

export const dynamic = "force-dynamic"
export const metadata = { title: "NALAR | BahasaCerdas", robots: { index: false, follow: false } }

export default async function NalarTeacherPage() {
  const user = await getUser()
  if (!user) redirect(loginUrlWithNext("/nalar/guru"))
  if (!teacherAllowed(user)) notFound()
  return <NalarTeacherContent />
}
