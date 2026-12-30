/**
 * GET /api/jumpa/rooms/history — jadwal, ruang berlangsung, dan riwayat
 * 60 hari untuk akun yang masuk. Dipakai aplikasi JUMPA (Bearer) dan klien
 * web yang butuh JSON. Segmen statis `history` menang atas `[code]`, jadi
 * permintaan ini tidak lagi jatuh ke pencarian kode ruang.
 *
 * Respons mengikuti `loadRoomHistory`: { effective, live, upcoming, past }.
 * Akun tanpa ruang mendapat daftar kosong (200), bukan 404.
 */
import { getUser } from "@/lib/supabase/server";
import { rateLimitRoute } from "@/lib/rate-limit";
import { loadRoomHistory } from "@/lib/jumpa/scheduling";
import { jumpaDisabledResponse, jumpaError, jumpaJson } from "@/lib/jumpa/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const disabled = jumpaDisabledResponse();
  if (disabled) return disabled;

  const user = await getUser();
  if (!user) return jumpaError(401, "UNAUTHORIZED", "Silakan masuk terlebih dahulu.");

  const limited = await rateLimitRoute(request, {
    identifier: "jumpa-history",
    maxRequests: 60,
    windowSeconds: 60,
    subject: user.id,
  });
  if (limited) return limited;

  try {
    const data = await loadRoomHistory(user);
    return jumpaJson({
      effective: data.effective,
      live: data.live,
      upcoming: data.upcoming,
      past: data.past,
    });
  } catch (error) {
    console.error("JUMPA_HISTORY_FAILED", { error: error instanceof Error ? error.message : String(error) });
    return jumpaError(503, "STORAGE_UNAVAILABLE", "Riwayat JUMPA belum bisa dimuat. Coba lagi sebentar.");
  }
}
