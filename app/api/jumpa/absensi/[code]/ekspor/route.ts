/** GET /api/jumpa/absensi/[code]/ekspor?format=csv|xlsx|pdf */
import { getUser } from "@/lib/supabase/server";
import { loadMeetingAttendance } from "@/lib/jumpa/attendance";
import { meetingCsv, meetingPdf, meetingXlsx } from "@/lib/jumpa/attendance-export";
import { jumpaDisabledResponse, jumpaError } from "@/lib/jumpa/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const disabled = jumpaDisabledResponse();
  if (disabled) return disabled;
  const user = await getUser();
  if (!user) return jumpaError(401, "UNAUTHORIZED", "Silakan masuk terlebih dahulu.");
  const { code } = await params;
  const format = new URL(request.url).searchParams.get("format") ?? "csv";
  try {
    const sheet = await loadMeetingAttendance(user, code);
    if ("ok" in sheet) return jumpaError(sheet.status, sheet.code, sheet.message);
    const filename = `absensi-${sheet.code}`;
    if (format === "xlsx") {
      return new Response(new Uint8Array(meetingXlsx(sheet)), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    if (format === "pdf") {
      const pdf = await meetingPdf(sheet);
      return new Response(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}.pdf"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    return new Response(new Uint8Array(meetingCsv(sheet)), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("JUMPA_ABSENSI_EXPORT_FAILED", { error: error instanceof Error ? error.message : String(error) });
    return jumpaError(503, "STORAGE_UNAVAILABLE", "Berkas absensi belum bisa dibuat.");
  }
}
