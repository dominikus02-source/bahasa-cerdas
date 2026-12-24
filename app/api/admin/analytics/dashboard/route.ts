import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import cache from "@/lib/redis";
import { withAdmin } from "@/lib/admin/guard";
import { computeLearningRetention, computeLearningEngagement } from "@/lib/admin/learning-retention";

// ════════════════════════════════════════════════════════════════════
// LEARNING ANALYTICS DASHBOARD — /admin/analytics
// Read-only, aggregate-only. Tidak menyentuh API/engine lama.
// Semua angka = user UNIK dalam rentang (kecuali disebut total).
// Cache Redis 5 menit (gagal-silent bila Redis mati).
// ════════════════════════════════════════════════════════════════════

const DAY_MS = 24 * 60 * 60 * 1000;
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function startOfTodayWIB(): Date {
  const d = new Date(Date.now() + WIB_OFFSET_MS);
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() - WIB_OFFSET_MS);
}

/** Fragmen SQL pembatas user:
 *  - null  → TRUE  (tanpa filter — semua user)
 *  - []    → FALSE (filter diterapkan tapi tak ada yang cocok)
 *  - [id]  → "userId" = ANY(...)
 */
function idsSql(ids: string[] | null): Prisma.Sql {
  if (ids === null) return Prisma.sql`TRUE`;
  if (!ids.length) return Prisma.sql`FALSE`;
  return Prisma.sql`"userId" = ANY(${ids})`;
}

/** UNION dari semua tabel aktivitas (WIB-aware). ids null = semua user. */
function activityUnion(since: Date, ids: string[] | null): Prisma.Sql {
  const idsWhere = idsSql(ids);
  return Prisma.sql`
    SELECT "userId", "createdAt" AS ts FROM "PlayerActivity" WHERE "createdAt" >= ${since} AND ${idsWhere}
    UNION ALL SELECT "userId", "createdAt" FROM "GameResult" WHERE "createdAt" >= ${since} AND ${idsWhere}
    UNION ALL SELECT "userId", "createdAt" FROM "StudentKarya" WHERE "createdAt" >= ${since} AND ${idsWhere}
    UNION ALL SELECT "userId", "startedAt" FROM "ProgresKompetensi" WHERE "startedAt" >= ${since} AND ${idsWhere}
    UNION ALL SELECT "userId", "createdAt" FROM "UserUnitProgress" WHERE "createdAt" >= ${since} AND ${idsWhere}
    UNION ALL SELECT "userId", "createdAt" FROM "XPTransaction" WHERE "createdAt" >= ${since} AND ${idsWhere}
    UNION ALL SELECT "userId", "createdAt" FROM "CoinTransaction" WHERE "createdAt" >= ${since} AND ${idsWhere}
  `;
}

interface RangeParams {
  since: Date;
  prevSince: Date;
  until: Date;
  days: number;
  label: string;
}

function parseRange(searchParams: URLSearchParams): RangeParams | null {
  const range = searchParams.get("range") || "30";
  const now = new Date();
  let until = now;
  let days = 30;
  let since: Date;
  if (range === "custom") {
    const start = searchParams.get("start") ?? "";
    const end = searchParams.get("end") ?? new Date(now.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
    const parseWib = (date: string) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
      const ms = Date.parse(date + "T00:00:00Z");
      return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date ? ms - WIB_OFFSET_MS : NaN;
    };
    const startMs = parseWib(start);
    const endMs = parseWib(end) + DAY_MS;
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs || endMs - startMs > 365 * DAY_MS || startMs >= now.getTime()) return null;
    until = new Date(Math.min(now.getTime(), endMs));
    since = new Date(startMs);
    days = Math.max(1, Math.ceil((until.getTime() - since.getTime()) / DAY_MS));
  } else {
    if (range === "today" || range === "1") days = 1;
    else if (range === "semester") days = 180;
    else {
      const n = parseInt(range, 10);
      if (Number.isFinite(n) && n > 0) days = Math.min(365, n);
    }
    since = days === 1 ? startOfTodayWIB() : new Date(now.getTime() - days * DAY_MS);
  }
  const prevSince = new Date(since.getTime() - (until.getTime() - since.getTime()));
  return { since, prevSince, until, days, label: `${days}d` };
}

async function filterUserIds(searchParams: URLSearchParams): Promise<string[] | null> {
  const role = searchParams.get("role");
  const province = searchParams.get("province");
  const city = searchParams.get("city");
  const school = searchParams.get("school");
  const grade = searchParams.get("grade");
  const teacher = searchParams.get("teacher");

  // Tanpa filter → null (semua user). Filter yang tak cocok → [] (0 user).
  if (!role && !province && !city && !school && !grade && !teacher) return null;

  const where: Prisma.UserWhereInput = {};
  if (role) where.role = role as Prisma.UserWhereInput["role"];

  const profileFilters: Prisma.ProfileWhereInput = {};
  if (province) profileFilters.province = { contains: province, mode: "insensitive" };
  if (city) profileFilters.city = { contains: city, mode: "insensitive" };
  if (school) profileFilters.school = { contains: school, mode: "insensitive" };
  if (grade) profileFilters.grade = { contains: grade, mode: "insensitive" };
  if (Object.keys(profileFilters).length) where.profile = profileFilters;

  if (teacher) {
    where.groupMemberships = { some: { group: { teacherId: teacher } } };
  }

  const users = await db.user.findMany({
    where,
    select: { id: true },
  });
  return users.map((u) => u.id);
}

interface StageRow {
  userId: string;
}

async function runStage(sql: Prisma.Sql): Promise<string[]> {
  const rows = await db.$queryRaw<StageRow[]>(sql);
  return rows.map((r) => r.userId);
}

const STAGE_SQL = {
  login: (since: Date, until: Date, ids: string[] | null) => Prisma.sql`
    SELECT "userId" FROM (${activityUnion(since, ids)}) a
    WHERE a.ts >= ${since} AND a.ts < ${until}
    GROUP BY "userId"
    UNION
    SELECT "id" AS "userId" FROM "User"
    WHERE "lastActiveAt" >= ${since} AND "lastActiveAt" < ${until}
      AND ${ids === null ? Prisma.sql`TRUE` : ids.length ? Prisma.sql`"id" = ANY(${ids})` : Prisma.sql`FALSE`}
  `,
  arena: (since: Date, until: Date, ids: string[] | null) => Prisma.sql`
    SELECT "userId" FROM "GameResult" WHERE "createdAt" >= ${since} AND "createdAt" < ${until} AND ${idsSql(ids)}
    UNION
    SELECT "userId" FROM "PlayerActivity" WHERE "createdAt" >= ${since} AND "createdAt" < ${until} AND "type" IN ('GAME','JALUR_CERDAS','LESSON','QUIZ') AND ${idsSql(ids)}
    UNION
    SELECT "userId" FROM "UserUnitProgress" WHERE "createdAt" >= ${since} AND "createdAt" < ${until} AND ${idsSql(ids)}
  `,
  jalur: (since: Date, until: Date, ids: string[] | null) => Prisma.sql`
    SELECT DISTINCT p."userId" FROM "UserUnitProgress" p
    JOIN "LearningUnit" u ON u.id = p."unitId"
    JOIN "LearningLevel" l ON l.id = u."levelId"
    WHERE p."createdAt" >= ${since} AND p."createdAt" < ${until}
      AND l.type = 'JALUR' AND ${idsSql(ids)}
  `,
  karya: (since: Date, until: Date, ids: string[] | null) => Prisma.sql`
    SELECT "userId" FROM "StudentKarya" WHERE "createdAt" >= ${since} AND "createdAt" < ${until} AND ${idsSql(ids)}
  `,
  ukbi: (since: Date, until: Date, ids: string[] | null) => Prisma.sql`
    SELECT "userId" FROM "ProgresKompetensi" WHERE "startedAt" >= ${since} AND "startedAt" < ${until} AND ${idsSql(ids)}
  `,
  rankUp: (since: Date, until: Date, ids: string[] | null) => Prisma.sql`
    SELECT "userId" FROM "CoinTransaction" WHERE "reason" = 'RANK_UP' AND "createdAt" >= ${since} AND "createdAt" < ${until} AND ${idsSql(ids)}
  `,
  kembali: (since: Date, until: Date, ids: string[] | null) => Prisma.sql`
    SELECT "userId" FROM (
      SELECT "userId", COUNT(DISTINCT (ts + interval '7 hours')::date) AS d
      FROM (${activityUnion(since, ids)}) a
      WHERE a.ts >= ${since} AND a.ts < ${until}
      GROUP BY "userId"
    ) x WHERE x.d >= 2
  `,
};

async function funnelStage(
  key: keyof typeof STAGE_SQL,
  since: Date,
  until: Date,
  ids: string[] | null
): Promise<string[]> {
  const sql = STAGE_SQL[key](since, until, ids);
  const rows = await db.$queryRaw<StageRow[]>(sql);
  return rows.map((r) => r.userId);
}

function pctChange(cur: number, prev: number): number | null {
  if (prev === 0) return cur > 0 ? 100 : 0;
  return Math.round(((cur - prev) / prev) * 100);
}

async function adminGET(req: NextRequest) {
  try {
    const admin = await getUser();
    if (!admin || !admin.isFounder) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const range = parseRange(searchParams);
    if (!range) return NextResponse.json({ error: "Pilih rentang tanggal WIB yang valid, maksimal 365 hari." }, { status: 400 });
    const ids = await filterUserIds(searchParams);

    const cacheKey = `admin:analytics:v3:${startOfTodayWIB().toISOString()}:${range.label}:${searchParams.toString()}`;
    const cached = await cache.get<unknown>(cacheKey);
    if (cached) return NextResponse.json(cached);

    const { since, prevSince, until } = range;
    const idsAll = ids;

    // ── FUNNEL (2 rentang: sekarang & periode sebelumnya) ─────────────
    const stageKeys = Object.keys(STAGE_SQL) as (keyof typeof STAGE_SQL)[];
    const [cur, prev] = await Promise.all([
      Promise.all(stageKeys.map((k) => funnelStage(k, since, until, idsAll))),
      Promise.all(stageKeys.map((k) => funnelStage(k, prevSince, since, idsAll))),
    ]);

    const stageLabel: Record<string, string> = {
      login: "LOGIN",
      arena: "ARENA",
      jalur: "JALUR CERDAS",
      karya: "KARYA SISWA",
      ukbi: "SIMULASI UKBI/TKA",
      rankUp: "NAIK LEVEL / RANK",
      kembali: "KEMBALI BESOK",
    };
    const stageOrder: (keyof typeof STAGE_SQL)[] = [
      "login",
      "arena",
      "jalur",
      "karya",
      "ukbi",
      "rankUp",
      "kembali",
    ];

    const loginCount = cur[stageKeys.indexOf("login")].length;
    const funnel = stageOrder.map((k, i) => {
      const idx = stageKeys.indexOf(k);
      const count = cur[idx].length;
      const prevCount = prev[idx].length;
      const conversion =
        i === 0 ? 100 : loginCount === 0 ? 0 : Math.round((count / loginCount) * 100);
      return {
        stage: k,
        label: stageLabel[k],
        users: count,
        conversion,
        change: pctChange(count, prevCount),
      };
    });

    const arenaIds = cur[stageKeys.indexOf("arena")];
    const karyaIds = cur[stageKeys.indexOf("karya")];
    const karyaArenaIntersect = karyaIds.filter((id) => arenaIds.includes(id)).length;

    // ── DROP OFF (berurutan antar stage) ─────────────────────────────
    const dropoff = [];
    for (let i = 0; i < funnel.length - 1; i++) {
      const from = funnel[i].users;
      const to = funnel[i + 1].users;
      const drop = from === 0 ? 0 : Math.round(((from - to) / from) * 100);
      dropoff.push({
        from: funnel[i].label,
        to: funnel[i + 1].label,
        drop,
      });
    }

    // ── RETENTION (DAU/WAU/MAU, stickiness, D1/D7/D30) ───────────────
    const learning = await computeLearningRetention(db, since, until, idsAll);
    const retention = { ...await computeRetention(idsAll), learning: learning.summary,
      // Preserve older tabs during a rolling release. New UI reads learning.
      retentionD1: learning.summary.d1.rate,
      retentionD7: learning.summary.d7.rate,
      retentionD30: learning.summary.d30.rate,
    };

    // ── ENGAGEMENT ───────────────────────────────────────────────────
    const engagement = { ...await computeEngagement(since, until, idsAll), ...await computeLearningEngagement(db, since, until, idsAll) };

    // ── HEATMAP (30 hari WIB) ────────────────────────────────────────
    const heatSince = new Date(Date.now() - 30 * DAY_MS);
    const heatmap = await computeHeatmap(heatSince, idsAll);

    // ── COHORT RETENTION (mingguan, PlayerProfile = "pertama aktif") ─
    const cohort = learning.cohorts.map(({ week, users, w1, w2, w3, w4 }) => ({ week, users,
      w1: w1.rate ?? 0, w2: w2.rate ?? 0, w3: w3.rate ?? 0, w4: w4.rate ?? 0,
      learning: { w1, w2, w3, w4 },
    }));

    // ── DISTRIBUSI XP & RANK ─────────────────────────────────────────
    const xpDist = await computeXpDist(idsAll);
    const rankDist = await computeRankDist(since, idsAll);

    // ── LEARNING SKILL (radar) ───────────────────────────────────────
    const skills = await computeSkills(idsAll);

    // ── CONTENT HEALTH ───────────────────────────────────────────────
    const content = await computeContent(since, until, idsAll);

    // ── TOP GAME ─────────────────────────────────────────────────────
    const topGames = await computeTopGames(since, until, idsAll);

    // ── AI GURU ──────────────────────────────────────────────────────
    const aiGuru = await computeAiGuru(since, until, idsAll);

    // ── TOP JOURNEY (urutan aktivitas per user per hari) ─────────────
    const topJourneys = await computeTopJourneys(since, until, idsAll);

    // ── INSIGHT AI (rule-based, maks 10) ─────────────────────────────
    const insights = buildInsights({
      funnel,
      retention,
      engagement,
      content,
      topGames,
      aiGuru,
      karyaArenaIntersect,
      karyaCount: karyaIds.length,
      range: range.days,
    });

    const payload = {
      success: true,
      generatedAt: new Date().toISOString(),
      range: { days: range.days, since: since.toISOString(), until: until.toISOString() },
      filterApplied: idsAll !== null,
      funnel,
      dropoff,
      retention,
      engagement,
      heatmap,
      cohort,
      xpDist,
      rankDist,
      skills,
      content,
      topGames,
      aiGuru,
      topJourneys,
      insights,
    };

    await cache.set(cacheKey, payload, 300);
    return NextResponse.json(payload);
  } catch (error) {
    console.error("[Admin Analytics Dashboard] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ────────────────────────────────────────────────────────────────────

async function computeRetention(ids: string[] | null) {
  const todayStart = startOfTodayWIB();
  const now = new Date();
  const window = new Date(now.getTime() - 90 * DAY_MS);
  const start = window;

  // Ringkasan per-user (jendela 90 hari).
  const rows = await db.$queryRaw<
    { userId: string; days: number; lastTs: Date }[]
  >(Prisma.sql`
    SELECT "userId", COUNT(DISTINCT (ts + interval '7 hours')::date)::int AS days, MAX(ts) AS "lastTs"
    FROM (
      ${activityUnion(start, ids)}
      UNION ALL SELECT "id", "lastActiveAt" FROM "User"
      WHERE "lastActiveAt" >= ${start} AND "lastActiveAt" < ${now}
      AND ${ids === null ? Prisma.sql`TRUE` : ids.length ? Prisma.sql`"id" = ANY(${ids})` : Prisma.sql`FALSE`}
    ) a
    WHERE a.ts >= ${start} AND a.ts < ${now}
    GROUP BY "userId"
  `);

  const mauDate = new Date(now.getTime() - 30 * DAY_MS);
  const wauDate = new Date(now.getTime() - 7 * DAY_MS);

  let dau = 0,
    wau = 0,
    mau = 0,
    avgActiveDays = 0;
  for (const r of rows) {
    if (r.lastTs >= todayStart) dau++;
    if (r.lastTs >= wauDate) wau++;
    if (r.lastTs >= mauDate) mau++;
  }
  if (rows.length) avgActiveDays = Math.round((rows.reduce((s, r) => s + r.days, 0) / rows.length) * 10) / 10;

  const streakRows = await db.$queryRaw<{ avg: number; max: number }[]>(Prisma.sql`
    SELECT COALESCE(AVG("streak"), 0)::int AS avg, COALESCE(MAX("streak"), 0)::int AS max
    FROM "PlayerProfile"
    WHERE ${idsSql(ids)}
  `);

  return {
    dau,
    wau,
    mau,
    stickiness: mau > 0 ? Math.round((dau / mau) * 1000) / 10 : 0,
    avgStreak: streakRows[0]?.avg ?? 0,
    maxStreak: streakRows[0]?.max ?? 0,
    avgActiveDays,
    activeUsers90d: rows.length,
  };
}

async function computeEngagement(since: Date, until: Date, ids: string[] | null) {
  const [xp, quest, badge, ach, rankUp, game, jalur, karya, ukbi, activity] =
    await Promise.all([
      db.xPTransaction.aggregate({
        _sum: { amount: true },
        _count: true,
        where: { createdAt: { gte: since, lt: until }, ...(ids !== null ? { userId: { in: ids } } : {}) },
      }),
      db.dailyQuest.count({ where: { completed: true, updatedAt: { gte: since, lt: until }, ...(ids !== null ? { userId: { in: ids } } : {}) } }),
      db.userBadge.count({ where: { awardedAt: { gte: since, lt: until }, ...(ids !== null ? { userId: { in: ids } } : {}) } }),
      db.userAchievement.count({ where: { completed: true, updatedAt: { gte: since, lt: until }, ...(ids !== null ? { userId: { in: ids } } : {}) } }),
      db.coinTransaction.count({ where: { reason: "RANK_UP", createdAt: { gte: since, lt: until }, ...(ids !== null ? { userId: { in: ids } } : {}) } }),
      db.gameResult.count({ where: { createdAt: { gte: since, lt: until }, ...(ids !== null ? { userId: { in: ids } } : {}) } }),
      db.userUnitProgress.count({ where: { completed: true, completedAt: { gte: since, lt: until }, ...(ids !== null ? { userId: { in: ids } } : {}) } }),
      db.studentKarya.count({ where: { createdAt: { gte: since, lt: until }, ...(ids !== null ? { userId: { in: ids } } : {}) } }),
      db.progresKompetensi.count({ where: { finishedAt: { gte: since, lt: until }, status: "COMPLETED", ...(ids !== null ? { userId: { in: ids } } : {}) } }),
      db.playerActivity.count({ where: { createdAt: { gte: since, lt: until }, ...(ids !== null ? { userId: { in: ids } } : {}) } }),
    ]);

  const lvlUp = await db.userBadge.count({
    where: {
      awardedAt: { gte: since, lt: until },
      badge: { code: { startsWith: "lvl-" } },
      ...(ids !== null ? { userId: { in: ids } } : {}),
    },
  });

  return {
    avgSessionsPerDay: activity > 0 ? Math.max(1, Math.round(activity / Math.max(1, (until.getTime() - since.getTime()) / DAY_MS))) : 0,
    totalActions: activity,
    xpEarned: xp._sum.amount ?? 0,
    xpTransactions: xp._count,
    questsCompleted: quest,
    badgesAwarded: badge,
    achievementsCompleted: ach,
    rankUps: rankUp,
    levelUps: lvlUp,
    gamesPlayed: game,
    jalurCompleted: jalur,
    karyaCreated: karya,
    ukbiCompleted: ukbi,
  };
}

async function computeHeatmap(since: Date, ids: string[] | null) {
  const rows = await db.$queryRaw<
    { dow: number; hour: number; users: number }[]
  >(Prisma.sql`
    SELECT EXTRACT(DOW FROM ts + interval '7 hours')::int AS dow,
           EXTRACT(HOUR FROM ts + interval '7 hours')::int AS hour,
           COUNT(DISTINCT "userId")::int AS users
    FROM (${activityUnion(since, ids)}) a
    WHERE a.ts >= ${since}
    GROUP BY 1, 2
  `);
  return rows;
}

async function computeXpDist(ids: string[] | null) {
  const rows = await db.$queryRaw<{ bucket: string; users: number }[]>(Prisma.sql`
    SELECT CASE
        WHEN "totalXP" < 100 THEN '0-100'
        WHEN "totalXP" < 500 THEN '100-500'
        WHEN "totalXP" < 1000 THEN '500-1000'
        WHEN "totalXP" < 5000 THEN '1000-5000'
        ELSE '5000+'
      END AS bucket,
      COUNT(*)::int AS users
    FROM "PlayerProfile"
    WHERE ${idsSql(ids)}
    GROUP BY 1
  `);
  const order = ["0-100", "100-500", "500-1000", "1000-5000", "5000+"];
  return order.map((b) => ({
    bucket: b,
    users: rows.find((r) => r.bucket === b)?.users ?? 0,
  }));
}

async function computeRankDist(since: Date, ids: string[] | null) {
  const rows = await db.$queryRaw<{ rank: string; users: number }[]>(Prisma.sql`
    SELECT "currentRank" AS rank, COUNT(*)::int AS users
    FROM "PlayerProfile"
    WHERE ${idsSql(ids)}
    GROUP BY 1
  `);
  const promoRows = await db.$queryRaw<{ reference: string; users: number }[]>(Prisma.sql`
    SELECT "reference", COUNT(DISTINCT "userId")::int AS users
    FROM "CoinTransaction"
    WHERE "reason" = 'RANK_UP' AND "createdAt" >= ${since} AND ${idsSql(ids)}
    GROUP BY "reference"
  `);
  const rankOrder = ["BRONZE", "SILVER", "GOLD", "EMERALD", "RUBY", "SAPPHIRE", "DIAMOND", "MASTER", "LEGEND"];
  const promoByRank: Record<string, number> = {};
  for (const p of promoRows) {
    const m = p.reference?.match(/rank-up-([A-Z_]+)/i);
    if (m) promoByRank[m[1].toUpperCase()] = (promoByRank[m[1].toUpperCase()] ?? 0) + p.users;
  }
  return rankOrder.map((r) => ({
    rank: r,
    users: rows.find((x) => x.rank === r)?.users ?? 0,
    promotedThisWeek: promoByRank[r] ?? 0,
  }));
}

async function computeSkills(ids: string[] | null) {
  const rows = await db.$queryRaw<{ skill: string; avgLevel: number; users: number }[]>(Prisma.sql`
    SELECT "skill", COALESCE(AVG("level"), 0)::numeric(6,1) AS "avgLevel", COUNT(*)::int AS users
    FROM "LearningSkill"
    WHERE ${idsSql(ids)}
    GROUP BY "skill"
  `);
  return rows;
}

async function computeContent(since: Date, until: Date, ids: string[] | null) {
  const uIds = ids !== null ? { userId: { in: ids } } : {};
  const todayStart = startOfTodayWIB();
  const weekStart = new Date(Date.now() - 7 * DAY_MS);
  const monthStart = new Date(Date.now() - 30 * DAY_MS);

  const [karyaToday, karyaWeek, karyaMonth, karyaTotal, komentar, like, views, artikel, themes] =
    await Promise.all([
      db.studentKarya.count({ where: { createdAt: { gte: todayStart }, ...uIds } }),
      db.studentKarya.count({ where: { createdAt: { gte: weekStart }, ...uIds } }),
      db.studentKarya.count({ where: { createdAt: { gte: monthStart }, ...uIds } }),
      db.studentKarya.count({ where: uIds }),
      db.studentKaryaComment.count({ where: { createdAt: { gte: since, lt: until }, ...uIds } }),
      db.studentKaryaLike.count({ where: { createdAt: { gte: since, lt: until }, ...uIds } }),
      db.studentKarya.aggregate({ _sum: { viewsCount: true }, where: uIds }),
      db.artikel.count({ where: { isPublished: true } }),
      db.studentKarya.groupBy({ by: ["type"], _count: true, where: { createdAt: { gte: since, lt: until }, ...uIds } }),
    ]);

  const themesSorted = themes
    .map((t) => ({ type: t.type, count: t._count }))
    .sort((a, b) => b.count - a.count);

  return {
    karyaToday,
    karyaWeek,
    karyaMonth,
    karyaTotal,
    artikel,
    comments: komentar,
    likes: like,
    views: views._sum.viewsCount ?? 0,
    topTheme: themesSorted[0]?.type ?? null,
    themes: themesSorted,
  };
}

const GAME_SOURCES = ["GAME", "KATASTRA", "MENARA", "TANTANG", "ARENA"];
const GAME_LABELS: Record<string, string> = {
  GAME: "Kuis & Game Solo",
  KATASTRA: "Katastra",
  MENARA: "Menara Cerdas",
  TANTANG: "Adu Cepat",
  ARENA: "Arena",
};

async function computeTopGames(since: Date, until: Date, ids: string[] | null) {
  const rows = await db.$queryRaw<
    { source: string; players: number; totalXp: number; txs: number }[]
  >(Prisma.sql`
    SELECT "source",
           COUNT(DISTINCT "userId")::int AS players,
           COALESCE(SUM("amount"), 0)::int AS "totalXp",
           COUNT(*)::int AS txs
    FROM "XPTransaction"
    WHERE "source" = ANY(${GAME_SOURCES}) AND "createdAt" >= ${since} AND "createdAt" < ${until}
      AND ${idsSql(ids)}
    GROUP BY "source"
  `);

  // User yang bermain > 1 kali (berdasarkan jumlah transaksi per sumber).
  const repeatRows = await db.$queryRaw<{ source: string; users: number }[]>(Prisma.sql`
    SELECT "source", COUNT(*)::int AS users FROM (
      SELECT "source", "userId"
      FROM "XPTransaction"
      WHERE "source" = ANY(${GAME_SOURCES}) AND "createdAt" >= ${since} AND "createdAt" < ${until}
        AND ${idsSql(ids)}
      GROUP BY "source", "userId"
      HAVING COUNT(*) > 1
    ) r
    GROUP BY "source"
  `);
  const repeatMap = new Map(repeatRows.map((r) => [r.source, r.users]));

  return rows
    .map((r) => ({
      source: r.source,
      label: GAME_LABELS[r.source] ?? r.source,
      players: r.players,
      totalXp: r.totalXp,
      avgXp: r.players > 0 ? Math.round(r.totalXp / r.players) : 0,
      repeatRate: r.players > 0 ? Math.round(((repeatMap.get(r.source) ?? 0) / r.players) * 100) : 0,
    }))
    .sort((a, b) => b.players - a.players);
}

async function computeAiGuru(since: Date, until: Date, ids: string[] | null) {
  const rows = await db.$queryRaw<
    { feature: string; prompts: number; users: number; tokens: number }[]
  >(Prisma.sql`
    SELECT "feature", COUNT(*)::int AS prompts, COUNT(DISTINCT "userId")::int AS users, COALESCE(SUM("tokens"), 0)::int AS tokens
    FROM "AIUsage"
    WHERE "createdAt" >= ${since} AND "createdAt" < ${until} AND ${idsSql(ids)}
    GROUP BY "feature"
  `);

  const bucket = (keys: string[]) =>
    rows.filter((r) => keys.some((k) => r.feature.toLowerCase().includes(k)));

  const sum = (arr: { prompts: number; users: number; tokens: number }[]) => ({
    prompts: arr.reduce((s, r) => s + r.prompts, 0),
    users: arr.reduce((s, r) => Math.max(s, r.users), 0),
    tokens: arr.reduce((s, r) => s + r.tokens, 0),
  });

  const rpp = sum(bucket(["rpp"]));
  const soal = sum(bucket(["soal"]));
  const materi = sum(bucket(["ppt", "materi"]));
  const review = sum(bucket(["feedback", "grading"]));
  const eyd = sum(bucket(["eyd"]));
  const analisis = sum(bucket(["text-analysis"]));
  const asisten = sum(bucket(["bc-assistant", "assistant", "chat"]));
  const download = sum(bucket(["export", "ai_export"]));

  const guruRows = await db.$queryRaw<{ n: number }[]>(Prisma.sql`
    SELECT COUNT(DISTINCT "userId")::int AS n
    FROM "AIUsage"
    WHERE "createdAt" >= ${since} AND "createdAt" < ${until} AND ${idsSql(ids)}
  `);
  const activeGurus = guruRows[0]?.n ?? 0;

  return {
    activeGurus,
    totalPrompts: rows.reduce((s, r) => s + r.prompts, 0),
    totalTokens: rows.reduce((s, r) => s + r.tokens, 0),
    rpp: rpp.prompts,
    soal: soal.prompts,
    materi: materi.prompts,
    review: review.prompts,
    eyd: eyd.prompts,
    analisis: analisis.prompts,
    asisten: asisten.prompts,
    download: download.prompts,
  };
}

async function computeTopJourneys(since: Date, until: Date, ids: string[] | null) {
  const rows = await db.$queryRaw<
    { userId: string; ts: Date; typ: string }[]
  >(Prisma.sql`
    SELECT "userId", ts, typ FROM (
      SELECT "userId", "createdAt" AS ts,
             CASE "type"
               WHEN 'LESSON' THEN 'JALUR' WHEN 'JALUR_CERDAS' THEN 'JALUR'
               WHEN 'QUIZ' THEN 'KUIS' WHEN 'SIMULASI_UKBI' THEN 'UKBI'
               WHEN 'SIMULASI_TKA' THEN 'TKA' ELSE "type"::text
             END AS typ
      FROM "PlayerActivity" WHERE "createdAt" >= ${since} AND "createdAt" < ${until} AND ${idsSql(ids)}
      UNION ALL
      SELECT "userId", "createdAt", 'GAME' FROM "GameResult" WHERE "createdAt" >= ${since} AND "createdAt" < ${until} AND ${idsSql(ids)}
      UNION ALL
      SELECT "userId", "createdAt", 'KARYA' FROM "StudentKarya" WHERE "createdAt" >= ${since} AND "createdAt" < ${until} AND ${idsSql(ids)}
      UNION ALL
      SELECT "userId", "startedAt", 'UKBI' FROM "ProgresKompetensi" WHERE "startedAt" >= ${since} AND "startedAt" < ${until} AND ${idsSql(ids)}
      UNION ALL
      SELECT "userId", "createdAt", 'JALUR' FROM "UserUnitProgress" WHERE "createdAt" >= ${since} AND "createdAt" < ${until} AND ${idsSql(ids)}
    ) x
    ORDER BY "userId", ts
    LIMIT 60000
  `);

  // Urutan aktivitas per user per hari (WIB), kompresi duplikat berurutan.
  const sequences: string[][] = [];
  let current: { day: string; list: string[] } | null = null;
  for (const r of rows) {
    const day = r.ts.toISOString().slice(0, 10);
    if (!current || current.day !== day) {
      if (current && current.list.length >= 3) sequences.push(current.list);
      current = { day, list: [] };
    }
    if (current.list[current.list.length - 1] !== r.typ) current.list.push(r.typ);
  }
  if (current && current.list.length >= 3) sequences.push(current.list);

  // Seluruh window (3..5) dihitung, diurutkan berdasar frekuensi;
  // window lebih panjang menang tie-break.
  const allCounts = new Map<string, { seq: string[]; count: number; len: number }>();
  for (const seq of sequences) {
    for (const len of [5, 4, 3]) {
      for (let i = 0; i <= seq.length - len; i++) {
        const window = seq.slice(i, i + len);
        const key = window.join(" → ");
        const ex = allCounts.get(key);
        if (ex) ex.count++;
        else allCounts.set(key, { seq: window, count: 1, len });
      }
    }
  }

  return Array.from(allCounts.values())
    .sort((a, b) => b.count - a.count || b.len - a.len)
    .slice(0, 10)
    .map((j) => ({ journey: j.seq, count: j.count }));
}

interface InsightCtx {
  funnel: { stage: string; label: string; users: number; conversion: number; change: number | null }[];
  retention: { dau: number; wau: number; mau: number; stickiness: number; learning: { d7: { rate: number | null; eligible: number } }; avgStreak: number };
  engagement: { xpEarned: number; rankUps: number; karyaCreated: number; ukbiCompleted: number; gamesPlayed: number };
  content: { topTheme: string | null; karyaWeek: number; likes: number };
  topGames: { label: string; players: number; avgXp: number }[];
  aiGuru: { activeGurus: number; totalPrompts: number; rpp: number; download: number };
  karyaArenaIntersect: number;
  karyaCount: number;
  range: number;
}

function buildInsights(ctx: InsightCtx) {
  const out: { tone: "good" | "bad" | "neutral"; text: string }[] = [];

  const stageMap = Object.fromEntries(ctx.funnel.map((f) => [f.stage, f]));
  for (const key of ["login", "arena", "jalur", "karya", "ukbi", "rankUp", "kembali"]) {
    const s = stageMap[key];
    if (!s || s.change === null || s.change === 0) continue;
    if (s.change >= 15) {
      out.push({ tone: "good", text: `${s.label} naik ${s.change}% dibanding periode sebelumnya.` });
    } else if (s.change <= -15) {
      out.push({ tone: "bad", text: `${s.label} turun ${Math.abs(s.change)}% dibanding periode sebelumnya.` });
    }
  }

  if (ctx.retention.mau > 0 && ctx.retention.stickiness < 10) {
    out.push({ tone: "bad", text: `Stickiness ${ctx.retention.stickiness}% — sebagian besar pengguna aktif bulanan tidak kembali setiap hari.` });
  } else if (ctx.retention.mau > 0 && ctx.retention.stickiness >= 25) {
    out.push({ tone: "good", text: `Stickiness ${ctx.retention.stickiness}% — rasio pengguna aktif hari ini terhadap 30 hari terakhir cukup tinggi.` });
  }

  const d7 = ctx.retention.learning.d7;
  if (d7.rate !== null && d7.eligible >= 10) {
    out.push({ tone: "neutral", text: `Retensi belajar D7 ${d7.rate}% dari ${d7.eligible} profil yang telah melewati hari ke-7. Ajak murid melanjutkan latihan dan tinjau kembali hasilnya.` });
  }

  if (ctx.content.topTheme) {
    out.push({ tone: "neutral", text: `Tema "${ctx.content.topTheme}" paling populer untuk karya siswa.` });
  }

  if (ctx.karyaCount > 0) {
    const pct = Math.round((ctx.karyaArenaIntersect / ctx.karyaCount) * 100);
    if (pct >= 50) {
      out.push({ tone: "good", text: `${pct}% penulis karya juga aktif di arena — korelasi kuat antara bermain dan berkarya.` });
    } else if (pct > 0) {
      out.push({ tone: "neutral", text: `${pct}% penulis karya juga pernah bermain di arena dalam rentang ini.` });
    }
  }

  const topGame = ctx.topGames[0];
  if (topGame && topGame.players > 0) {
    out.push({ tone: "neutral", text: `Game terpopuler: ${topGame.label} (${topGame.players} pemain, rata-rata ${topGame.avgXp} XP).` });
  }

  if (ctx.aiGuru.activeGurus > 0) {
    out.push({ tone: "neutral", text: `${ctx.aiGuru.activeGurus} guru memakai Alat NARA (${ctx.aiGuru.totalPrompts} prompt). RPP ${ctx.aiGuru.rpp}, unduhan ${ctx.aiGuru.download}.` });
  }

  if (ctx.engagement.rankUps > 0) {
    out.push({ tone: "good", text: `${ctx.engagement.rankUps} kenaikan rank tercatat dalam rentang ini.` });
  }

  if (out.length === 0) {
    out.push({ tone: "neutral", text: "Belum ada cukup data untuk insight. Ajak murid mulai belajar di Jalur Cerdas." });
  }

  return out.slice(0, 10);
}

export const GET = withAdmin(adminGET, { route: "/api/admin/analytics/dashboard", method: "GET" });
