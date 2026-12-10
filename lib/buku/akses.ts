import { normalisasiKodeBuku } from "./audio";

// Exact namespace; no other pages change how they enter login.
export function jalurBukuInteraktif(pathname: string): boolean {
  return pathname === "/b" || pathname.startsWith("/b/");
}

export function tujuanBukuInteraktif(kode: unknown): string {
  const tepat = normalisasiKodeBuku(kode);
  return tepat ? `/b/${tepat}` : "/b";
}

export function loginBukuInteraktif(kode?: unknown): string {
  return `/login?${new URLSearchParams({ next: tujuanBukuInteraktif(kode) })}`;
}

/** Terima hanya tujuan buku, bukan redirect umum atau query yang dapat membawa URL lain. */
export function tujuanBukuDariNext(next: unknown): string | null {
  if (next === "/b") return "/b";
  if (typeof next !== "string" || !next.startsWith("/b/")) return null;
  const kode = normalisasiKodeBuku(next.slice(3));
  return kode ? tujuanBukuInteraktif(kode) : null;
}
