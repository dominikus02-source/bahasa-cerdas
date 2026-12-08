import { aksesEdisiBukuGuru } from "@/lib/buku/guru-rak-access";
import { gambarHalamanBuku } from "@/lib/buku/guru-rak-files";
import { nomorHalamanBuku } from "@/lib/buku/guru-rak";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headersPrivat = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Cross-Origin-Resource-Policy": "same-origin",
};

export async function GET(_request: Request, { params }: { params: Promise<{ kode: string; halaman: string }> }) {
  const { kode, halaman } = await params;
  const nomor = nomorHalamanBuku(halaman);
  const tidakAda = () => new Response(null, { status: 404, headers: headersPrivat });
  if (nomor === null) return tidakAda();
  try {
    const buku = await aksesEdisiBukuGuru(kode);
    if (!buku) return tidakAda();
    const isi = await gambarHalamanBuku(buku.kodeBuku, nomor);
    if (!isi) return tidakAda();
    return new Response(new Uint8Array(isi), {
      headers: { ...headersPrivat, "Content-Type": "image/jpeg", "Content-Disposition": "inline" },
    });
  } catch {
    return new Response(null, { status: 503, headers: headersPrivat });
  }
}
