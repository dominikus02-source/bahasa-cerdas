import { withAdmin } from "@/lib/admin/guard";
import { aksesPilot } from "@/lib/buku/pilot-access";
import { serialJson, serialNoStore } from "@/lib/buku/serial-access";
import { bukaCsvBatch, serialKey, uuid } from "@/lib/buku/serial-batch";
import { ambilPaketSerial } from "@/lib/buku/serial-store";

export const POST = withAdmin(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  if (!(await aksesPilot(req, true))) return serialJson({ error: "Pilot tidak tersedia." }, 403);
  const { id } = await params;
  const key = serialKey(process.env.BC_BUKU_SERIAL_KEY_HEX);
  if (!key) return serialJson({ error: "Generator pilot belum diaktifkan." }, 503);
  if (!uuid.test(id)) return serialJson({ error: "Batch tidak ditemukan." }, 404);
  try {
    const data = await ambilPaketSerial(id, true);
    if (!data) return serialJson({ error: "Batch tidak ditemukan." }, 404);
    const csv = bukaCsvBatch(id.toLowerCase(), data, key);
    return new Response(csv, { headers: { ...serialNoStore, "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="DUMMY-UJI-${id}.csv"`, "X-Content-Type-Options": "nosniff" } });
  } catch {
    return serialJson({ error: "Paket dummy belum dapat dibuka." }, 503);
  }
});
