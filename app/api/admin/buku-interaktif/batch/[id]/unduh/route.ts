import { withAdmin } from "@/lib/admin/guard";
import { aksesSerial, serialJson, serialNoStore } from "@/lib/buku/serial-access";
import { bukaCsvBatch, uuid } from "@/lib/buku/serial-batch";
import { ambilPaketSerial } from "@/lib/buku/serial-store";

export const runtime = "nodejs";

export const POST = withAdmin(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const akses = await aksesSerial(request);
  if (akses.error) return akses.error;
  const { id } = await params;
  if (!uuid.test(id)) return serialJson({ error: "Batch tidak ditemukan." }, 404);
  try {
    const blob = await ambilPaketSerial(id);
    if (!blob) return serialJson({ error: "Batch tidak ditemukan." }, 404);
    return new Response(bukaCsvBatch(id.toLowerCase(), blob, akses.key), {
      headers: {
        ...serialNoStore,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="batch-${id.toLowerCase()}.csv"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return serialJson({ error: "Paket cetak tidak dapat dibuka." }, 503);
  }
});
