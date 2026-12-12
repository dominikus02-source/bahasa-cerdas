import { headerRakPrivat } from "@/lib/buku/founder-runtime";
import { nomorHalamanBuku } from "@/lib/buku/guru-rak";
import { gambarPptPilot, pptPilotBerizin } from "@/lib/buku/pilot-ppt-files";
import { serialJson } from "@/lib/buku/serial-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const ppt = await pptPilotBerizin(id);
    if (!ppt) return serialJson({ error: "PPT tidak ditemukan." }, 404);
    const slides = new URL(request.url).searchParams.getAll("slide");
    if (!slides.length) {
      return new Response(null, { status: 307, headers: { ...headerRakPrivat, Location: `/buku-saya/ppt/${id}` } });
    }
    const halaman = slides.length === 1 ? nomorHalamanBuku(slides[0]) : null;
    const isi = halaman ? await gambarPptPilot(ppt, halaman) : null;
    if (!isi) return serialJson({ error: "Slide tidak ditemukan." }, 404);
    return new Response(new Uint8Array(isi), { headers: { ...headerRakPrivat, "Content-Type": "image/jpeg" } });
  } catch {
    return serialJson({ error: "Pratinjau belum dapat dibuka." }, 503);
  }
}
