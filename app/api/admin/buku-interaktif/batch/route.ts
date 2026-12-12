import { withAdmin } from "@/lib/admin/guard";
import { aksesSerial, serialJson } from "@/lib/buku/serial-access";
import { canonBatchBuku } from "@/lib/buku/book-editions";
import { parseSerialBatch } from "@/lib/buku/serial-batch";
import { buatBatchSerial, daftarBatchSerial } from "@/lib/buku/serial-store";

export const runtime = "nodejs";

export const GET = withAdmin(async () => {
  const akses = await aksesSerial();
  if (akses.error) return akses.error;
  try {
    return serialJson({ batch: await daftarBatchSerial() });
  } catch {
    return serialJson({ error: "Daftar batch belum dapat dibuka." }, 503);
  }
}, { route: "/api/admin/buku-interaktif/batch", method: "GET" });

export const POST = withAdmin(async (request: Request) => {
  const akses = await aksesSerial(request);
  if (akses.error) return akses.error;
  const input = parseSerialBatch(canonBatchBuku(await request.json().catch(() => null)));
  if (!input) return serialJson({ error: "Pilih buku dari daftar, lalu periksa jumlah dan manfaat aktivasi." }, 400);
  try {
    const batch = await buatBatchSerial(akses.actor, input, akses.key);
    return batch ? serialJson({ batch }) : serialJson({ error: "Data batch berbeda. Buat pratinjau baru." }, 409);
  } catch {
    return serialJson({ error: "Batch belum berhasil dibuat. Coba ulangi dari pratinjau yang sama." }, 503);
  }
});
