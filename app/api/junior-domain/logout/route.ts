import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isJuniorSessionCookie, juniorDomainEnabled, juniorHost, juniorMutationAllowed, juniorSessionOptions } from "@/lib/arena-junior/domain";
import { E2E_SESSION_COOKIE, e2eLocalEnabled } from "@/lib/auth/e2e-local";

export async function POST(request: NextRequest) {
  const host = request.headers.get("host");
  if (!juniorHost(host) || !juniorDomainEnabled() || !juniorMutationAllowed("POST",host,request.headers.get("origin"))) return new NextResponse(null,{status:404});
  // Scope local: do not revoke a main-BC or BACA session or clear its cookies.
  try { await (await createClient()).auth.signOut({scope:"local"}); } catch {}
  const res = NextResponse.json({ok:true},{headers:{"Cache-Control":"private, no-store"}});
  const options = juniorSessionOptions(host)!;
  for (const {name} of request.cookies.getAll()) {
    if (isJuniorSessionCookie(name,host) || (name === E2E_SESSION_COOKIE && e2eLocalEnabled()))
      res.cookies.set(name,"",{path:"/",sameSite:"lax",secure:options.secure,maxAge:0});
  }
  return res;
}
