import { Readable } from "node:stream";
import { aksesRakFounder, gambarRakFounder, headerRakPrivat, pdfPptFounder } from "@/lib/buku/founder-runtime";
import { nomorHalamanFounder } from "@/lib/buku/founder-policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request,{params}: {params: Promise<{kode:string; jenis:string; nomor:string}>}) {
  const tidakAda = () => new Response(null,{status:404,headers:headerRakPrivat});
  if (!await aksesRakFounder()) return tidakAda();
  const {kode,jenis,nomor} = await params;
  if (jenis === "buku") {
    const n = nomorHalamanFounder(nomor);
    const page = n && await gambarRakFounder(kode,n);
    return page ? new Response(new Uint8Array(page),{headers:{...headerRakPrivat,"Content-Type":"image/jpeg"}}) : tidakAda();
  }
  if (jenis === "ppt") {
    const pdf = await pdfPptFounder(kode,nomor,true);
    if (!pdf?.body) return tidakAda();
    return new Response(Readable.toWeb(pdf.body) as ReadableStream<Uint8Array>,{
      headers:{...headerRakPrivat,"Content-Type":"application/pdf","Content-Length":String(pdf.size),"Content-Disposition":"inline"},
    });
  }
  return tidakAda();
}
