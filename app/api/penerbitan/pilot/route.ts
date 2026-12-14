import { withAdmin } from "@/lib/admin/guard";
import { aksesPilot } from "@/lib/buku/pilot-access";
import { serialJson } from "@/lib/buku/serial-access";
import { BUKU_PILOT } from "@/lib/buku/pilot-data";
import { daftarPilot } from "@/lib/buku/pilot-store";
import { parseSerialBatch, serialKey } from "@/lib/buku/serial-batch";
import { buatBatchSerial, daftarBatchSerial } from "@/lib/buku/serial-store";

export const GET = withAdmin(async () => {
  if (!(await aksesPilot(undefined, true))) return serialJson({ error: "Pilot tidak tersedia." }, 403);
  try {
    const [data, stage] = await Promise.all([daftarBatchSerial(true), daftarPilot()]);
    return serialJson({ batch: data.map(row => ({ ...row, releasedAt: stage.find(v => v.id === row.id)?.releasedAt ?? null })) });
  } catch {
    return serialJson({ error: "Daftar pilot belum tersedia." }, 503);
  }
}, { route: "/api/penerbitan/pilot", method: "GET" });
export const POST = withAdmin(async (req: Request) => {
  const user = await aksesPilot(req, true);
  if (!user) return serialJson({ error: "Pilot tidak tersedia." }, 403);
  const key = serialKey(process.env.BC_BUKU_SERIAL_KEY_HEX);
  if (!key) return serialJson({ error: "Generator pilot belum diaktifkan." }, 503);
  const body = await req.json().catch(() => null);
  const input = parseSerialBatch({ ...BUKU_PILOT, requestId: body?.requestId, manfaat: body?.manfaat });
  if (!input) return serialJson({ error: "Buka pratinjau baru dan pilih manfaat." }, 400);
  try {
    const batch = await buatBatchSerial(user.id, input, key, true);
    return batch ? serialJson({ batch }) : serialJson({ error: "Buka pratinjau baru." }, 409);
  } catch {
    return serialJson({ error: "Batch belum berhasil dibuat. Coba lagi dari pratinjau yang sama." }, 503);
  }
});
