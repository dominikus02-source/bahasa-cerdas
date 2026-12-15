import { layani } from "@/lib/rekan/dari-sesi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ kode: string; n: string }> }) {
  const { kode, n } = await ctx.params;
  return layani({ nama: "halaman", kode, n }, req);
}
