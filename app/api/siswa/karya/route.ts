import { identitySelect } from "@/lib/account/identity";
import { canUseKarya, getKaryaAudience, audienceWhere, karyaUser, karyaMedia, karyaPrivateHeaders } from "@/lib/karya/access";
import { NextRequest, NextResponse } from "next/server";
import { getUser, createClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { awardCoins, trackQuestProgress, trackDailyStreak, awardChallengeBonus, COIN_MENULIS_KARYA } from "@/lib/coins";
import { getWeeklyChallenge } from "@/lib/weekly-challenge";
import { karyaSchema, sanitizeTeks } from "@/lib/validations";

import cache from "@/lib/redis";
import { invalidateKaryaCache } from "@/lib/ai-queue";
import { recordActivity } from "@/lib/learning-loop/activity";
import { refreshNextAction } from "@/lib/learning-loop/next-action";
import { RANK_META } from "@/lib/gamification/ranks";
import { awardGuruXp, getMuridGuruIds, notifyGuruMurid } from "@/lib/gamification/teacher-xp";
import { trackAchievement } from "@/lib/gamification/achievement-engine";
import type { PlayerRank } from "@prisma/client";

async function attachLikedStatus<T extends { id: string }>(
  items: T[],
  userId: string | null,
): Promise<(T & { likedByCurrentUser: boolean })[]> {
  if (!userId || items.length === 0) {
    return items.map((k) => ({ ...k, likedByCurrentUser: false }));
  }
  const likes = await db.studentKaryaLike.findMany({
    where: { userId, karyaId: { in: items.map((k) => k.id) } },
    select: { karyaId: true },
  });
  const likedIds = new Set(likes.map((l) => l.karyaId));
  return items.map((k) => ({ ...k, likedByCurrentUser: likedIds.has(k.id) }));
}

export async function GET(req: NextRequest) {
  try {
    const user = await getUser();
    if (!user) return NextResponse.json({ error: "Silakan login" }, { status: 401, headers: karyaPrivateHeaders });
    if (!canUseKarya(user)) return NextResponse.json({ error: "Akses tidak tersedia" }, { status: 403, headers: karyaPrivateHeaders });
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");
    const q = searchParams.get("q")?.trim();
    const groupId = searchParams.get("groupId")?.trim();
    const limit = Math.max(1, Math.min(Number.parseInt(searchParams.get("limit") || "10", 10) || 10, 50));
    const cursor = searchParams.get("cursor");
    const featured = searchParams.get("featured") === "true";
    const audience = await getKaryaAudience(user, groupId);
    if (!audience.groupAllowed) return NextResponse.json({ error: "Akses tidak tersedia" }, { status: 403, headers: karyaPrivateHeaders });
    const scope = searchParams.get("scope");
    const studentsOnly = user.role === "GURU" && (scope === "students" || (!scope && !featured) || Boolean(groupId));
    // All legacy scope values remain bounded by the authenticated audience.
    const restrictions = { ...audienceWhere(audience), ...(studentsOnly ? { user: { role: "MURID" as const } } : {}) };

    const karyaInclude = {
      user: {
        select: {
          id: true, fullName: true, nickname: true, avatar: true,
          // Kosmetik toko koin — dipakai untuk bingkai avatar, warna nama, badge
          equippedFrame: true, equippedNameColor: true, equippedBadge: true,
          // Verified badge — isFounder / isPremium
          ...identitySelect,
          playerProfile: { select: { currentRank: true } },
        },
      },
      _count: { select: { likes: true, comments: true } },
    } as const;

    let items: any[];
    let hasMore = false;

    if (featured) {
      // Karya Pilihan: automatically curated by engagement, not a manual guru
      // toggle. A guru-pinned karya (isFeatured=true) still guarantees a slot
      // — the rest fills from the most-liked karya of the last 30 days, and
      // falls back to all-time best if recent activity is too thin.
      const pinned = await db.studentKarya.findMany({
        where: { ...restrictions, isFeatured: true },
        include: karyaInclude,
        orderBy: { createdAt: "desc" },
        take: limit,
      });
      const remaining = limit - pinned.length;
      let auto: any[] = [];
      if (remaining > 0) {
        const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const excludeIds = pinned.map((k) => k.id);
        auto = await db.studentKarya.findMany({
          where: { ...restrictions, id: { notIn: excludeIds }, createdAt: { gte: since } },
          include: karyaInclude,
          orderBy: [{ likesCount: "desc" }, { viewsCount: "desc" }],
          take: remaining,
        });
        if (auto.length < remaining) {
          const more = await db.studentKarya.findMany({
            where: { ...restrictions, id: { notIn: [...excludeIds, ...auto.map((k) => k.id)] } },
            include: karyaInclude,
            orderBy: [{ likesCount: "desc" }, { viewsCount: "desc" }],
            take: remaining - auto.length,
          });
          auto = [...auto, ...more];
        }
      }
      items = [...pinned, ...auto];
    } else {
      const where: any = { ...restrictions };
      if (type) where.type = type;
      if (q) where.OR = [
        { title: { contains: q, mode: "insensitive" } },
        { content: { contains: q, mode: "insensitive" } },
      ];
      if (cursor) {
        const anchor = await db.studentKarya.findFirst({ where: { ...where, id: cursor }, select: { id: true } });
        if (!anchor) return NextResponse.json({ error: "Karya tidak ditemukan" }, { status: 404, headers: karyaPrivateHeaders });
      }
      // Do not reuse the shared discovery cache for relationship-scoped data.
      const karya = await db.studentKarya.findMany({
        where, include: karyaInclude, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit + 1, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      });
      hasMore = karya.length > limit;
      items = hasMore ? karya.slice(0, limit) : karya;
    }

      const withDisplay = items.map((k) => {
        const rank = k.user.playerProfile?.currentRank ?? "BRONZE";
        const meta = RANK_META[rank as PlayerRank];
        return {
          ...karyaMedia(k, user),
          createdAt: typeof k.createdAt === "string" ? k.createdAt : k.createdAt.toISOString(),
          user: {
            ...karyaUser(k.user, user),
            rank,
            rankLabel: meta?.label ?? rank,
            rankTitle: meta?.title ?? rank,
            rankColor: meta?.color ?? "#64748b",
          },
        };
      });

    const withLikes = await attachLikedStatus(withDisplay, user.id);

    return NextResponse.json({
      karya: withLikes,
      nextCursor: hasMore ? items[items.length - 1].id : null,
    }, { headers: karyaPrivateHeaders });
  } catch (error) {
    console.error("Error fetching karya:", error);
    return NextResponse.json({ error: "Gagal memuat karya" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!canUseKarya(user)) return NextResponse.json({ error: "Akses tidak tersedia" }, { status: 403 });

    const body = await req.json();
    if (body.coverImage || (Array.isArray(body.photos) && body.photos.length > 0)) {
      return NextResponse.json({ error: "Penambahan foto karya sementara dijeda. Kamu tetap bisa menerbitkan tulisan.", code: "KARYA_MEDIA_PAUSED" }, { status: 403 });
    }
    const parsed = karyaSchema.safeParse({
      judul: body.title,
      jenis: body.type,
      konten: body.content,
      coverImage: body.coverImage || undefined,
      photos: Array.isArray(body.photos) ? body.photos : undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Data tidak valid" },
        { status: 400 }
      );
    }

    const sanitizedContent = sanitizeTeks(parsed.data.konten);
    const excerpt = sanitizedContent.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 200);

    const karya = await db.studentKarya.create({
      data: {
        userId: user.id,
        title: parsed.data.judul,
        type: parsed.data.jenis,
        content: sanitizedContent,
        excerpt,
        coverImage: parsed.data.coverImage || null,
        photos: parsed.data.photos || [],
      },
    });

    awardCoins(user.id, "MENULIS_KARYA", `Karya: ${karya.title}`).catch(() => {});
    // Must match QUEST_POOL's type string in lib/coins.ts ("MENULIS") — this
    // used to say "TULIS_KARYA", which matches nothing, so the "Tulis 1
    // Karya" daily quest could never actually be completed by writing one.
    trackQuestProgress(user.id, "MENULIS").catch(() => {});
    // Achievement: track karya milestones (best-effort, fire-and-forget).
    trackAchievement(user.id, "ach-karya-1").catch(() => {});
    trackAchievement(user.id, "ach-karya-5").catch(() => {});
    if (!user.isFounder) trackDailyStreak(user.id).catch(() => {});

    // Learning Loop: catat aktivitas + skill + segarkan CTA (best-effort).
    const literary = karya.type === "PUISI" || karya.type === "CERPEN" || karya.type === "PANTUN";
    recordActivity({
      userId: user.id,
      type: "KARYA",
      subtype: karya.type,
      skill: "WRITING",
      skillDelta: literary ? 12 : 8,
      xp: 20,
      coin: COIN_MENULIS_KARYA,
      meta: { karyaId: karya.id, jenis: karya.type },
      reference: `karya-${karya.id}`,
      journey: { title: `Menerbitkan karya: ${karya.title}`, description: `Jenis ${karya.type}`, icon: "pen" },
    }).catch(() => {});
    refreshNextAction(user.id).catch(() => {});

    // Guru XP + notifikasi: setiap guru pengajar murid ini dapat kabar bahwa
    // muridnya berkarya (best-effort, tidak pernah menggagalkan upload).
    getMuridGuruIds(user.id)
      .then((guruIds) => {
        if (guruIds.length === 0) return;
        notifyGuruMurid(guruIds, {
          title: "Murid Berkarya ✍️",
          body: `${user.fullName} menerbitkan karya baru "${karya.title}"`,
          type: "MURID_KARYA",
          data: { link: "/guru/feed-karya", karyaId: karya.id, muridId: user.id, jenis: karya.type },
        }).catch(() => {});
        for (const guruId of guruIds) {
          awardGuruXp({
            guruId,
            sumber: "MURID_KARYA",
            reference: `karya-${karya.id}`,
            metadata: { muridId: user.id, karyaId: karya.id, jenis: karya.type },
          }).catch(() => {});
        }
      })
      .catch(() => {});

    // Bonus tantangan mingguan — awaited (bukan fire-and-forget) supaya jumlah
    // koinnya bisa ikut dikembalikan dan langsung ditampilkan ke murid.
    const challenge = getWeeklyChallenge();
    const challengeBonus = karya.type === challenge.type
      ? await awardChallengeBonus(user.id, challenge.id, karya.id)
      : 0;

    cache.delPattern("feed:*").catch(() => {});
    invalidateKaryaCache().catch(() => {});

    return NextResponse.json({
      karya,
      id: karya.id,
      coins: COIN_MENULIS_KARYA,
      challengeBonus,
      challengeTheme: challengeBonus > 0 ? challenge.theme : null,
    }, { status: 201 });
  } catch (error) {
    console.error("Error creating karya:", error);
    return NextResponse.json({ error: "Gagal membuat karya" }, { status: 500 });
  }
}
