import { withAdmin } from "@/lib/admin/guard";
import { aksesPilot } from "@/lib/buku/pilot-access";
import { BUKU_PILOT } from "@/lib/buku/pilot-data";
import { rilisPilot } from "@/lib/buku/pilot-store";
import { serialJson } from "@/lib/buku/serial-access";
import { uuid } from "@/lib/buku/serial-batch";

export const POST = withAdmin(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  if (!(await aksesPilot(req, true))) return serialJson({ error: "Pilot tidak tersedia." }, 403);
  const { id } = await params;
  if (!uuid.test(id)) return serialJson({ error: "Batch tidak ditemukan." }, 404);
  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.labelRusak) || body?.dikonfirmasi !== true ||
    body.jumlahBaik + body.labelRusak.length !== BUKU_PILOT.jumlah || !Number.isInteger(body.jumlahBaik) || body.jumlahBaik < 1) {
    return serialJson({ error: "Konfirmasi dan cocokkan sepuluh label dummy." }, 400);
  }
  try {
    const result = await rilisPilot(id, body.labelRusak);
    if (result === "MISSING") return serialJson({ error: "Batch tidak ditemukan." }, 404);
    if (result === "INVALID") return serialJson({ error: "Nomor label rusak tidak valid." }, 400);
    if (result === "RELEASED") return serialJson({ error: "Batch sudah dirilis. Muat ulang daftar." }, 409);
    return serialJson({ ok: true });
  } catch {
    return serialJson({ error: "Batch belum berhasil dirilis." }, 503);
  }
});
