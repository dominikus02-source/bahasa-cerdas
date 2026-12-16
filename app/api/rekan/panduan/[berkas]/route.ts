import { getUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { bacaPdfPanduan } from "@/lib/rekan/panduan-berkas";
import { layaniBerkasPanduan } from "@/lib/rekan/panduan-http";
import { tokoPrisma } from "@/lib/rekan/prisma-toko";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ berkas: string }> }) {
  const { berkas } = await ctx.params;
  try {
    const user = await getUser();
    return await layaniBerkasPanduan(berkas, {
      pengguna: user
        ? { id: user.id, email: user.email, fullName: user.fullName, role: user.role, isFounder: user.isFounder === true }
        : null,
      toko: tokoPrisma(db),
      bacaPdf: bacaPdfPanduan,
      unduh: new URL(req.url).searchParams.get("unduh") === "1",
    });
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error && String((error as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")) throw error;
    console.error("REKAN_PANDUAN_GAGAL", error instanceof Error ? error.name : "galat");
    return new Response(JSON.stringify({ pesan: "Layanan rekan belum siap." }), {
      status: 503,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  }
}
