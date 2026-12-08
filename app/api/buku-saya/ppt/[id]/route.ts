import { readFile } from "node:fs/promises";
import { pemirsaBukuPilot } from "@/lib/buku/guru-rak-access";
import { bukuBisaDibacaPilot } from "@/lib/buku/guru-rak";
import { cariPptPilot } from "@/lib/buku/pilot-ppt";
import { filePptPilot } from "@/lib/buku/pilot-ppt-files";
import { serialJson } from "@/lib/buku/serial-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const pemirsa = await pemirsaBukuPilot();
  if (!pemirsa) return serialJson({ error: "PPT tidak ditemukan." }, 404);
  const { id } = await params;
  const ppt = cariPptPilot(id);
  if (!ppt) return serialJson({ error: "PPT tidak ditemukan." }, 404);
  try {
    const kodeAktif = await pemirsa.kodeAktif();
    if (!bukuBisaDibacaPilot(pemirsa.aktor, kodeAktif, ppt.kodeBuku)) {
      return pemirsa.aktor.isFounder ? serialJson({ error: "PPT tidak ditemukan." }, 404)
        : serialJson({ error: "Masukkan nomor seri buku edisi ini di Buku Saya." }, 403);
    }
    const file = await filePptPilot(id);
    if (!file) return serialJson({ error: "Pratinjau belum tersedia." }, 404);
    const isi = await readFile(file);
    if (isi.subarray(0, 5).toString("ascii") !== "%PDF-") {
      return serialJson({ error: "Pratinjau belum tersedia." }, 404);
    }
    return new Response(new Uint8Array(isi), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${id}.pdf"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch {
    return serialJson({ error: "Pratinjau belum dapat dibuka." }, 503);
  }
}
