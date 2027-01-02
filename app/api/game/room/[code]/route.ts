import { getUser } from "@/lib/supabase/server"
import { NextResponse } from "next/server"
import { readPrivateRoomSummary, roomNotFound } from "@/lib/game/private-room-summary"

export const dynamic = "force-dynamic"
const headers = { "Cache-Control": "private, no-store, max-age=0", "Vary": "Cookie, Authorization" }

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const user = await getUser()
    if (!user) return NextResponse.json({ error: "Masuk dahulu." }, { status: 401, headers })
    const { code: pathCode } = await params
    const code = pathCode.toUpperCase()
    // The canonical path determines the resource. Preserve matching legacy
    // query parameter only; never let it override the path.
    const legacyCodes = new URL(request.url).searchParams.getAll("code")
    if (legacyCodes.length > 1 || legacyCodes.some(value => value.toUpperCase() !== code)) {
      return NextResponse.json(roomNotFound.body, { status: roomNotFound.status, headers })
    }
    const result = await readPrivateRoomSummary(user, code)
    return NextResponse.json(result.body, { status: result.status, headers })
  } catch {
    return NextResponse.json({ error: "Ruang belum dapat dimuat." }, { status: 503, headers })
  }
}
