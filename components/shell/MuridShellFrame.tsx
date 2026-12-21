import Link from "next/link";
import { TeacherHomeShortcut } from "@/components/dashboard/TeacherHomeShortcut";
import type { ReactNode } from "react";
import { RankChip } from "@/components/gamification/RankChip";
import type { rankFromLevel } from "@/lib/gamification/ranks";
import AIFloatingButton, { NaraHeaderLink } from "@/components/shared/AIFloatingButton";
import { MuridBackBottom } from "@/components/dashboard/MuridBackBottom";
import { MobilePremiumLink } from "@/components/shared/MobilePremiumLink";
import { BrandMark } from "@/components/shared/BrandMark";
import { LogoutButton } from "@/components/dashboard/LogoutButton";
import { NotificationBell } from "@/components/dashboard/NotificationBell";
import { ShellSidebarToggle } from "@/components/dashboard/ShellSidebarToggle";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import MuridMobileNav from "@/components/dashboard/MuridMobileNav";
import { InstallBanner } from "@/components/InstallBanner";
import { IconTarget } from "@/lib/icons";
import UserAvatar from "@/components/arena/UserAvatar";
import { ShellNavList } from "@/components/shell/ShellNavList";
import { RoleSections } from "@/components/shell/RoleSections";
import { FounderDashboardSwitcher } from "@/components/shared/FounderDashboardSwitcher";

/**
 * Kerangka Student Shell (/murid/*): sidebar, header global, nav bawah.
 * Hanya tampilan — autentikasi & pengalihan tetap di
 * app/(dashboard)/murid/layout.tsx. Dipisah agar bisa dipratinjau dengan
 * data contoh (/pratinjau/shell, BC_UI_PREVIEW=1).
 */
export interface MuridShellUser {
  fullName?: string | null;
  avatar?: string | null;
  role: string;
  isFounder: boolean;
  email?: string | null;
}

export function MuridShellFrame({
  user,
  rank,
  children,
}: {
  user: MuridShellUser;
  rank: ReturnType<typeof rankFromLevel>;
  children: ReactNode;
}) {
  return (
 <div className="bc-murid-dashboard flex min-h-screen ui-app-bg">
 <aside className="shell-aside w-64 h-screen bg-bc-surface border-r border-bc-line hidden md:flex md:flex-col fixed left-0 top-0 shadow-bc-1">
 <div className="border-b border-bc-line bg-bc-surface px-4 py-3">
          <Link href="/murid/beranda" className="flex items-center gap-3 min-w-0">
            <img src="/brand/bc2026-icon.png" alt="" className="h-9 w-9 shrink-0 object-contain" />
            <div className="min-w-0">
              <span className="shell-label font-bold text-bc-text text-base block truncate">Bahasa<span className="text-bc-info">Cerdas</span></span>
              <p className="shell-label text-xs text-bc-text-2 block truncate">Dasbor Murid</p>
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

        <ShellNavList />

        <RoleSections role={user.role} isFounder={user.isFounder} />

 <div className="p-3 border-t border-bc-line bg-bc-surface-2 flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <LogoutButton />
          </div>
          <ShellSidebarToggle />
        </div>
      </aside>

      <div className="shell-main flex-1 min-w-0 md:ml-64 flex flex-col">
 <header className="bc-nav-header shrink-0 sticky top-0 z-30 flex items-center justify-between gap-2 px-3 sm:px-4 md:px-6 h-14 bg-bc-surface border-b border-bc-line">
          <div className="flex min-w-0 flex-1 items-center"><div className="min-w-0 flex-1 md:hidden"><BrandMark href="/murid/beranda" /></div><span className="hidden text-sm font-semibold text-bc-text md:block">Murid</span></div>
          <div className="bc-nav-tools flex min-w-0 items-center gap-0.5 sm:gap-1 md:gap-2">
            <FounderDashboardSwitcher user={user} compact />
            <div className="hidden md:block"><UserAvatar
              size={36}
              avatar={user.avatar}
              initials={user.fullName?.charAt(0).toUpperCase() || "M"}
              gradient="from-violet-500 to-purple-600"
              textClassName="text-sm"
              className="shadow-md"
            /></div>
            <MobilePremiumLink />
            {/* Founder: pemilih peran memakan ruang; NARA tetap ada via tombol mengambang. */}
            {user.isFounder ? <div className="hidden lg:flex"><NaraHeaderLink /></div> : <NaraHeaderLink />}
            <NotificationBell />
            <ThemeToggle />
          </div>
        </header>
        <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8 bg-transparent">
          <InstallBanner />
          {(user.role === "GURU" || user.isFounder) && <TeacherHomeShortcut />}
          {children}
          <MuridBackBottom />
        </main>
      </div>

      <MuridMobileNav />
      <AIFloatingButton />
    </div>
  );
}
