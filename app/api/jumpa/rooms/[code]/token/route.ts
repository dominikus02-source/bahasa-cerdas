/**
 * POST /api/jumpa/rooms/[code]/token — cetak token join LiveKit.
 *
 * Urutan: sesi Supabase → ruang → izin (lib/jumpa/permissions.ts) →
 * kapasitas → buat ruang LiveKit (idempotent) → token 10 menit tanpa
 * izin admin. Pola sama dengan app/api/game/socket-token/route.ts.
 *
 * Fase 2: body opsional { invite?: string } — token tautan undangan guru
 * (?u= di URL). Sumber media memakai konteks ruang (berbagi layar).
 *
 * Fase 3: kapasitas & durasi yang ditegakkan di sini sudah memakai batas
 * paket ruang (disalin ke JumpaRoom saat dibuat, lib/jumpa/tiers.ts).
 * Respons menyertakan `tier` (paket + batas kualitas) untuk UI.
 */
import { after } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { rateLimitRoute } from "@/lib/rate-limit";
import { INVITE_TOKEN_RE, isValidRoomCode } from "@/lib/jumpa/code";
import { getLivekitPublicWsUrl, getLivekitServerConfig } from "@/lib/jumpa/config";
import { humanIdentities, mediaConnectionLimit, PREMIUM_SEATS } from "@/lib/jumpa/capacity";
import { countActiveOthers, ensureLivekitRoom, listLivekitIdentities } from "@/lib/jumpa/livekit";
import { publishSourcesFor } from "@/lib/jumpa/permissions";
import { loadRoomContext, recordJoinDenied, recordJoinGranted } from "@/lib/jumpa/service";
import { notifyRoomLive } from "@/lib/jumpa/notify-server";
import { buildJoinGrant, buildScreenShareGrant, mintJoinToken } from "@/lib/jumpa/token";
import { SCREEN_TOKEN_TTL_SEC, screenIdentityFor } from "@/lib/jumpa/screen-identity";
import { tierView } from "@/lib/jumpa/tiers";
import { jumpaDisabledResponse, jumpaError, jumpaJson } from "@/lib/jumpa/http";

export const dynamic = "force-dynamic";

const DENY_STATUS: Record<string, number> = {
  ROLE_NOT_ALLOWED: 403,
  NOT_INVITED: 403,
  REMOVED: 403,
  ROOM_LOCKED: 423,
  ROOM_FULL: 409,
  ROOM_ENDED: 410,
  ROOM_EXPIRED: 410,
  ROOM_CANCELLED: 410,
  NOT_STARTED: 425,
  JUNIOR_NOT_ALLOWED: 403,
  NOT_GROUP_MEMBER: 403,
  NOT_COMMUNITY_MEMBER: 403,
};

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const disabled = jumpaDisabledResponse();
  if (disabled) return disabled;

  const user = await getUser();
  if (!user) return jumpaError(401, "UNAUTHORIZED", "Silakan masuk terlebih dahulu.");

  const limited = await rateLimitRoute(request, { identifier: "jumpa-token", maxRequests: 20, windowSeconds: 60, subject: user.id });
  if (limited) return limited;

  const { code } = await params;
  if (!isValidRoomCode(code)) return jumpaError(404, "NOT_FOUND", "Ruang tidak ditemukan.");

  const body = (await request.json().catch(() => null)) as { invite?: unknown; mode?: unknown } | null;
  const linkToken = typeof body?.invite === "string" && INVITE_TOKEN_RE.test(body.invite) ? body.invite : null;

  const config = getLivekitServerConfig();
  if (!config) {
    console.error("JUMPA_LIVEKIT_NOT_CONFIGURED");
    return jumpaError(503, "MEDIA_NOT_CONFIGURED", "Server video belum dikonfigurasi.");
  }

  // Berbagi layar native Android: token terpisah untuk identitas layar saja.
  if (body?.mode === "screen") return screenShareToken(code, user, linkToken, config);

  try {
    const base = await db.jumpaRoom.findUnique({ where: { code }, select: { livekitRoomName: true, maxParticipants: true } });
    if (!base) return jumpaError(404, "NOT_FOUND", "Ruang tidak ditemukan.");

    const activeOthers = base.maxParticipants === PREMIUM_SEATS
      ? humanIdentities(await listLivekitIdentities(base.livekitRoomName, config)).filter(id => id !== user.id).length
      : await countActiveOthers(base.livekitRoomName, user.id, config);
    const ctx = await loadRoomContext(code, user, activeOthers, new Date(), linkToken);
    if (!ctx) return jumpaError(404, "NOT_FOUND", "Ruang tidak ditemukan.");

    if (!ctx.decision.ok) {
      await recordJoinDenied(ctx.room.id, user.id, ctx.decision.code);
      return jumpaError(DENY_STATUS[ctx.decision.code] ?? 403, ctx.decision.code, ctx.decision.message);
    }
    const { roomRole, accessVia, effective } = ctx.decision;

    try {
      await ensureLivekitRoom({ name: ctx.room.livekitRoomName, maxParticipants: mediaConnectionLimit(ctx.room.maxParticipants), config });
    } catch (error) {
      console.error("JUMPA_LIVEKIT_UNREACHABLE", { error: error instanceof Error ? error.message : String(error) });
      return jumpaError(503, "MEDIA_UNAVAILABLE", "Server video sedang tidak bisa dihubungi. Coba lagi sebentar.");
    }

    const profile = await db.user.findUnique({
      where: { id: user.id },
      select: { fullName: true, nickname: true, avatar: true },
    });

    const token = await mintJoinToken({
      apiKey: config.apiKey,
      apiSecret: config.apiSecret,
      identity: user.id,
      name: (profile?.nickname || profile?.fullName || "Pengguna BC").slice(0, 60),
      // Murid di ruang UMUM: hanya nama tampilan (tanpa foto profil) untuk peserta lain.
      metadata: { v: 1, bcRole: effective, roomRole, avatar: ctx.room.kind === "UMUM" && effective === "MURID" ? null : profile?.avatar ?? null },
      grant: buildJoinGrant(
        ctx.room.livekitRoomName,
        publishSourcesFor(roomRole, effective, { kind: ctx.room.kind, allowMuridScreenShare: ctx.room.allowMuridScreenShare }),
      ),
    });

    const { startedAt } = await recordJoinGranted({ room: ctx.room, userId: user.id, roomRole, accessVia,
      connectedHumans: ctx.room.maxParticipants === PREMIUM_SEATS ? async () => humanIdentities(await listLivekitIdentities(base.livekitRoomName, config)) : undefined,
    });
    // Alur: pemandu masuk = rapat dimulai → "Kelas X sedang JUMPA" ke kelas/undangan
    // (sekali per ruang, lib/jumpa/notify-server.ts). Setelah respons, tidak menahan token.
    // Ruang UMUM tidak punya kelas/komunitas untuk diberi tahu.
    if (roomRole === "HOST" && ctx.room.kind !== "MURID" && ctx.room.kind !== "UMUM") {
      after(() => notifyRoomLive(ctx.room.id).then(() => undefined).catch(() => undefined));
    }
    const endsAt = startedAt ? new Date(startedAt.getTime() + ctx.room.maxDurationMin * 60_000).toISOString() : ctx.view.endsAt;

    return jumpaJson({
      token,
      serverUrl: getLivekitPublicWsUrl(),
      roomRole,
      self: { userId: user.id, bcRole: effective },
      room: { ...ctx.view, status: "LIVE", endsAt },
      tier: tierView({
        tier: ctx.view.tier,
        kind: ctx.room.kind,
        maxParticipants: ctx.room.maxParticipants,
        maxDurationMin: ctx.room.maxDurationMin,
        viewerIsGuruCreator: ctx.room.createdById === user.id && effective === "GURU",
      }),
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : String(error);
    if (code === "ROOM_FULL") return jumpaError(409, "ROOM_FULL", "Ruang sudah penuh.");
    console.error("JUMPA_TOKEN_FAILED", { error: code });
    if (code === "LIVEKIT_UNAVAILABLE" || code === "LIVEKIT_NOT_CONFIGURED") {
      return jumpaError(503, "MEDIA_UNAVAILABLE", "Layanan video sedang bermasalah. Kapasitas ruang belum dapat dipastikan. Coba lagi sebentar.");
    }
    return jumpaError(503, "STORAGE_UNAVAILABLE", "JUMPA belum tersedia saat ini. Coba lagi sebentar.");
  }
}

/**
 * Token identitas layar (`screen:<userId>`) untuk aplikasi Android.
 * Syarat: lolos keputusan join yang sama (tidak dilonggarkan), konteks ruang
 * mengizinkan pemilik berbagi layar, pemilik SEDANG tersambung, dan kapasitas
 * LiveKit masih cukup (identitas layar memakan satu slot). Tidak mencatat
 * kehadiran. Grant: hanya SCREEN_SHARE, tanpa subscribe/data, TTL 60 detik.
 */
async function screenShareToken(
  code: string,
  user: NonNullable<Awaited<ReturnType<typeof getUser>>>,
  linkToken: string | null,
  config: NonNullable<ReturnType<typeof getLivekitServerConfig>>,
) {
  try {
    const base = await db.jumpaRoom.findUnique({ where: { code }, select: { livekitRoomName: true, maxParticipants: true } });
    if (!base) return jumpaError(404, "NOT_FOUND", "Ruang tidak ditemukan.");
    const identity = screenIdentityFor(user.id);
    const connected = await listLivekitIdentities(base.livekitRoomName, config);
    if (!connected.some((p) => p.identity === user.id)) {
      return jumpaError(409, "NOT_CONNECTED", "Masuk ke ruang dulu sebelum membagikan layar.");
    }
    const mediaOthers = connected.filter((p) => p.identity !== identity).length;
    const activeOthers = base.maxParticipants === PREMIUM_SEATS
      ? humanIdentities(connected).filter(id => id !== user.id).length
      : mediaOthers;
    const ctx = await loadRoomContext(code, user, activeOthers, new Date(), linkToken);
    if (!ctx) return jumpaError(404, "NOT_FOUND", "Ruang tidak ditemukan.");
    if (!ctx.decision.ok) {
      return jumpaError(DENY_STATUS[ctx.decision.code] ?? 403, ctx.decision.code, ctx.decision.message);
    }
    const { roomRole, effective } = ctx.decision;
    const sources = publishSourcesFor(roomRole, effective, { kind: ctx.room.kind, allowMuridScreenShare: ctx.room.allowMuridScreenShare });
    if (!sources.includes("screen_share")) {
      return jumpaError(403, "SCREEN_NOT_ALLOWED", "Kamu belum diizinkan membagikan layar di ruang ini.");
    }
    // Identitas layar memakai slot LiveKit; jangan melewati batas ruang (termasuk untuk pemandu).
    if (mediaOthers >= mediaConnectionLimit(ctx.room.maxParticipants)) {
      return jumpaError(409, "ROOM_FULL", "Ruang penuh, layar belum bisa dibagikan.");
    }
    const profile = await db.user.findUnique({ where: { id: user.id }, select: { fullName: true, nickname: true } });
    const token = await mintJoinToken({
      apiKey: config.apiKey,
      apiSecret: config.apiSecret,
      identity,
      name: `${(profile?.nickname || profile?.fullName || "Pengguna BC").slice(0, 48)} (layar)`,
      metadata: { v: 1, kind: "screen", owner: user.id },
      grant: buildScreenShareGrant(ctx.room.livekitRoomName),
      ttlSec: SCREEN_TOKEN_TTL_SEC,
    });
    return jumpaJson({ token, serverUrl: getLivekitPublicWsUrl(), identity, expiresInSec: SCREEN_TOKEN_TTL_SEC });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error("JUMPA_SCREEN_TOKEN_FAILED", { error: reason });
    return jumpaError(503, "MEDIA_UNAVAILABLE", "Berbagi layar belum tersedia. Coba lagi sebentar.");
  }
}
