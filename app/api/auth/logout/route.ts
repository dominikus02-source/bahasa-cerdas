import { NextRequest, NextResponse } from "next/server";
import { appendAuthCookieExpiry } from "@/lib/auth/expire-auth-cookies";
import { bacaAccountForLogout, createClient } from "@/lib/supabase/server";
import { revokeBacaAccount } from "@/lib/baca/sso-server";

export async function POST(req: NextRequest) {
  // Existing sign-out remains intact. If BACA is active, invalidate all of
  // this verified founder's scoped review sessions before BC global logout.
  if (process.env.BC_BACA_SSO_MODE === "founder-review" || process.env.BC_BACA_SSO_MODE === "staging-only") {
    try {
      const id = await bacaAccountForLogout();
      if (id) await revokeBacaAccount(id);
    } catch {
      // Scoped BACA tokens still expire after ten minutes. Don't block logout.
    }
  }
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Cookie expiry below still prevents /login from resuming a leftover JWT.
  }
  const response = NextResponse.json({ message: "Logged out" }, { status: 200 });
  response.headers.set("Cache-Control", "private, no-store");
  appendAuthCookieExpiry(
    response.headers,
    req.cookies.getAll().map((cookie) => cookie.name),
    req.headers.get("host") ?? req.nextUrl.host,
  );
  return response;
}
