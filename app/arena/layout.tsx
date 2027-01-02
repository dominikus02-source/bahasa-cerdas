import { serverRegularLane } from "@/lib/arena/regular-audience-server"
import { ARENA_SAFE_VERIFICATION_PATH, needsSafeRegularShell } from "@/lib/arena/regular-audience-entry"
import VerificationView from "./verifikasi-kelas/VerificationView"
import "./arena.css"
import "./player-theme.css"
import "@/components/game/game-env.css"
import { getUser } from "@/lib/supabase/server"
import { isApk } from "@/lib/apk"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import Link from "next/link"
import { levelFromXp } from "@/lib/gamification/levels"
import { rankFromLevel } from "@/lib/gamification/ranks"
import { RankChip } from "@/components/gamification/RankChip"
import { IconTarget } from "@/lib/icons"
import { SwRegister } from "@/components/SwRegister"
import { ArenaHeader } from "@/components/arena/ArenaHeader"
import { ArenaClientWrapper } from "./arena-client"
import { BottomNav } from "./bottom-nav"
import MuridMobileNav from "@/components/dashboard/MuridMobileNav"
import { ShellLayout } from "@/components/shell/ShellLayout"
import { ShellNavList } from "@/components/shell/ShellNavList"
import { RoleSections } from "@/components/shell/RoleSections"
import { ShellSidebarFooter } from "@/components/shell/ShellSidebarFooter"
import { ArenaWorkspaceContainer } from "@/components/arena/workspace-container"
import { dashboardForUser } from "@/lib/auth/redirect"
import { isUmum, isUmumArenaPath, UMUM_HOME } from "@/lib/auth/roles"
import { UmumMobileNav, UmumNavList, UmumRouteGate } from "@/components/arena/UmumArenaChrome"

// ARENA FINAL CONSOLIDATION — Arena adalah produk Student Shell, BUKAN
// aplikasi kedua: tidak ada navbar/subnav Arena sendiri di web. Navigasi
// menuju route Arena dilakukan lewat Student Shell, CTA kontekstual, dan
// gateway sections (Arena home). APK tetap bernavigasi lewat BottomNav.
// Route tetap ada: /arena, /arena/misi, /arena/league, /arena/game,
// /arena/player/leaderboard, /arena/player/badges, /arena/chat, dst.

// UNIFIED APP SHELL — Arena & Obrolan berbagi SATU shell global (Student
// Shell): sidebar (brand → user → ShellNavList → role sections → footer)
// DAN header global yang sama persis dengan halaman Student lainnya:
// [Logo + BahasaCerdas + tagline] ... [Avatar] [Bell] [Theme]. Identitas produk (Arena/
// Obrolan) hidup di KONTEN halaman, bukan di header global — header tidak
// boleh membawa navigasi produk kedua. Sidebar hanya untuk web (APK memakai
// chrome penuh + BottomNav, konsisten dengan perilaku lama).

// The login screen lives under /arena so the Android APK can reach it without
// leaving its scope (a link outside /arena opens a browser tab). That puts it
// inside this layout, which gates on auth — so it has to be exempted here, or the
// gate would redirect the login page to itself. It also renders bare: no nav
// chrome around a screen you cannot navigate from yet.
const RUTE_TANPA_GERBANG = "/arena/login"

export default async function ArenaLayout({ children }: { children: React.ReactNode }) {
  const pathname = (await headers()).get("x-pathname") ?? ""
  if (pathname === RUTE_TANPA_GERBANG) return <>{children}</>

  const user = await getUser()
  if (!user) redirect(RUTE_TANPA_GERBANG)
  // Guru boleh mengintip Arena murid (mode pratinjau) — peran tetap Guru.
  // UMUM hanya boleh rute di allowlist (lib/auth/roles.ts → isUmumArenaPath);
  // di luar itu → beranda UMUM (selalu diizinkan → tanpa loop). Bila header
  // x-pathname absen, UmumRouteGate (klien) yang menegakkan allowlist.
  // Peran lain (ADMIN non-founder, tak dikenal) → dasbor kanoniknya sendiri
  // (dulu /guru/beranda: ADMIN memantul guru ↔ murid, UMUM dianggap guru).
  const umum = isUmum(user.role)
  if (umum) {
    if (pathname && !isUmumArenaPath(pathname)) redirect(UMUM_HOME)
  } else if (user.role !== "MURID" && user.role !== "GURU" && !user.isFounder) {
    redirect(dashboardForUser(user.role, user.isFounder))
  }

  // Migration default-off. Keep nonregular child out of regular nav/chrome.
  // Per-page guards still required for direct and soft navigation. If the
  // path header disappears, render only the safe view, not regular children.
  if (user.role === "MURID" && !user.isFounder) {
    const lane = await serverRegularLane(user)
    if (needsSafeRegularShell(lane)) {
      if (!pathname || pathname === ARENA_SAFE_VERIFICATION_PATH) return <VerificationView lane={lane} />
      redirect(ARENA_SAFE_VERIFICATION_PATH)
    }
  }

  // 4.2.2 — Akses Guru/Founder ke dasbor guru adalah ROLE-BASED DESTINATION
  // lewat RoleSections di sidebar (Mode Guru / Akses Founder). Tidak ada CTA
  // "Dashboard Guru" di header global — header kanonik netral untuk semua role.

  // APK detection still selects sidebar / bottom navigation variants. The brand
  // header is now shared across web and APK; native navigation accepts /murid/beranda.
  const apk = await isApk()

  // OBROLAN 4.0 — produk Student Shell, bukan halaman Arena. Obrolan memakai
  // shell + header GLOBAL yang sama (tanpa chrome/identitas produk sendiri di
  // layout); workspace chat (3-pane) merawat toolbar INTERNAL-nya sendiri di
  // dalam konten.
  //
  // FIX FIRST-PAINT: keputusan lebar konten (isChatWeb / isAiWorkspace —
  // container full-width + banner boost) DIPINDAH ke
  // components/arena/workspace-container.tsx (client, usePathname()). Header
  // middleware `x-pathname` yang dibaca di atas kini HANYA untuk gerbang login
  // RUTE_TANPA_GERBANG. Alasannya: bila header itu absen pada request pertama,
  // Obrolan jatuh ke container sempit max-w-[1280px] dan terlihat seperti
  // layout smartphone, padahal setelah refresh (header hadir) menjadi benar.
  // usePathname() di-seed dari URL request — benar di first paint dan refresh.
  // APK tetap memakai chrome penuh + BottomNav (kompatibilitas TWA tidak berubah).

  // Rank resmi diturunkan dari XP — sama dengan pola Student Shell.
  const rank = rankFromLevel(levelFromXp(user.xp || 0))

  return (
    <ShellLayout
 rootClassName="arena-theme min-h-screen pb-20 md:pb-0 ui-app-bg"
      sidebar={
        apk ? undefined : (
          <>
 <div className="p-5 bg-bc-murid">
              <Link href={umum ? UMUM_HOME : "/murid/beranda"} className="flex items-center gap-3 min-w-0">
                <img src="/brand/bc2026-icon.png" alt="" className="h-12 w-12 shrink-0 object-contain drop-shadow-md" />
                <div className="min-w-0">
                  <span className="shell-label font-extrabold text-bc-on-brand text-sm block truncate">BahasaCerdas</span>
                  <p className="shell-label text-[11px] font-semibold text-bc-on-brand/80">{umum ? "Pengguna Umum" : "Dasbor Murid"}</p>
                </div>
              </Link>
            </div>

 <div className="shell-user px-4 py-4 border-b border-bc-line bg-bc-tint">
              <div className="flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="shell-label text-sm font-bold text-bc-text truncate">{user.fullName}</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <IconTarget size={16} className="text-bc-violet shrink-0" />
                    <RankChip rank={rank} size={14} showTitle={false} compact />
                  </div>
                </div>
              </div>
            </div>

            {umum ? <UmumNavList /> : <ShellNavList />}
            {!umum && <RoleSections role={user.role} isFounder={user.isFounder} />}
            <ShellSidebarFooter />
          </>
        )
      }
      header={
        <>
          <SwRegister />
          {/* Brand + bell + theme, shared with /murid header branding. No history-back arrow. */}
          <ArenaHeader showPremium={!umum && !apk} avatar={user.avatar} fullName={user.fullName} homeHref={umum ? UMUM_HOME : "/murid/beranda"} />
        </>
      }
      mainClassName="mx-auto px-0 w-full py-0"
      bottomNav={
        <>
          {/* STEP 5.0 — MOBILE NAVIGATION CONSOLIDATION.
              Web mobile arena memakai SATU student mobile nav yang sama dengan
              /murid/* (komponen MuridMobileNav — no duplicate). APK memakai
              chrome penuh + BottomNav-nya sendiri (kompatibilitas TWA tidak
              berubah). Halaman fullscreen game/kerjakan tetap menutup nav via
              CSS :has(.game-fullscreen)/:has(.owns-bottom-bar). */}
          {umum ? <UmumMobileNav /> : <>{apk ? <BottomNav /> : <MuridMobileNav fullName={user.fullName} role={user.role} isFounder={user.isFounder} />}</>}
        </>
      }
    >
      <ArenaClientWrapper>
        <ArenaWorkspaceContainer apk={apk}>{umum ? <UmumRouteGate>{children}</UmumRouteGate> : children}</ArenaWorkspaceContainer>
      </ArenaClientWrapper>
    </ShellLayout>
  )
}
