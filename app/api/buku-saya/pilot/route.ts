import { aksesPilot } from "@/lib/buku/pilot-access";
import { bukuPilotSaya, klaimPilot } from "@/lib/buku/pilot-store";
import { serialJson } from "@/lib/buku/serial-access";
import { cariPptPilot } from "@/lib/buku/pilot-ppt";
import { rateLimit } from "@/lib/rate-limit";

export async function GET() {
  const user = await aksesPilot();
  if (!user) return serialJson({ error: "Pilot tidak tersedia untuk akun ini." }, 403);
  try { return serialJson({ buku: await bukuPilotSaya(user.id) }); }
  catch { return serialJson({ error: "Daftar buku uji belum dapat dibuka." }, 503); }
}

export async function POST(req: Request) {
  const user = await aksesPilot(req);
  if (!user) return serialJson({ error: "Pilot tidak tersedia untuk akun ini." }, 403);
  try {
    if (!(await rateLimit(user.id, "book-pilot-claim", 10, 60)).success) {
      return serialJson({ error: "Terlalu banyak percobaan. Tunggu sebentar." }, 429);
    }
    const body = await req.json().catch(() => null);
    if (typeof body?.kode !== "string" || body.kode.length > 32) return serialJson({ error: "Periksa nomor seri." }, 400);
    const ppt = typeof body.ppt === "string" ? cariPptPilot(body.ppt) : null;
    if (body.ppt !== undefined && (!ppt || user.role !== "GURU")) {
      return serialJson({ error: "Pilihan PPT tidak tersedia. Kembali ke daftar PPT." }, 400);
    }
    const buku = await klaimPilot(user.id, body.kode, user.premiumUntil ?? undefined, ppt?.kodeBuku);
    return buku ? serialJson({ buku }) : serialJson({ error: ppt
      ? `Nomor seri belum bisa dipakai. Periksa kode di buku edisi ${ppt.edisi}.`
      : "Nomor seri tidak dapat dipakai." }, 422);
  } catch {
    return serialJson({ error: "Klaim uji belum berhasil. Coba lagi." }, 503);
  }
}
