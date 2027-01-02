import { getUser } from "@/lib/supabase/server"
import { serveNalarTeacher } from "@/lib/nalar/preview-gate.mjs"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Context = { params: Promise<{ asset: string[] }> }

async function respond(request: Request, context: Context, head: boolean) {
  const user = await getUser().catch(() => null)
  const { asset } = await context.params
  return serveNalarTeacher({ user, segments: asset, range: request.headers.get("range"), head })
}
export const GET = (request: Request, context: Context) => respond(request, context, false)
export const HEAD = (request: Request, context: Context) => respond(request, context, true)
