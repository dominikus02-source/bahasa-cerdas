/** GET /api/jumpa/absensi/kelas/[groupId]?rentang=minggu|bulan */
import { getUser } from "@/lib/supabase/server";
import { loadClassRecap } from "@/lib/jumpa/attendance";
import { recapCsv } from "@/lib/jumpa/attendance-export";
import { jumpaDisabledResponse, jumpaError, jumpaJson } from "@/lib/jumpa/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ groupId: string }> }) {
  const disabled = jumpaDisabledResponse();
  if (disabled) return disabled;
  const user = await getUser();
  if (!user) return jumpaError(401, "UNAUTHORIZED", "Silakan masuk terlebih dahulu.");
  const { groupId } = await params;
  const url = new URL(request.url);
  const range = url.searchParams.get("rentang") === "bulan" ? "bulan" : "minggu";
  try {
    const recap = await loadClassRecap(user, groupId, range);
    if ("ok" in recap) return jumpaError(recap.status, recap.code, recap.message);
    if (url.searchParams.get("format") === "csv") {
      return new Response(new Uint8Array(recapCsv(recap)), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="rekap-${groupId}.csv"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    return jumpaJson(recap);
  } catch (error) {
    console.error("JUMPA_REKAP_FAILED", { error: error instanceof Error ? error.message : String(error) });
    return jumpaError(503, "STORAGE_UNAVAILABLE", "Rekap absensi belum bisa dimuat.");
  }
}
