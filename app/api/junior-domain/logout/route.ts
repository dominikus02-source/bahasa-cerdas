import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { isJuniorSessionCookie, juniorDomainEnabled, juniorHost, juniorMutationAllowed, juniorSessionOptions } from "@/lib/arena-junior/domain";
import { E2E_SESSION_COOKIE, e2eLocalEnabled } from "@/lib/auth/e2e-local";
import { isValidSupabaseUrl } from "@/lib/supabase/url-guard";

export async function POST(request: NextRequest) {
  const host = request.headers.get("host");
  if (!juniorHost(host) || !juniorDomainEnabled() || !juniorMutationAllowed("POST", host, request.headers.get("origin"))) {
    return new NextResponse(null, { status: 404 });
  }
  const options = juniorSessionOptions(host)!;
  const sessionCookies = request.cookies.getAll().filter(c => isJuniorSessionCookie(c.name, host));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  // Revoke this session only, never the main/BACA session. Do not write through
  // the route's Next mutable cookie store: Supabase's signOut cookie updates
  // can otherwise be merged over our explicitly expired outgoing cookies.
  // This isolated adapter reads only Junior's namespace, and our response
  // below owns all cookie expiry headers for logout.
  if (sessionCookies.length && isValidSupabaseUrl(url) && key) {
    try {
      const client = createServerClient(url!, key, {
        cookieOptions: options,
        cookies: { getAll: () => sessionCookies, setAll: () => {} },
      });
      await client.auth.signOut({ scope: "local" });
    } catch { /* Even on an unavailable auth service, clear this browser's session. */ }
  }

  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  const names = new Set(sessionCookies.map(c => c.name));
  if (e2eLocalEnabled() && request.cookies.has(E2E_SESSION_COOKIE)) names.add(E2E_SESSION_COOKIE);
  for (const name of names) {
    // Supply both attributes: a client must delete the cookie, not retain an
    // empty session cookie. Keep the __Host- prefix constraints intact.
    res.cookies.set(name, "", { path: "/", sameSite: "lax", secure: options.secure, expires: new Date(0), maxAge: 0 });
  }
  return res;
}
