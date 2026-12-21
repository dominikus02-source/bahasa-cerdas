"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home, Search, Sparkles, Store, Gamepad2, Users, BookOpen, ClipboardCheck,
  Bot, User, CalendarDays, ChevronDown, Menu, X, LogOut, Wallet, Gem,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { RoleSections } from "@/components/shell/RoleSections";
import {
  NAV_ICON_CLASS,
  NAV_ICON_STROKE,
  NAV_ICON_INACTIVE,
  NAV_LINK_BASE,
  NAV_LINK_INACTIVE,
  DISCLOSURE_ICON_CLASS,
} from "@/components/shell/icon-tokens";

/**
 * Guru Navigation V2 — Information Architecture sederhana.
 *
 * Aturan (TARGET IA):
 * - Maksimal 1 level submenu (Parent → Child, tidak ada Grandchild).
 * - Sidebar hanya menampilkan "tujuan utama guru", kompleksitas dipindah ke
 *   dalam halaman (tabs / section / filter internal).
 * - Grup dengan satu destination dirender sebagai link langsung (tanpa accordion).
 * - Tidak ada menu alias / duplikat. Route lama tetap hidup dan bisa diakses
 *   langsung, hanya tidak lagi tampil sebagai menu terpisah.
 */
interface NavLink {
  label: string;
  href: string;
  /** Prefix tambahan yang ikut menandai link ini aktif (mis. /guru/gradebook
   *  ikut menandai "Nilai" aktif meski destination utamanya /guru/penilaian). */
  activeOn?: string[];
}

interface NavGroup {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Destination tunggal — dirender sebagai link langsung. */
  href?: string;
  /** Children (depth 1). Tidak boleh mengandung `sub` (depth 2). */
  links?: NavLink[];
  founderOnly?: boolean;
}

/**
 * Guru Navigation V2 — Teacher Center.
 * IA target: Beranda → Pusat Literasi → Alat Ajar → Kelasku → Gim → Toko Karya
 * → Simulasi & Tes → Alat NARA → NARA → Komunitas → Kalender → Profil.
 * Akses Panel Admin untuk founder via RoleSections ("Akses Founder"), bukan
 * entry nav terpisah di sidebar guru.
 * Semua route lama yang dihapus dari sidebar TETAP hidup dan bisa diakses
 * langsung (no route deletion).
 */
const GURU_ICON_ACTIVE = "text-blue-600 dark:text-blue-300";
const GURU_LINK_ACTIVE = "bg-blue-50 text-blue-700 font-semibold dark:bg-blue-500/15 dark:text-blue-300";

export const GURU_NAV: NavGroup[] = [
  {
    id: "beranda",
    label: "Beranda",
    icon: Home,
    href: "/guru/beranda",
  },
  {
    id: "panggung",
    label: "Pusat Literasi",
    icon: Sparkles,
    href: "/guru/feed-karya",
  },
  {
    id: "alat-ajar",
    label: "Alat Ajar",
    icon: BookOpen,
    links: [
      { label: "Buat Soal", href: "/guru/soal" },
      { label: "Bank Soal", href: "/guru/bank-soal" },
      { label: "Perangkat Ajar", href: "/guru/perangkat-ajar" },
      { label: "Materi Ajar", href: "/guru/materi-ajar" },
      { label: "Buku Ajar", href: "/guru/panduan-guru" },
      // Media Pembelajaran = konsolidasi Video Pembelajaran + Artikel.
      { label: "Media Pembelajaran", href: "/guru/media-pembelajaran" },
    ],
  },
  {
    id: "kelasku",
    label: "Kelasku",
    icon: Users,
    // STEP 6.8 — NAVIGATION SIMPLIFICATION: Kelasku = SATU destination.
    // Tidak ada child nav (Dashboard Kelas/Tugas/Nilai/Data Siswa) di sidebar;
    // semua fungsi berada DI DALAM konteks kelas (tab Aktivitas/Materi/Tugas/
    // Nilai/Orang). Halaman lama (/guru/tugas-murid, /guru/penilaian,
    // /guru/gradebook, /guru/data-siswa) TETAP hidup dan diakses dari dalam
    // kelas — capability preserved, navigation disederhanakan.
    href: "/guru/kelasku",
  },
  {
    id: "gim",
    label: "Gim",
    icon: Gamepad2,
    href: "/guru/game",
  },
  {
    id: "toko",
    label: "Toko Karya",
    icon: Store,
    href: "/guru/toko-karya",
  },
  {
    id: "penghasilan",
    label: "Guru Cerdas Sejahtera",
    icon: Wallet,
    href: "/guru/komisi",
  },
  {
    id: "simulasi",
    label: "Simulasi & Tes",
    icon: ClipboardCheck,
    links: [
      { label: "Simulasi UKBI", href: "/guru/simulasi/ukbi" },
      { label: "Simulasi TKA", href: "/guru/simulasi/tka" },
      {
        // Laporan Simulasi = hub yang menggabungkan Hasil Simulasi,
        // Tinjau Jawaban, dan Dokumen Latihan Murid dalam satu halaman.
        label: "Laporan Simulasi",
        href: "/guru/evaluasi-simulasi",
        // Route legacy tetap hidup (backward compatible); activeOn menjaga
        // item ini tetap aktif saat guru masuk lewat /guru/hasil-simulasi,
        // /guru/tinjau-simulasi, atau /guru/dokumen-latihan.
        activeOn: ["/guru/hasil-simulasi", "/guru/tinjau-simulasi", "/guru/dokumen-latihan"],
      },
      { label: "BIGT", href: "/guru/bigt" },
    ],
  },
  {
    id: "ai",
    label: "Alat NARA",
    icon: Bot,
    href: "/guru/ai-tools",
  },
  {
    id: "ai-bc",
    label: "NARA",
    icon: Sparkles,
    href: "/guru/ai-bc",
  },
  {
    id: "komunitas",
    label: "Komunitas",
    icon: Users,
    href: "/guru/komunitas",
  },
  {
    id: "kalender",
    label: "Kalender",
    icon: CalendarDays,
    href: "/guru/olimpiade",
  },
  {
    id: "premium",
    label: "Premium",
    icon: Gem,
    href: "/guru/berlangganan",
  },
  {
    id: "profil",
    label: "Profil",
    icon: User,
    href: "/guru/profile",
  },
];

function isActive(pathname: string, href: string, activeOn?: string[]): boolean {
  if (href === "/guru/beranda") return pathname === href;
  if (activeOn?.some((p) => pathname.startsWith(p))) return true;
  return pathname.startsWith(href);
}

function NavLinks({
  group,
  pathname,
  onNavigate,
}: {
  group: NavGroup;
  pathname: string;
  onNavigate?: () => void;
}) {
  // Drawer seluler: grup dimulai tertutup kecuali berisi halaman aktif
  // (pengganti skrip WebView Android yang dulu menutup grup via DOM).
  const [open, setOpen] = useState(() =>
    !onNavigate || (group.links?.some((l) => isActive(pathname, l.href, l.activeOn)) ?? false),
  );

  // Grup destination tunggal → link langsung, tanpa accordion.
  if (group.href) {
    const active = isActive(pathname, group.href);
    return (
      <div className="mb-1.5">
        <Link
          href={group.href}
          onClick={onNavigate}
          aria-label={group.label}
          title={group.label}
          className={`${NAV_LINK_BASE} ${active ? GURU_LINK_ACTIVE : NAV_LINK_INACTIVE}`}
        >
          <group.icon
            className={`${NAV_ICON_CLASS} ${active ? GURU_ICON_ACTIVE : NAV_ICON_INACTIVE}`}
            strokeWidth={NAV_ICON_STROKE}
          />
          <span className="shell-label font-medium flex-1 text-left">{group.label}</span>
        </Link>
      </div>
    );
  }

  const active = group.links?.some((l) => isActive(pathname, l.href, l.activeOn)) ?? false;

  return (
    <div className="mb-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={group.label}
        aria-expanded={open}
        title={group.label}
        className={`${NAV_LINK_BASE} ${NAV_LINK_INACTIVE} ${active && open ? "text-blue-700 dark:text-blue-300" : ""}`}
      >
        <group.icon className={`${NAV_ICON_CLASS} ${active ? GURU_ICON_ACTIVE : NAV_ICON_INACTIVE}`} strokeWidth={NAV_ICON_STROKE} />
        <span className="shell-label font-medium flex-1 text-left">{group.label}</span>
        <ChevronDown className={`shell-label ${DISCLOSURE_ICON_CLASS} text-slate-400 dark:text-slate-500 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="shell-accordion ml-7 mb-1 flex flex-col gap-1 border-l border-blue-100/80 dark:border-blue-950/70 pl-3">
          {group.links?.map((link) => {
            const linkActive = isActive(pathname, link.href, link.activeOn);
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={onNavigate}
                className={`block rounded-lg py-1.5 px-3 text-xs transition-all ${
                  linkActive
 ? "bg-blue-50 text-blue-700 font-semibold dark:bg-blue-500/15 dark:text-blue-300"
 : "text-slate-500 hover:text-blue-700 hover:bg-blue-50/70 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Daftar nav lengkap — dipakai sidebar desktop & drawer mobile. */
const keywords: Record<string, string> = {
  "/guru/kelasku": "kelas tugas nilai siswa murid anggota penilaian",
  "/guru/media-pembelajaran": "video artikel aksara",
  "/guru/evaluasi-simulasi": "hasil jawaban dokumen latihan",
  "/guru/olimpiade": "olimpiade jadwal",
  "/guru/game": "arena permainan",
  "/guru/feed-karya": "tulisan karya",
};

export function GuruNavList({
  isFounder,
  onNavigate,
  sembunyikanPremium = false,
}: {
  isFounder: boolean;
  onNavigate?: () => void;
  /** Drawer ponsel sudah menampilkan Premium di atas; jangan dobel. */
  sembunyikanPremium?: boolean;
}) {
  const pathname = usePathname();
  const [search, setSearch] = useState({ path: pathname, value: "" });
  const query = search.path === pathname ? search.value : "";
  const words = query.trim().toLowerCase().split(/\s+/);
  const groups = GURU_NAV.filter((g) => (!g.founderOnly || isFounder) && !(sembunyikanPremium && g.id === "premium"));
  const matches = groups.flatMap(group => {
    const links: NavLink[] = group.links ?? (group.href ? [{ label: group.label, href: group.href }] : []);
    return links.filter(link => {
      const text = [group.label, link.label, keywords[link.href]].join(" ").toLowerCase();
      return words.every(word => text.includes(word));
    }).map(link => ({ link, group }));
  });
  return (
    <nav aria-label="Menu guru" className="py-4 px-3 flex-1 overflow-y-auto">
      <div className="shell-label mb-3">
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-bc-line bg-bc-surface px-3 focus-within:ring-2 focus-within:ring-bc-violet">
          <Search size={18} className="shrink-0 text-bc-text-2" aria-hidden />
          <input type="search" aria-label="Cari menu guru" placeholder="Cari menu" value={query}
            className="min-w-0 w-full min-h-11 bg-transparent text-base text-bc-text placeholder:text-bc-text-2"
            onChange={event => setSearch({ path: pathname, value: event.target.value })}
            onKeyDown={event => {
              if (event.key === "Escape" && query) {
                event.stopPropagation();
                setSearch({ path: pathname, value: "" });
              }
            }} />
        </label>
      </div>
      {query.trim() ? (
        <>
          <p role="status" className="shell-label px-2 pb-2 text-sm text-bc-text-2">
            {matches.length ? matches.length + " menu ditemukan" : "Menu tidak ditemukan. Coba kata lain."}
          </p>
          {matches.map(({ link, group }) => {
            const active = isActive(pathname, link.href, link.activeOn);
            return (
              <Link key={link.href} href={link.href} aria-label={link.label} title={link.label}
                aria-current={active ? "page" : undefined}
                onClick={() => { setSearch({ path: pathname, value: "" }); onNavigate?.(); }}
                className={`${NAV_LINK_BASE} ${active ? GURU_LINK_ACTIVE : NAV_LINK_INACTIVE}`}>
                <group.icon aria-hidden className={NAV_ICON_CLASS} strokeWidth={NAV_ICON_STROKE} />
                <span className="shell-label min-w-0">
                  <span className="block font-medium">{link.label}</span>
                  {group.links && <span className="block text-xs text-bc-text-2">{group.label}</span>}
                </span>
              </Link>
            );
          })}
        </>
      ) : groups.map((group) => (
        <NavLinks key={group.id} group={group} pathname={pathname} onNavigate={onNavigate} />
      ))}
    </nav>
  );
}

/** Bottom nav mobile guru (< md) + tombol menu drawer. */
export function GuruMobileNav({ role, isFounder }: { role: string; isFounder: boolean }) {
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setDrawer(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawer) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const trigger = menuButton.current;
    closeButton.current?.focus({ preventScroll: true });
    const desktop = window.matchMedia("(min-width: 768px)");
    const handleLayout = () => { if (desktop.matches) setDrawer(false); };
    desktop.addEventListener("change", handleLayout);
    return () => {
      desktop.removeEventListener("change", handleLayout);
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected && !desktop.matches) trigger.focus({ preventScroll: true });
    };
  }, [drawer]);

  const tabs = [
    { label: "Beranda", href: "/guru/beranda", icon: Home },
    { label: "Literasi", href: "/guru/feed-karya", icon: Sparkles },
    { label: "Gim", href: "/guru/game", icon: Gamepad2 },
    { label: "Profil", href: "/guru/profile", icon: User },
  ];

  return (
    <>
      <nav aria-label="Navigasi utama guru" className="bc-mobile-nav bc-primary-tabs fixed bottom-0 inset-x-0 z-40 md:hidden bg-bc-surface border-t border-bc-line safe-area-bottom">
        <div className="grid grid-cols-5 px-1 py-1">
          {tabs.map((tab) => {
            const active = pathname === tab.href || pathname.startsWith(tab.href + "/");
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-bc-sm font-semibold transition-colors"
              >
                <span className={`grid h-7 w-12 max-w-full place-items-center rounded-full ${active ? "bg-bc-aud-soft" : ""}`}>
                  <tab.icon className="size-5" aria-hidden />
                </span>
                {tab.label}
              </Link>
            );
          })}
          <button
            type="button"
            ref={menuButton}
            onClick={() => setDrawer(true)}
            aria-expanded={drawer}
            aria-controls="guru-mobile-menu"
            className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-bc-sm font-semibold"
          >
            <span className="grid h-7 w-12 max-w-full place-items-center rounded-full"><Menu className="size-5" aria-hidden /></span>
            Menu
          </button>
        </div>
      </nav>

      {drawer && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button type="button" tabIndex={-1} aria-label="Tutup menu guru" className="absolute inset-0 bg-black/45" onClick={() => setDrawer(false)} />
          <div id="guru-mobile-menu" role="dialog" aria-modal="true" aria-label="Menu Guru"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                setDrawer(false);
                return;
              }
              if (event.key !== "Tab") return;
              const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
                'a[href],button:enabled,input:enabled,summary,[tabindex="0"]',
              )).filter(el => el.getClientRects().length && el.tabIndex >= 0);
              const first = controls[0];
              const last = controls[controls.length - 1];
              if (first && last && document.activeElement === (event.shiftKey ? first : last)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
              }
            }}
            className="absolute inset-y-0 left-0 flex w-[50vw] max-w-[min(50vw,300px)] flex-col bg-white shadow-2xl dark:bg-slate-900">
            <div className="px-2.5 py-3 border-b border-gray-100 dark:border-slate-800 bg-gradient-to-r from-blue-700 to-blue-600 flex items-start justify-between gap-1.5">
              <div className="min-w-0 pt-1">
                <p className="font-bold text-white text-sm leading-tight [overflow-wrap:anywhere]">Menu Guru</p>
                <p className="text-[10px] text-blue-100 [overflow-wrap:anywhere]">BahasaCerdas</p>
              </div>
              <button
                type="button"
                onClick={() => setDrawer(false)}
                ref={closeButton}
                aria-label="Tutup menu"
                className="w-11 h-11 shrink-0 rounded-lg bg-white/20 dark:bg-slate-900/20 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
              {/* Premium terlihat langsung di atas daftar menu ponsel. */}
              <div className="px-3 pt-3">
                <Link
                  href="/guru/berlangganan"
                  onClick={() => setDrawer(false)}
                  aria-current={pathname.startsWith("/guru/berlangganan") ? "page" : undefined}
                  className={`flex min-h-12 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold transition-colors ${pathname.startsWith("/guru/berlangganan") ? "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" : "bg-gradient-to-r from-blue-50 to-violet-50 text-slate-800 hover:from-blue-100 hover:to-violet-100 dark:from-blue-950/40 dark:to-violet-950/40 dark:text-slate-100"}`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 text-white">
                    <Gem className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">Premium</span>
                </Link>
              </div>
              <GuruNavList isFounder={isFounder} onNavigate={() => setDrawer(false)} sembunyikanPremium />
              <RoleSections role={role} isFounder={isFounder} />
            </div>
            {/*
              APK Android lama menyuntik `#guru-mobile-menu > div:last-child {display:none}`
              (dulu menyembunyikan footer dev). Footer sudah dihapus, sehingga aturan itu
              menyembunyikan seluruh isi menu. Elemen ekor kosong ini menjaga isi menu tetap
              terlihat di APK yang sudah terpasang sampai APK baru dipasang.
            */}
            <div aria-hidden="true" data-bc-legacy-drawer-tail className="hidden" />
          </div>
        </div>
      )}
    </>
  );
}

export { LogOut };
