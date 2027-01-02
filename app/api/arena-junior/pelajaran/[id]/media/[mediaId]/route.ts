import { getUser } from "@/lib/supabase/server"
import { serveJuniorMedia } from "@/lib/arena-junior/media-route"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Context = { params: Promise<{ id: string; mediaId: string }> }

async function respond(request: Request, { params }: Context, head: boolean) {
  const user = await getUser().catch(() => null)
  const { id, mediaId } = await params
  return serveJuniorMedia(request, id, mediaId, user, head)
}
export const GET = (request: Request, context: Context) => respond(request, context, false)
export const HEAD = (request: Request, context: Context) => respond(request, context, true)
