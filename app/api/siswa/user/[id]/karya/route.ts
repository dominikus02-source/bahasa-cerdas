import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { canUseKarya, getKaryaAudience, audienceContains, karyaMedia, karyaPrivateHeaders } from "@/lib/karya/access";
import { db } from "@/lib/db";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUser();
    if (!user) return NextResponse.json({ error: "Silakan login" }, { status: 401, headers: karyaPrivateHeaders });
    if (!canUseKarya(user)) return NextResponse.json({ error: "Akses tidak tersedia" }, { status: 403, headers: karyaPrivateHeaders });
    const { id } = await params;
    if (!audienceContains(await getKaryaAudience(user), id)) return NextResponse.json({ error: "Karya tidak ditemukan" }, { status: 404, headers: karyaPrivateHeaders });
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");
    const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.max(1, Math.min(Number.parseInt(searchParams.get("limit") || "12", 10) || 12, 50));
    const skip = (page - 1) * limit;

    const where: any = { userId: id };
    if (type) where.type = type;

    const [karya, total] = await Promise.all([
      db.studentKarya.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      db.studentKarya.count({ where }),
    ]);

    return NextResponse.json({ karya: karya.map(work => karyaMedia(work, user)), total, page, totalPages: Math.ceil(total / limit) }, { headers: karyaPrivateHeaders });
  } catch (error) {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
