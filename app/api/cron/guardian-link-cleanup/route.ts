import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return NextResponse.json({ error: "Cron belum tersedia" }, { status: 503 });
  const got = Buffer.from(req.headers.get("authorization") ?? ""), expected = Buffer.from("Bearer " + secret);
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // Expiring requests only, never verified consents or accounts.
  const result = await db.guardianLinkRequest.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  return NextResponse.json({ ok: true, removed: result.count });
}
