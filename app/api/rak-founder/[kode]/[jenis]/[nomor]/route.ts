import { aksesRakFounder, gambarRakFounder, gambarSlideFounder, headerRakPrivat, jumlahSlideFounder } from "@/lib/buku/founder-runtime";
import { nomorHalamanFounder } from "@/lib/buku/founder-policy";
import { pptFounderHref } from "@/lib/buku/founder-catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request,{params}: {params: Promise<{kode:string; jenis:string; nomor:string}>}) {
  const tidakAda = () => new Response(null,{status:404,headers:headerRakPrivat});
  const jpeg = (page: Buffer | null) => page
    ? new Response(new Uint8Array(page),{headers:{...headerRakPrivat,"Content-Type":"image/jpeg"}})
    : tidakAda();
  if (!await aksesRakFounder()) return tidakAda();
  const {kode,jenis,nomor} = await params;
  if (jenis === "buku") {
    const n = nomorHalamanFounder(nomor);
    return jpeg(n ? await gambarRakFounder(kode,n) : null);
  }
  if (jenis === "ppt") {
    // A previously shared private PDF link opens the browser-independent viewer.
    const parts = nomor.split(".");
    if (parts.length === 1 && await jumlahSlideFounder(kode, nomor)) {
      return new Response(null,{status:307,headers:{...headerRakPrivat,Location:pptFounderHref(kode,nomor)}});
    }
    const slide = parts.length === 2 ? nomorHalamanFounder(parts[1]) : null;
    return jpeg(slide ? await gambarSlideFounder(kode,parts[0],slide) : null);
  }
  return tidakAda();
}
