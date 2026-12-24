import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { adminMenu, activeAdminMenu, NO_BOOK_ACCESS, ADMIN_QUICK_TABS } from "../lib/admin/menu";
import { FINANCE_TABS } from "../lib/finance/nav";

const baseRoutes = [
  "/admin/executive", "/admin/agent", "/admin/users", "/admin/keuangan", "/admin/premium",
  "/admin/payments", "/admin/teacher-payouts", "/admin/withdrawals", "/admin/keuangan/buku-kas",
  "/admin/teacher-risk", "/admin/materi/generate-ppt", "/admin/bank-soal", "/admin/karya",
  "/admin/video", "/admin/artikel", "/admin/analytics", "/admin/arena", "/admin/ai-analytics",
  "/admin/feature-usage", "/admin/ai-quota", "/admin/monitoring", "/admin/komunitas", "/admin/loker",
  "/admin/data-center", "/admin/pengaturan", "/admin/founder", "/admin/guardian-consent", "/admin/webinar",
];
const allPermissions = { activationReport: true, batchPrint: true };
const read = (path: string) => readFileSync(path, "utf8");

test("six domains, no duplicate links; each former destination remains mapped", () => {
  const domains = adminMenu(allPermissions);
  assert.equal(domains.length, 6);
  const items = domains.flatMap(g => g.items);
  assert.equal(items.length, new Set(items.map(x => x.href)).size);
  for (const route of baseRoutes) assert.ok(activeAdminMenu(route, allPermissions), route);
  assert.ok(items.some(x => x.href === "/admin/agent"), "BC Agent in shared menu");
  assert.ok(items.length < baseRoutes.length, "flattened finance tab duplication removed");
});

test("all existing finance tabs map to their existing hub; no route rewrite", () => {
  for (const tab of FINANCE_TABS) {
    assert.equal(activeAdminMenu(tab.href)?.href, "/admin/keuangan", tab.href);
    assert.equal(activeAdminMenu(tab.href)?.domainId, "keuangan");
  }
  assert.equal(activeAdminMenu("/admin/teacher-risk")?.href, "/admin/teacher-risk");
});

test("deep and boundary paths select a unique most-specific destination", () => {
  assert.equal(activeAdminMenu("/admin")?.href, "/admin/executive");
  assert.equal(activeAdminMenu("/admin/")?.href, "/admin/executive");
  assert.equal(activeAdminMenu("/admin/agent/history/one")?.href, "/admin/agent");
  assert.equal(activeAdminMenu("/admin/bank-soal/a")?.href, "/admin/bank-soal");
  assert.equal(activeAdminMenu("/admin/users-other"), null);
  assert.equal(activeAdminMenu("/admin/buku-interaktif/aktivasi", allPermissions)?.href, "/admin/buku-interaktif/aktivasi");
});

test("permission combinations never render or highlight denied book pages", () => {
  for (const activationReport of [false,true]) for (const batchPrint of [false,true]) {
    const permissions = { activationReport, batchPrint };
    const hrefs = adminMenu(permissions).flatMap(x => x.items.map(y => y.href));
    assert.equal(hrefs.includes("/admin/buku-interaktif/aktivasi"), activationReport);
    assert.equal(hrefs.includes("/admin/buku-interaktif"), batchPrint);
    assert.equal(Boolean(activeAdminMenu("/admin/buku-interaktif/aktivasi", permissions)), activationReport);
    assert.equal(Boolean(activeAdminMenu("/admin/buku-interaktif", permissions)), batchPrint);
  }
  assert.equal(NO_BOOK_ACCESS.activationReport, false);
  assert.equal(NO_BOOK_ACCESS.batchPrint, false);
});

test("desktop and mobile share the renderer and server-authorized permissions", () => {
  const desktop = read("components/admin/AdminSidebar.tsx");
  const mobile = read("components/admin/AdminMobileNav.tsx");
  const layout = read("app/(dashboard)/admin/layout.tsx");
  const executive = read("app/(dashboard)/admin/executive/page.tsx");
  for (const shell of [desktop,mobile]) assert.ok(shell.includes("<AdminNavMenu permissions={permissions}"));
  for (const server of [layout,executive]) {
    assert.ok(server.includes("Boolean(lingkupLaporanAktivasi(user))"));
    assert.ok(server.includes("batchPrint: isSuperFounder(user)"));
    assert.ok(server.includes("await getUser()"));
  }
  assert.equal(ADMIN_QUICK_TABS.length, 4);
  assert.ok(mobile.includes("showModal()") && mobile.includes("aria-haspopup=\"dialog\""));
  assert.ok(desktop.includes("leaveAccount") && mobile.includes("leaveAccount"));
});

test("founder summary discloses metric caveats without removing protected repair", () => {
  const view = read("components/admin/ExecutiveDashboardView.tsx");
  assert.ok(view.includes("Belum diperiksa di ringkasan ini"));
  assert.ok(view.includes("tidak mencakup UMUM"));
  assert.ok(view.includes("bukan pengukuran aktivitas belajar"));
  assert.ok(view.includes("tidak sama dengan arus kas"));
  assert.ok(view.includes("Konversi Premium belum ditampilkan"));
  assert.ok(view.includes('label="Premium tercatat"') && view.includes("belum direkonsiliasi dengan hak aktif"));
  assert.ok(view.includes("livePulseOpen &&") && view.includes("onToggle={event => setLivePulseOpen(event.currentTarget.open)}"));
  // P14's explicit payment controller owns the repair payload; never mount
  // repair before the founder opens a successfully loaded, affected detail.
  assert.match(view, /payment\.detailOpen && payment\.detail\.status === "ready" && \(payment\.detail\.data\.summary\.totalAffected > 0\s*\? <PaymentHealthAlert data=\{payment\.detail\.data\}/);
  assert.ok(view.includes("event.currentTarget.open ? paymentController.current?.openDetail() : paymentController.current?.closeDetail()"));
  const detailRoute = read("app/api/admin/executive-details/route.ts");
  assert.ok(detailRoute.includes("await getUser()"));
  assert.ok(detailRoute.includes("if (!user?.isFounder)"));
  assert.ok(detailRoute.includes('withAdmin(adminGET, { route: "/api/admin/executive-details", method: "GET" })'));
  assert.ok(detailRoute.includes('"Cache-Control": "private, no-store"'));
  const repair = read("components/admin/PaymentHealthAlert.tsx");
  assert.ok(repair.includes("useTypedConfirm") && repair.includes("adminConfirmHeaders()"));
  assert.ok(repair.includes('"/api/admin/analytics/payment-health/fix"'));
  assert.ok(!view.includes("dataQualityCriticalCount: 0"));
  assert.ok(view.includes("permissions.activationReport") && view.includes("permissions.batchPrint"));
});
