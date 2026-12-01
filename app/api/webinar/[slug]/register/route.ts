import { registerForWebinar } from "@/lib/webinar/register";

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  return registerForWebinar(req, slug);
}
