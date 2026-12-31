import { NextResponse } from "next/server";
import { JUMPA_LATEST_URL, bacaVersiRilis } from "@/lib/aplikasi/unduh-jumpa";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const res = await fetch(JUMPA_LATEST_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return NextResponse.json({ versi: null });
    const data: unknown = await res.json();
    return NextResponse.json({ versi: bacaVersiRilis(data) });
  } catch {
    return NextResponse.json({ versi: null });
  }
}
