// Client-safe hostname and routing contract. Trust the exact HTTP Host, never
// X-Forwarded-Host, substring matches, a query parameter, or a client cookie.
export const JUNIOR_HOST = "junior.bahasacerdas.com";
export const JUNIOR_ORIGIN = "https://" + JUNIOR_HOST;
export const BC_ORIGIN = "https://www.bahasacerdas.com";
export const JUNIOR_LOGIN = "/junior-website/masuk";
export const JUNIOR_TEACHER_HOME = "/junior-website/guru";
export const JUNIOR_REGISTER = "/junior-website/daftar";
export const JUNIOR_ACCESS = "/junior-website/akses";
export const JUNIOR_MFA = "/junior-website/verifikasi";
export const JUNIOR_EXIT = "/junior-website/kembali";
export const JUNIOR_COOKIE = "__Host-bc-junior-auth";
export const JUNIOR_LOCAL_COOKIE = "sb-junior-local-auth";

export function juniorHost(host: string | null | undefined, production = process.env.NODE_ENV === "production"): boolean {
  if (!host) return false;
  const exact = host.toLowerCase();
  return exact === JUNIOR_HOST || (!production && /^junior\.localhost(?::[1-9][0-9]{0,4})?$/.test(exact));
}

export function juniorDomainEnabled(env = process.env): boolean {
  return env.JUNIOR_DOMAIN_ENABLED === "1" &&
    (env.NODE_ENV !== "production" || env.JUNIOR_DOMAIN_LEGACY_COOKIES_MIGRATED === "1");
}

export function juniorSessionOptions(host: string | null | undefined) {
  if (!juniorHost(host)) return undefined;
  const secure = host?.toLowerCase() === JUNIOR_HOST;
  // Separate storage key means the legacy main-domain sb-* session is ignored.
  // __Host- is browser-enforced Secure + Path=/ + no Domain.
  return { name: secure ? JUNIOR_COOKIE : JUNIOR_LOCAL_COOKIE, secure, path: "/", sameSite: "lax" as const };
}

export function isJuniorSessionCookie(name: string, host: string | null | undefined) {
  const options = juniorSessionOptions(host);
  return !!options && (name === options.name || name.startsWith(options.name + "."));
}

const pagePaths = new Set(["/", "/junior", "/junior/pratinjau", "/junior/pratinjau/bermain-kata", "/junior/pratinjau/buku", "/junior/pratinjau/guru", "/junior/nalar", JUNIOR_TEACHER_HOME, JUNIOR_REGISTER, JUNIOR_LOGIN, JUNIOR_ACCESS, JUNIOR_MFA, JUNIOR_EXIT]);
const legacyEntryPaths = new Set(["/login", "/arena/login", "/auth/arena-login"]);
const legacyExitPaths = new Set(["/guru/beranda", "/admin", "/murid/pengaturan", "/murid/gabung-kelas", "/umum", "/arena", "/murid/beranda", "/auth/akses-ditolak"]);
const juniorStatic = /^\/(?:junior\/(?:karakter|soal)\/[a-zA-Z0-9_./-]+\.(?:webp|png|jpg|jpeg|svg)|brand\/bc2026-[a-zA-Z0-9-]+\.png)$/;
export function juniorStaticAllowed(path: string): boolean {
  return (juniorStatic.test(path) || path === "/images/bermain-kata/bermain-kata.webp") && !path.includes("..");
}

export function juniorPathDecision(path: string, local: boolean): "landing" | "allow" | "login" | "mfa" | "exit" | "static" | "deny" {
  if (path === "/") return "landing";
  if (legacyEntryPaths.has(path)) return "login";
  if (path === "/auth/verifikasi-founder") return "mfa";
  if (legacyExitPaths.has(path)) return "exit";
  if (juniorStaticAllowed(path) || path.startsWith("/_next/static/") || path === "/_next/image") return "static";
  if (pagePaths.has(path) || /^\/junior\/(?:pratinjau\/)?pelajaran\/[A-Za-z0-9_-]+$/.test(path)) return "allow";
  if (/^\/junior\/pratinjau\/buku\/BC-K[1-6]-(?:B[0-9]+|S[12])-[0-9]+$/.test(path)) return "allow";
  if (/^\/api\/arena-junior\/(?:kurikulum|(?:pratinjau\/)?pelajaran\/[A-Za-z0-9_-]+\/(?:submit|media\/[A-Za-z0-9_-]+))$/.test(path)) return "allow";
  if (/^\/api\/arena-junior\/pratinjau\/art\/(cerdas|kata|baca|tulis|dengar-scene|bicara-scene|baca-scene|tulis-scene|grade-momo|grade-suku|grade-rara|grade-rima|grade-loka|grade-pijar|grade-aksa|hero-play|register-guru|register-murid)$/.test(path)) return "allow";
  if (/^\/api\/arena-junior\/brand\/(cerdas|kata|baca|tulis|dengar-scene|bicara-scene|baca-scene|tulis-scene|grade-momo|grade-suku|grade-rara|grade-rima|grade-loka|grade-pijar|grade-aksa|hero-play|register-guru|register-murid)$/.test(path)) return "allow";
  if (/^\/api\/junior\/nalar-preview\/[A-Za-z0-9_./-]+$/.test(path) && !path.includes("..")) return "allow";
  if (path === "/api/junior-domain/logout" || (local && path === "/api/e2e/masuk")) return "allow";
  return "deny";
}

export function juniorOrigin(host: string | null | undefined, production = process.env.NODE_ENV === "production") {
  if (!juniorHost(host, production)) return null;
  return host!.toLowerCase() === JUNIOR_HOST ? JUNIOR_ORIGIN : "http://" + host!.toLowerCase();
}

export function juniorMutationAllowed(method: string, host: string | null, origin: string | null, production = process.env.NODE_ENV === "production") {
  return ["GET", "HEAD", "OPTIONS"].includes(method) || (origin !== null && origin === juniorOrigin(host, production));
}

export type JuniorClass = "junior" | "senior" | "unverified";
export function currentJuniorSchoolYear(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "numeric" }).formatToParts(now);
  const year = Number(parts.find(p => p.type === "year")?.value);
  const month = Number(parts.find(p => p.type === "month")?.value);
  const start = month >= 7 ? year : year - 1;
  return `${start}/${start + 1}`;
}

export function classifyJuniorClass(groups: readonly { grade: string; isActive: boolean; tahunAjaran: string | null }[], year: string): JuniorClass {
  const grades = [...new Set(groups.filter(g => g.isActive && g.tahunAjaran?.trim() === year).map(g => g.grade.trim().toUpperCase()))];
  if (grades.length !== 1) return "unverified";
  if (["TK","I","II","III","IV","V","VI"].includes(grades[0])) return "junior";
  if (["VII","VIII","IX","X","XI","XII"].includes(grades[0])) return "senior";
  return "unverified";
}

export type JuniorAccess = "anonymous" | "mfa" | "founder" | "teacher" | "student" | "senior" | "consent" | "class" | "closed" | "role";
export function decideJuniorAccess(input: { role: string; founder: boolean; mfaRequired: boolean; consent: boolean; kelas: JuniorClass; studentsEnabled: boolean; teachersEnabled?:boolean; hasOwnJuniorClass?:boolean }): JuniorAccess {
  if (input.founder) return input.mfaRequired ? "mfa" : "founder";
  if (input.role === "GURU" && input.teachersEnabled && input.hasOwnJuniorClass) return "teacher";
  if (input.role !== "MURID") return "role";
  if (input.kelas === "senior") return "senior";
  if (input.kelas !== "junior") return "class";
  if (!input.consent) return "consent";
  if (!input.studentsEnabled) return "closed";
  return "student";
}
