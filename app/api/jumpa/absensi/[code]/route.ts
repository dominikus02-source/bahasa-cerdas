/** GET/PATCH /api/jumpa/absensi/[code] — absensi satu pertemuan. Bearer atau cookie. */
import { getUser } from "@/lib/supabase/server";
import { rateLimitRoute } from "@/lib/rate-limit";
import { correctAttendance, loadMeetingAttendance } from "@/lib/jumpa/attendance";
import { jumpaDisabledResponse, jumpaError, jumpaJson } from "@/lib/jumpa/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const disabled = jumpaDisabledResponse();
  if (disabled) return disabled;
  const user = await getUser();
  if (!user) return jumpaError(401, "UNAUTHORIZED", "Silakan masuk terlebih dahulu.");
  const limited = await rateLimitRoute(request, { identifier: "jumpa-absensi", maxRequests: 60, windowSeconds: 60, subject: user.id });
  if (limited) return limited;
  const { code } = await params;
  try {
    const sheet = await loadMeetingAttendance(user, code);
    if ("ok" in sheet) return jumpaError(sheet.status, sheet.code, sheet.message);
    return jumpaJson(sheet);
  } catch (error) {
    console.error("JUMPA_ABSENSI_FAILED", { error: error instanceof Error ? error.message : String(error) });
    return jumpaError(503, "STORAGE_UNAVAILABLE", "Absensi belum bisa dimuat. Coba lagi sebentar.");
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const disabled = jumpaDisabledResponse();
  if (disabled) return disabled;
  const user = await getUser();
  if (!user) return jumpaError(401, "UNAUTHORIZED", "Silakan masuk terlebih dahulu.");
  const limited = await rateLimitRoute(request, { identifier: "jumpa-absensi-ubah", maxRequests: 30, windowSeconds: 60, subject: user.id });
  if (limited) return limited;
  const { code } = await params;
  const body = await request.json().catch(() => null) as { userId?: string; status?: string; note?: string } | null;
  if (!body?.userId || !body.status) return jumpaError(400, "BAD_REQUEST", "Pilih peserta dan status.");
  try {
    const result = await correctAttendance(user, code, body.userId, body.status, body.note);
    if (!result.ok) return jumpaError(result.status, result.code, result.message);
    const sheet = await loadMeetingAttendance(user, code);
    if ("ok" in sheet) return jumpaError(sheet.status, sheet.code, sheet.message);
    return jumpaJson(sheet);
  } catch (error) {
    console.error("JUMPA_ABSENSI_PATCH_FAILED", { error: error instanceof Error ? error.message : String(error) });
    return jumpaError(503, "STORAGE_UNAVAILABLE", "Status belum bisa disimpan. Coba lagi.");
  }
}
