import { NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { loadWebinarStatus, safeOrderId } from "@/lib/webinar/status";

export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const orderId = safeOrderId(new URL(req.url).searchParams.get("order_id"));
  if (!orderId) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
  const user = await getUser().catch(() => null);
  try {
    const view = await loadWebinarStatus(slug, orderId, user?.id ?? null);
    if (!view) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    return NextResponse.json(view);
  } catch (err) {
    console.error("[webinar] status gagal", { message: err instanceof Error ? err.message : "unknown" });
    return NextResponse.json({ error: "Status belum bisa dimuat." }, { status: 503 });
  }
}
