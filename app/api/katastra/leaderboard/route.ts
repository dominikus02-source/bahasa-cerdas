import { NextResponse } from "next/server"
import { getUser } from "@/lib/supabase/server"
import { readOwnKatastraLeaderboard } from "@/lib/katastra/private-leaderboard"

export const dynamic = "force-dynamic"
const headers = { "Cache-Control": "private, no-store, max-age=0", "Vary": "Cookie, Authorization" }

/** Return the current eligible learner's own metrics. Client
 * limit/type/identity parameters do not determine scope. */
export async function GET() {
  try {
    const user = await getUser()
    const result = await readOwnKatastraLeaderboard(user)
    return NextResponse.json(result.body, { status: result.status, headers })
  } catch {
    return NextResponse.json({ error: "Kemajuan belum dapat dimuat." }, { status: 503, headers })
  }
}
