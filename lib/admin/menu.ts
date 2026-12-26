import {
  Target, Users, BookOpen, DollarSign, Activity, ShieldCheck, Bot, LineChart,
  Trophy, Presentation, FileText, ShoppingBag, Film, CalendarDays, BarChart3,
  TrendingUp, Coins, MessageCircle, Briefcase, Database, Settings, ScrollText, ShieldAlert,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { FINANCE_TABS } from "@/lib/finance/nav";

export interface AdminMenuPermissions {
  activationReport: boolean;
  batchPrint: boolean;
}
export const NO_BOOK_ACCESS: AdminMenuPermissions = { activationReport: false, batchPrint: false };

interface MenuItem {
  label: string;
  href: string;
  icon: LucideIcon;
  permission?: keyof AdminMenuPermissions;
  aliases?: string[];
}
interface MenuDomain {
  id: string;
  label: string;
  icon: LucideIcon;
  items: MenuItem[];
}

const ADMIN_MENU: MenuDomain[] = [
  { id: "ringkasan", label: "Ringkasan", icon: Target, items: [
    { label: "Dasbor Founder", href: "/admin/executive", icon: Target },
    { label: "BC Agent", href: "/admin/agent", icon: Bot },
  ] },
  { id: "pembelajaran", label: "Pengguna & Pembelajaran", icon: Users, items: [
    { label: "Pengguna", href: "/admin/users", icon: Users },
    { label: "Analitik Belajar", href: "/admin/analytics", icon: LineChart },
    { label: "Arena", href: "/admin/arena", icon: Trophy },
    { label: "Persetujuan Wali", href: "/admin/guardian-consent", icon: ShieldCheck },
  ] },
  { id: "konten", label: "Konten & Buku", icon: BookOpen, items: [
    { label: "Materi Ajar", href: "/admin/materi/generate-ppt", icon: Presentation },
    { label: "Bank Soal", href: "/admin/bank-soal", icon: FileText },
    { label: "Toko Karya", href: "/admin/karya", icon: ShoppingBag },
    { label: "Video", href: "/admin/video", icon: Film },
    { label: "Media asli buku", href: "/admin/buku-media", icon: Film },
    { label: "Artikel", href: "/admin/artikel", icon: FileText },
    { label: "Aktivasi Buku", href: "/admin/buku-interaktif/aktivasi", icon: BookOpen, permission: "activationReport" },
    { label: "Batch Cetak", href: "/admin/buku-interaktif", icon: FileText, permission: "batchPrint" },
  ] },
  { id: "keuangan", label: "Keuangan", icon: DollarSign, items: [
    // The finance hub already exposes its six tabs. One menu entry keeps
    // every route reachable, with the active tab resolved by the hub itself.
    { label: "Pusat Keuangan", href: "/admin/keuangan", icon: DollarSign, aliases: FINANCE_TABS.map(t => t.href) },
    { label: "Risiko Guru", href: "/admin/teacher-risk", icon: ShieldAlert },
  ] },
  { id: "operasional", label: "Operasional", icon: Activity, items: [
    { label: "Pantau Sistem", href: "/admin/monitoring", icon: Activity },
    { label: "Analitik AI", href: "/admin/ai-analytics", icon: BarChart3 },
    { label: "Pemakaian Fitur", href: "/admin/feature-usage", icon: TrendingUp },
    { label: "Kuota AI", href: "/admin/ai-quota", icon: Coins },
    { label: "Komunitas", href: "/admin/komunitas", icon: MessageCircle },
    { label: "Lowongan", href: "/admin/loker", icon: Briefcase },
    { label: "Webinar", href: "/admin/webinar", icon: CalendarDays },
  ] },
  { id: "tata-kelola", label: "Tata Kelola", icon: ShieldCheck, items: [
    { label: "Pusat Data", href: "/admin/data-center", icon: Database },
    { label: "Founder & Audit", href: "/admin/founder", icon: ScrollText },
    { label: "Pengaturan", href: "/admin/pengaturan", icon: Settings },
  ] },
];

export function adminMenu(permissions: AdminMenuPermissions = NO_BOOK_ACCESS): MenuDomain[] {
  return ADMIN_MENU.map(domain => ({
    ...domain,
    items: domain.items.filter(item => !item.permission || permissions[item.permission]),
  })).filter(domain => domain.items.length > 0);
}

export function activeAdminMenu(pathname: string, permissions: AdminMenuPermissions = NO_BOOK_ACCESS) {
  const normalized = pathname.replace(/\/$/, "");
  const path = normalized === "/admin" ? "/admin/executive" : normalized;
  // Never highlight a parent link as a stand-in for a restricted child.
  if ((path === "/admin/buku-interaktif/aktivasi" || path.startsWith("/admin/buku-interaktif/aktivasi/")) && !permissions.activationReport) return null;
  let result: { domainId: string; href: string; specificity: number } | null = null;
  for (const domain of adminMenu(permissions)) {
    for (const item of domain.items) {
      for (const route of [item.href, ...(item.aliases ?? [])]) {
        if ((path === route || path.startsWith(route + "/")) && (!result || route.length > result.specificity)) {
          result = { domainId: domain.id, href: item.href, specificity: route.length };
        }
      }
    }
  }
  return result;
}

export const ADMIN_QUICK_TABS = [
  { label: "Ringkas", href: "/admin/executive", domainId: "ringkasan", icon: Target },
  { label: "Pengguna", href: "/admin/users", domainId: "pembelajaran", icon: Users },
  { label: "Konten", href: "/admin/bank-soal", domainId: "konten", icon: BookOpen },
  { label: "Keuangan", href: "/admin/keuangan", domainId: "keuangan", icon: DollarSign },
] as const;
