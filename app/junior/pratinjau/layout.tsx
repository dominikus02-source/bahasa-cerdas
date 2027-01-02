import { notFound, redirect } from "next/navigation"
import { getUser } from "@/lib/supabase/server"
import { loginUrlWithNext } from "@/lib/auth/login-next"
import { JUNIOR_PREVIEW_PATH, juniorPilotAllowed } from "@/lib/arena-junior/pilot"
import styles from "./junior.module.css"

export const dynamic = "force-dynamic"
export const metadata = { title: "Arena Junior — Pratinjau Pendiri", robots: { index: false, follow: false } }

export default async function JuniorPreviewLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser()
  if (!user) redirect(loginUrlWithNext(JUNIOR_PREVIEW_PATH))
  if (!juniorPilotAllowed(user)) notFound()
  return <div className={styles.previewShell}>{children}</div>
}
