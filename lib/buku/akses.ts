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
