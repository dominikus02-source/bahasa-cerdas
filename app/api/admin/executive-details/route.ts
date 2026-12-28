import { NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { withAdmin } from "@/lib/admin/guard";
import { getExecutiveLegacyDetails, getExecutivePaymentMismatchSummary } from "@/lib/admin/executive-summary";
import { getExecutivePaymentHealth } from "@/lib/admin/executive";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

async function adminGET(req: Request) {
  // getUser includes founder MFA/session verification; admin role alone
  // does not grant access to the founder dashboard's details.
  const user = await getUser();
  if (!user?.isFounder) return NextResponse.json({ error: "Forbidden" }, { status: 403, headers });
  const kind = new URL(req.url).searchParams.get("kind");
  if (kind !== "legacy" && kind !== "payment" && kind !== "payment-summary") {
    return NextResponse.json({ error: "Jenis laporan tidak valid" }, { status: 400, headers });
  }
  try {
    // Only one explicitly requested report. Aggregate detail never returns
    // identities; the existing founder payment repair payload is separate.
    const now = new Date();
    const data = kind === "legacy" ? await getExecutiveLegacyDetails(now)
      : kind === "payment-summary" ? await getExecutivePaymentMismatchSummary(now) : await getExecutivePaymentHealth(now);
    return NextResponse.json(kind === "payment" ? { data, checkedAt: now.toISOString() } : { data }, { headers });
  } catch (error) {
    console.error("[Executive details] Failed:", kind, error);
    return NextResponse.json({ error: "Rincian belum tersedia" }, { status: 503, headers });
  }
}

export const GET = withAdmin(adminGET, { route: "/api/admin/executive-details", method: "GET" });
