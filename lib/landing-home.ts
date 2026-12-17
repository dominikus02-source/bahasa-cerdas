import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { withQueryTimeout } from "@/lib/db/with-query-timeout";
import { extractYouTubeId, getMgmpMedia, getSetting, PROMO_VIDEO_KEY } from "@/lib/site-settings";

function optional<T>(query: Promise<T>) {
  return withQueryTimeout(query, 2500).catch(() => null);
}

async function publicContent() {
  const videoWhere: Prisma.VideoWhereInput = {
    isPublished: true,
    OR: [{ creator: null }, { creator: { is: { email: { not: "guru@demo.com" } } } }],
  };
  const karyaWhere: Prisma.KaryaWhereInput = {
    isPublished: true, seller: { is: { email: { not: "guru@demo.com" } } },
  };
  return Promise.all([
    optional(db.video.findFirst({
      where: videoWhere, orderBy: [{ views: "desc" }, { id: "desc" }],
      select: { id: true, title: true, isPremium: true },
    })),
    optional(db.karya.findFirst({
      where: karyaWhere, orderBy: [{ downloads: "desc" }, { id: "desc" }],
      select: { id: true, title: true, seller: { select: { fullName: true } } },
    })),
  ]);
}

export async function getLandingHomeContent() {
  const [article, [video, work], mgmp, promo] = await Promise.all([
    optional(db.artikel.findFirst({
      where: { isPublished: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { title: true, slug: true, author: { select: { fullName: true } } },
    })),
    publicContent(),
    optional(getMgmpMedia()),
    optional(getSetting(PROMO_VIDEO_KEY)),
  ]);

  return { article, video, work, mgmp, promoId: promo ? extractYouTubeId(promo) : null };
}

export type LandingHomeContent = Awaited<ReturnType<typeof getLandingHomeContent>>;
