import { jumpaRoomLimits } from "@/lib/jumpa/server-limits";

export const dynamic = "force-dynamic";

/** Public plan information only; not a room lookup or entitlement check. */
export function GET() {
  return Response.json(
    { premiumMaxParticipants: jumpaRoomLimits("PREMIUM").maxParticipants },
    { headers: { "Cache-Control": "no-store" } },
  );
}
