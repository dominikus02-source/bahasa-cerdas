/**
 * JUMPA — rute riwayat untuk aplikasi Android dan label peran profil.
 * Cek statis + kontrak bentuk respons (tanpa DB). Jalankan: npm run test:jumpa-history
 */
import { existsSync, readFileSync } from "fs";
import { join as pathJoin } from "path";
import { roleLabel } from "../lib/auth/roles";
import { isValidRoomCode } from "../lib/jumpa/code";

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean) {
  if (cond) {
    passed++;
    console.log(`  ✅ ${label}`);
  } else {
    failed++;
    console.log(`  ❌ ${label}`);
  }
}
const read = (p: string) => readFileSync(pathJoin(process.cwd(), p), "utf8");

console.log("\n=== JUMPA RIWAYAT + LABEL PERAN ===\n");

const historyPath = "app/api/jumpa/rooms/history/route.ts";
check("Rute statis rooms/history ada", existsSync(pathJoin(process.cwd(), historyPath)));
const history = read(historyPath);
check("Rute digerbang flag JUMPA", history.includes("jumpaDisabledResponse()"));
check("Rute memakai getUser (cookie atau Bearer)", history.includes("getUser()"));
check("Rute memanggil loadRoomHistory", history.includes("loadRoomHistory(user)"));
check("Respons memuat live, upcoming, dan past", history.includes("live: data.live") && history.includes("upcoming: data.upcoming") && history.includes("past: data.past"));
check("Tanpa login → 401", history.includes("UNAUTHORIZED"));
check("Gagal penyimpanan → 503, bukan daftar palsu", history.includes("STORAGE_UNAVAILABLE"));
check("Akun kosong tidak diubah menjadi 404", !history.includes("Ruang tidak ditemukan"));

const roomLookup = read("app/api/jumpa/rooms/[code]/route.ts");
check("Kode ruang 'history' memang tidak sah (penyebab 404 lama)", !isValidRoomCode("history"));
check("Pencarian ruang tetap menolak kode tidak sah", roomLookup.includes("isValidRoomCode(code)") && roomLookup.includes("Ruang tidak ditemukan."));

/** Bentuk yang dibaca aplikasi JUMPA: HistoryData.fromJson → live/upcoming/past. */
function appHistoryShape(json: unknown): { live: unknown[]; upcoming: unknown[]; past: unknown[] } {
  const root = json && typeof json === "object" ? (json as Record<string, unknown>) : {};
  const list = (key: string) => (Array.isArray(root[key]) ? (root[key] as unknown[]) : []);
  return { live: list("live"), upcoming: list("upcoming"), past: list("past") };
}
const empty = appHistoryShape({ effective: "GURU", live: [], upcoming: [], past: [] });
check("Akun kosong: aplikasi membaca tiga daftar kosong", empty.live.length === 0 && empty.upcoming.length === 0 && empty.past.length === 0);
const filled = appHistoryShape({
  live: [{ code: "abc-defg-hjk", title: "Kelas", kind: "KELAS" }],
  upcoming: [{ code: "abc-defg-hjm", title: "Besok", kind: "KELAS", scheduledAt: "2026-12-31T02:30:00.000Z" }],
  past: [{ code: "abc-defg-hjn", title: "Kemarin", kind: "KELAS", attended: 24 }],
});
check("Aplikasi membaca jadwal dari upcoming", filled.upcoming.length === 1);
check("Aplikasi membaca riwayat dari past", filled.past.length === 1);
check("Aplikasi membaca ruang berlangsung dari live", filled.live.length === 1);

const me = read("app/api/user/me/route.ts");
check("/api/user/me membaca Bearer bila cookie tidak ada", me.includes("extractBearerToken") && me.includes("getClaims(accessToken)"));
check("/api/user/me menambah roleLabel tanpa mengganti role", me.includes("roleLabel(synced.role, synced.isFounder === true)") && me.includes("role: true"));
check("Cookie tetap dicoba lebih dulu", me.indexOf('getClaimsBounded(supabase, "GET /api/user/me")') < me.indexOf("GET /api/user/me bearer"));

const nativeMe = read("app/api/me/route.ts");
check("/api/me menambah roleLabel", nativeMe.includes("roleLabel(user.role, user.isFounder === true)"));
check("/api/me tetap mengembalikan role dan isFounder", nativeMe.includes("role: user.role") && nativeMe.includes("isFounder: user.isFounder"));

check("Founder → Founder", roleLabel("ADMIN", true) === "Founder");
check("Guru → Guru", roleLabel("GURU", false) === "Guru");
check("Murid → Murid", roleLabel("MURID", false) === "Murid");
check("Admin → Admin", roleLabel("ADMIN", false) === "Admin");
check("Umum → Umum", roleLabel("UMUM", false) === "Umum");

const planSrc = read("lib/jumpa/account-plan.ts");
check("Paket akun memakai resolvePlan yang sudah ada", planSrc.includes("resolvePlan(userId)") && planSrc.includes("tierForRoomKind"));
check("Paket akun tidak mengarang tanggal", planSrc.includes("premiumUntil") && planSrc.includes("trialEndsAt") && planSrc.includes("subscriptionEndsAt"));
check("/api/user/me mengirim jumpaTierLabel dan planExpiresAt", me.includes("jumpaTierLabel: accountPlan.jumpaTierLabel") && me.includes("planExpiresAt: accountPlan.planExpiresAt"));
check("/api/me mengirim paket JUMPA", nativeMe.includes("jumpaTierLabel: accountPlan.jumpaTierLabel"));
check("Halaman akun JUMPA ada", existsSync(pathJoin(process.cwd(), "app/jumpa/akun/page.tsx")));
const akun = read("app/jumpa/akun/page.tsx");
check("Halaman akun menampilkan paket dan tanggal", akun.includes("Paket JUMPA") && akun.includes("Berlaku sampai") && akun.includes("jumpaTierLabel"));
check("Beranda JUMPA menampilkan lencana paket di samping nama", read("components/jumpa/JumpaHome.tsx").includes("accountPlan.label"));
check("Logo resmi dipakai di beranda dan akun", read("components/jumpa/JumpaHome.tsx").includes("JumpaLogo") && akun.includes("JumpaLogo") && existsSync(pathJoin(process.cwd(), "public/jumpa/jumpa_logo.png")));

console.log(`\n${failed === 0 ? "LULUS" : "GAGAL"} ${passed} lulus, ${failed} gagal\n`);
if (failed > 0) process.exit(1);
