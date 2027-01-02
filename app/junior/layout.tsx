import "@fontsource-variable/nunito"
import { headers } from "next/headers"
import { loginUrlWithNext } from "@/lib/auth/login-next"
import { redirect } from "next/navigation"
import { getUser } from "@/lib/supabase/server"
import { dashboardForUser } from "@/lib/auth/redirect"

export const metadata = {
  title: "Arena Junior — BahasaCerdas",
  description: "Petualangan bahasa Indonesia untuk anak TK sampai kelas 6 SD.",
}

/**
 * Arena Junior berdiri terpisah dari /arena (SMP–SMA): bahasa visualnya beda
 * total — tombol besar, warna hangat, tanpa bilah navigasi padat. Karena itu
 * layout ini tidak memakai shell Arena.
 */
export default async function ArenaJuniorLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser()
  if (!user) {
    const route = (await headers()).get("x-pathname")
    if (route === "/junior" || route === "/junior/pratinjau" || route?.startsWith("/junior/pratinjau/")) redirect(loginUrlWithNext(route))
    redirect("/auth/arena-login")
  }
  // Guru boleh mengintip dasbor murid (mode pratinjau), sama seperti di Arena.
  // Peran lain → dasbor kanoniknya (ADMIN → /admin, UMUM → beranda UMUM,
  // tak dikenal → akses ditolak); tidak lagi dianggap guru.
  if (user.role !== "MURID" && user.role !== "GURU" && !user.isFounder) redirect(dashboardForUser(user.role, user.isFounder))

  return <div className="min-h-screen text-slate-800" style={{background:"linear-gradient(135deg,var(--bc-junior-r5-shell-start),var(--bc-junior-r5-shell-end))",fontFamily:'"Nunito Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'}}>{children}</div>
}
