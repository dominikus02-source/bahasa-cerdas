import { type NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";
import { rateLimit } from "@/lib/rate-limit";
import { getClientKey } from "@/lib/security";
import { livekitCspOrigins } from "@/lib/jumpa/config";
import { supabaseCspConnectOrigins } from "@/lib/csp-auth-origins";
import { juniorHost, juniorDomainEnabled, juniorPathDecision, juniorStaticAllowed, juniorMutationAllowed, juniorOrigin, isJuniorSessionCookie, JUNIOR_LOGIN, JUNIOR_MFA, JUNIOR_EXIT } from "@/lib/arena-junior/domain";

// Content-Security-Policy with a per-request nonce for inline scripts.
// script-src uses 'nonce-<value>' (NO 'unsafe-inline') so injected inline scripts
// are blocked unless they carry our nonce. Host allowlists (Midtrans, Supabase)
// remain so their EXTERNAL scripts still load (we intentionally do NOT use
// 'strict-dynamic', which would nullify those allowlists).
// style-src keeps 'unsafe-inline' — Tailwind/inline styles rely on it; removing it
// causes broad breakage, so it is left in place by design.
// SHA-256 of the exact text inside the one inline
// <script type="application/ld+json"> in public/company-profile/index.html.
// The file is static, so a per-request nonce cannot be injected. The hash
// allows that JSON-LD block only; other inline scripts stay blocked.
// Recompute if the JSON-LD body changes:
//   python3 -c 'import hashlib,re,base64,pathlib; b=pathlib.Path("public/company-profile/index.html").read_bytes(); m=re.search(rb"<script type=\"application/ld\\+json\">([\\s\\S]*?)</script>", b); print(base64.b64encode(hashlib.sha256(m.group(1)).digest()).decode())'
const COMPANY_PROFILE_JSONLD_HASH = "'sha256-BHh3WHkXXLITVRwQWhdv53lK0Jm8jLQf5jq7Z7F6fZg='";

function uniqueCspSources(values: string[]): string[] {
  return [...new Set(values)];
}

function isCompanyProfileDocument(pathname: string): boolean {
  return (
    pathname === "/company-profile" ||
    pathname === "/company-profile/" ||
    pathname === "/company-profile/index.html"
  );
}

function buildCsp(nonce: string, pathname: string): string {
  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    // JUMPA efek latar: MediaPipe (WASM, di-host sendiri di /jumpa/mediapipe).
    // 'wasm-unsafe-eval' hanya mengizinkan kompilasi WebAssembly, bukan eval() JS.
    "'wasm-unsafe-eval'",
    "https://*.supabase.co",
    "https://app.midtrans.com",
    "https://app.sandbox.midtrans.com",
    "https://api.unsplash.com",
  ];
  // Only the static company-profile document needs the JSON-LD hash.
  // 'unsafe-inline' would be ignored anyway while a nonce is present.
  if (isCompanyProfileDocument(pathname)) {
    scriptSrc.push(COMPANY_PROFILE_JSONLD_HASH);
  }
  const csp: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": scriptSrc,
    "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    // gravatar.com is here because registration stores a Gravatar identicon as
    // the default avatar (lib/avatar.ts). Omitting it meant 42 of 62 students
    // with an avatar had it blocked by CSP and rendered broken.
    "img-src": ["'self'", "blob:", "data:", "https://*.supabase.co", "https://images.unsplash.com", "https://api.dicebear.com", "https://www.gravatar.com", "https://secure.gravatar.com", "https://*.gstatic.com", "https://*.googleusercontent.com", "https://img.youtube.com", "https://i.ytimg.com"],
    "font-src": ["'self'", "https://fonts.gstatic.com"],
    // JUMPA: origin server media (wss + https) dari NEXT_PUBLIC_LIVEKIT_WS_URL,
    // default wss://jumpa.bahasacerdas.com — lib/jumpa/config.ts.
    "connect-src": uniqueCspSources(["'self'", "https://supabase.bahasacerdas.com", ...supabaseCspConnectOrigins(), ...livekitCspOrigins(), "https://*.supabase.co", "wss://*.supabase.co", "https://api.midtrans.com", "https://app.midtrans.com", "https://api.sandbox.midtrans.com", "https://app.sandbox.midtrans.com", "wss://game.bahasacerdas.com", "https://game.bahasacerdas.com", "wss://game-vps.bahasacerdas.com", "https://game-vps.bahasacerdas.com", "https://api.unsplash.com"]),
    "frame-src": ["'self'", "https://app.midtrans.com", "https://app.sandbox.midtrans.com", "https://www.youtube.com", "https://*.supabase.co", "https://view.officeapps.live.com", "https://appetize.io"],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "report-uri": ["/api/csp-report"],
    "upgrade-insecure-requests": [],
  };
  return Object.entries(csp)
    .map(([key, values]) => (values.length ? `${key} ${values.join(" ")}` : key))
    .join("; ");
}

function juniorCsp(nonce: string) {
  // Child-facing pages do not need payment, unsplash, iframe, game socket,
  // third-party fonts or tracking origins. Audio files are same-origin.
  // Next webpack dev uses eval source maps; this exception is impossible in production.
  const devEval = process.env.NODE_ENV !== "production" ? " 'unsafe-eval'" : "";
  return [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}'${devEval}`,
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
    "font-src 'self'", "connect-src 'self' https://supabase.bahasacerdas.com " + supabaseCspConnectOrigins().join(" "),
    "media-src 'self' blob: data:", "frame-src 'none'", "frame-ancestors 'none'",
    "object-src 'none'", "base-uri 'self'", "form-action 'self'",
  ].join("; ");
}
function juniorResponseHeaders(response: NextResponse, nonce?: string) {
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), display-capture=(), geolocation=()");
  if (nonce) response.headers.set("Content-Security-Policy", juniorCsp(nonce));
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host = request.headers.get("host");
  const isJunior = juniorHost(host);
  if (isJunior) {
    const deny = () => new NextResponse("Tidak ditemukan.", { status: 404, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } });
    if (!juniorDomainEnabled() || request.headers.has("authorization")) return deny();
    // Migration approval alone does not prove this browser has no residual
    // broad-domain JWT. Never render script while a legacy cookie still arrives.
    if (request.cookies.getAll().some(c => /^(?:sb-|supabase-)/.test(c.name) && !isJuniorSessionCookie(c.name, host))) {
      const blocked = new NextResponse("Sesi situs utama perlu diperbarui sebelum membuka Junior.", { status: 409, headers: { "Content-Type":"text/plain; charset=utf-8" } });
      juniorResponseHeaders(blocked);
      return blocked;
    }
    const local = process.env.NODE_ENV !== "production" && host?.startsWith("junior.localhost") === true;
    const decision = juniorPathDecision(pathname, local);
    if (decision === "deny" || !juniorMutationAllowed(request.method, host, request.headers.get("origin"))) return deny();
    if (decision === "login" || decision === "mfa" || decision === "exit") {
      const target = decision === "login" ? JUNIOR_LOGIN : decision === "mfa" ? JUNIOR_MFA : JUNIOR_EXIT;
      const response = NextResponse.redirect(new URL(target, juniorOrigin(host)!), {status:307});
      juniorResponseHeaders(response);
      return response;
    }
    if (decision === "static") {
      if (pathname === "/_next/image" && !juniorStaticAllowed(request.nextUrl.searchParams.get("url") ?? "")) return deny();
      return NextResponse.next();
    }
    if (decision === "landing") {
      const nonce = btoa(crypto.randomUUID());
      const headers = new Headers(request.headers);
      headers.set("x-nonce", nonce);
      headers.set("x-pathname", "/");
      const response = NextResponse.next({ request: { headers } });
      juniorResponseHeaders(response, nonce);
      return response;
    }
  } else if (pathname === "/junior-website" || pathname.startsWith("/junior-website/") || pathname === "/api/junior-domain/logout") {
    return new NextResponse("Tidak ditemukan.", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }

  // GoTrue mengalihkan ke SITE_URL ("/") bila state OAuth kedaluwarsa/tidak
  // ditemukan (redirect_to asli tidak diketahui). Arahkan ke login dengan kode
  // tetap; teks error dari URL tidak diteruskan (tidak ada open redirect).
  if (pathname === "/" && request.nextUrl.searchParams.get("error_code") === "bad_oauth_state") {
    return NextResponse.redirect(new URL("/login?error=google_expired", request.url));
  }

  // Rate limit /api/ai/* routes in middleware (30 req/min blanket — per-route handlers enforce tighter limits).
  // Keyed per session, not per IP: a class shares one NAT IP, so an IP key would
  // divide the budget across every student in the room.
  if (pathname.startsWith("/api/ai/")) {
    const result = await rateLimit(getClientKey(request), "ai", 30);
    if (!result.success) {
      return new NextResponse(JSON.stringify({ error: "Too many requests" }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Retry-After": `${result.reset}` },
      });
    }
  }

  // Per-request nonce, propagated to the render via the x-nonce request header so
  // Next.js applies it to its framework scripts and our JSON-LD blocks can read it.
  const nonce = btoa(crypto.randomUUID());

  const response = await updateSession(request, nonce);
  if (isJunior) {
    juniorResponseHeaders(response);
  }

  // The Arena APK (TWA) launches at /arena?src=apk. Promote that one-off marker to
  // a cookie so every later navigation still knows it runs inside the app shell —
  // the query param is gone after the first click. Literal rather than an import
  // because middleware cannot pull in `next/headers`; keep in sync with
  // APK_COOKIE in lib/apk.ts.
  // Not httpOnly on purpose: client components branch on it too, and it carries no
  // secret — only "this session is running inside the APK".
  if (!isJunior && request.nextUrl.searchParams.get("src") === "apk") {
    response.cookies.set("bc_apk", "1", {
      maxAge: 60 * 60 * 24 * 400,
      sameSite: "lax",
      path: "/",
      httpOnly: false,
    });
  }

  // API responses set their own CSP when needed. The one-time Android OAuth
  // handoff page also sets a stricter, response-specific CSP nonce. Do not
  // override it with the global page nonce (which would block auto-return).
  const androidOAuthHandoff = pathname === "/auth/callback" &&
    request.nextUrl.searchParams.get("bc_app") === "1" &&
    (request.nextUrl.searchParams.has("code") || request.nextUrl.searchParams.has("error"));
  if (pathname.startsWith("/api/") || androidOAuthHandoff) {
    return response;
  }

  response.headers.set("Content-Security-Policy", isJunior ? juniorCsp(nonce) : buildCsp(nonce, pathname));

  return response;
}

export const config = {
  runtime: "nodejs",
  matcher: [
    { source: "/:path*", has: [{ type: "host", value: "junior\\.bahasacerdas\\.com" }] },
    { source: "/:path*", has: [{ type: "host", value: "junior\\.localhost" }] },
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
