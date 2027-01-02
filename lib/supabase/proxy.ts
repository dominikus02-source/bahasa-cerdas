import { loginUrlWithNext } from "@/lib/auth/login-next";
import { juniorHost, juniorSessionOptions, isJuniorSessionCookie, juniorOrigin, JUNIOR_LOGIN } from "@/lib/arena-junior/domain";
import { GUEST_LEARNING_PATH } from "@/lib/auth/guest-learning";
import { db } from "@/lib/db";
import { needsFounderTotp } from "@/lib/auth/founder-mfa";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit, getClientIdentity, rateLimitResponse, getForwardedIp, type RateLimitScope } from "@/lib/security";
import { isValidSupabaseUrl } from "@/lib/supabase/url-guard";

// User-session auth client. Middleware verifies/refreshes user sessions and
// therefore must use the publishable/anon key, never the elevated secret key.
const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";

/**
 * Mendeteksi apakah auth error bersifat transient akibat concurrent
 * refresh-token rotation (race condition), bukan session yang benar-benar
 * invalid. Dalam kasus ini, cookie TIDAK boleh dihapus karena request
 * lain mungkin sudah berhasil me-refresh session.
 */
function isTransientRefreshError(message: string | null): boolean {
  if (!message) return false;
  const m = message.toLowerCase();
  return (
    m.includes("refresh token") && (
      m.includes("already used") ||
      m.includes("not found") ||
      m.includes("expired")
    )
  ) || m.includes("request rate limit");
}

// Routes that NEVER need getUser() in middleware — public pages or SSG
const publicPaths = [
  "/", "/login", "/arena/login", "/auth/arena-login", "/auth/callback", "/register", "/confirm",
  // Main Bersama: siswa (guest, PIN-gated) & proyektor (read-only) —
  // auth student = credential per-sesi, bukan sesi Supabase.
  "/main-bersama",
  "/verify-email", "/onboarding", "/tentang", "/fitur",
  "/marketplace", "/artikel", "/video-belajar", "/kamus", "/loker", "/komunitas", "/ai-bc", "/profile/",
  "/kebijakan-privasi", "/syarat-ketentuan", "/hapus-akun",
  // Profil perusahaan statis (public/company-profile/index.html). Bukan route
  // Next; rewrite di next.config menyajikan HTML-nya. Harus publik agar
  // pengunjung tanpa sesi tidak diarahkan ke /login.
  "/company-profile",
  "/faq", "/cart", "/checkout", "/orders", "/payment", "/reset-password",
  // Pengarah ke halaman Premium peran (tanpa halaman harga publik). Server memeriksa sesi sendiri.
  "/premium",
  // Pendaftaran webinar publik. Mutasi tetap divalidasi di route handler.
  "/webinar",
  // Parents install the APK before anyone has an account — gating this behind
  // login would put the download on the far side of the thing it unlocks.
  "/unduh",
  // Katalog aplikasi mandiri (JUMPA dulu). Publik agar orang tua/guru bisa
  // memasang aplikasi sebelum masuk.
  "/aplikasi",
  // Demo Android (Appetize) — publik, tidak perlu login.
  "/android-demo",
  "/robots.txt", "/sitemap.xml", "/manifest.webmanifest", "/opengraph-image",
  // Fixture QA visual lokal: hanya dev dengan BC_QA_FIXTURE=1. Di produksi
  // jalur ini tidak publik dan halamannya tidak dikompilasi (pageExtensions).
  ...(process.env.BC_QA_FIXTURE === "1" && process.env.NODE_ENV !== "production" ? ["/qa-fixture"] : []),
  ...(process.env.BC_UI_PREVIEW === "1" ? ["/pratinjau/jalur-l1"] : []),
];

// Routes that handle their own auth — skip middleware getUser() to avoid rate limit
// /t/ handles auth in Server Component so ?next= parameter is preserved through login redirect
// /jumpa/ (ruang video) menggerbangi sendiri di Server Component dengan ?next= agar
// tautan undangan kembali ke ruang yang sama setelah login.
// /umum (dasbor UMUM) menggerbangi sendiri per halaman lewat requireUmumPage()
// dengan ?next= agar pengunjung kembali ke dasbornya setelah login;
// /umum/aku-sastrawan hanya meneruskan ke /aku-sastrawan (yang mewajibkan login).
const selfAuthPaths = ["/api/", "/arena/", "/guru/", "/admin/", "/murid/", "/game/", "/auth/", "/kompetisi/", "/junior/", "/t/", "/jumpa/", "/umum"];

// Dashboard routes that require onboarding
const dashboardPaths = ["/guru/", "/admin/", "/murid/"];

export async function updateSession(request: NextRequest, nonce?: string) {
  const { pathname, search } = request.nextUrl;
  const host = request.headers.get("host") || "";
  const isJunior = juniorHost(host);

  // Carry the CSP nonce to the downstream render via a request header so Next.js
  // applies it to its own scripts. Cloned so we don't mutate the original.
  const requestHeaders = new Headers(request.headers);
  if (nonce) requestHeaders.set("x-nonce", nonce);
  // Server layouts cannot read the current path. app/arena/layout.tsx needs it to
  // recognise its own login route and skip the auth gate there — without this the
  // gate would redirect the login page to itself, forever.
  requestHeaders.set("x-pathname", pathname);
  const nextWithNonce = () => NextResponse.next({ request: { headers: requestHeaders } });

  // Redirect non-primary domains to www.bahasacerdas.com for SEO consistency.
  // Loopback is allowed so VPS/container health probes can hit Next.js directly
  // without being redirected to the public production hostname.
  const isLoopbackHost =
    /^127\.0\.0\.1(?::\d+)?$/.test(host) ||
    /^\[::1\](?::\d+)?$/.test(host);

  // JUMPA Fase 2: LiveKit memanggil webhook lewat jaringan internal Docker
  // (http://web:3000) — Host bukan domain publik. Endpoint ini diautentikasi
  // tanda tangan LiveKit (WebhookReceiver), jadi aman dikecualikan dari
  // redirect domain.
  const isJumpaWebhook = pathname === "/api/jumpa/webhook";

  if (
    host &&
    !isLoopbackHost &&
    !isJumpaWebhook &&
    !isJunior &&
    !host.includes("bahasacerdas.com") &&
    !host.includes("localhost") &&
    !host.includes("vercel.app")
  ) {
    const url = new URL(`https://www.bahasacerdas.com${pathname}${search}`);
    return NextResponse.redirect(url, { status: 301 });
  }

  // Rate limiting. Two tiers: a wide per-IP backstop against a runaway client,
  // then the real limit keyed per session so students sharing a school NAT get
  // their own budget instead of splitting one.
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const isAuthPath = pathname.startsWith("/api/auth/") || (isJunior && pathname === "/api/junior-domain/logout");
  const scope: RateLimitScope = isAuthPath ? "auth" : "api";

  const burst = await checkRateLimit(ip, "ipBurst");
  if (!burst.allowed) return rateLimitResponse("ipBurst");

  // Anonymous traffic (every student sitting on the login screen) has no session
  // to key on, so it is governed by the per-IP backstop above and nothing else.
  // Giving it the per-session `api` budget would collapse the key back to the
  // bare IP and split one budget across the whole room — the original bug.
  const identity = getClientIdentity(request);
  let limit = { allowed: true, remaining: burst.remaining, resetAt: burst.resetAt };
  if (isAuthPath) limit = await checkRateLimit(ip, "auth");
  else if (identity.identified) limit = await checkRateLimit(identity.key, "api");
  if (!limit.allowed) return rateLimitResponse(scope);

  const isPublic = (isJunior && pathname === JUNIOR_LOGIN) || pathname === GUEST_LEARNING_PATH || publicPaths.some((p) => pathname === p || pathname.startsWith(p + "/"));

  // Login pages are public. IMPORTANT: do not clear Supabase cookies here.
  // A browser may already be completing a refresh or a login request in
  // parallel. Clearing cookies at the page boundary can destroy a session that
  // another request has just established, turning a recoverable race into a
  // real logout. Stale cookies are harmless because the successful login route
  // overwrites them through the SSR cookie adapter.
  if (pathname === "/login" || pathname === "/arena/login" || pathname === "/auth/arena-login") {
    const response = nextWithNonce();
    response.headers.set("X-RateLimit-Remaining", String(limit.remaining));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  // Guru onboarding is a client-owned auth boundary. It must be renderable
  // even when Supabase Auth/JWKS is temporarily slow: the page itself reads
  // /api/user/me, which has a bounded verification timeout and a terminal
  // retry state. Do NOT make the onboarding document depend on a second
  // getClaims() round-trip in Proxy + GuruLayout before the client can render.
  // This is safe because the onboarding page contains no protected data and
  // every mutation/data endpoint remains independently authenticated.
  if (pathname === "/guru/onboarding") {
    const response = nextWithNonce();
    response.headers.set("X-RateLimit-Remaining", String(limit.remaining));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  const isSelfAuth = pathname === "/junior" || selfAuthPaths.some((p) => pathname.startsWith(p)) || (isJunior && (pathname.startsWith("/junior-website/") || pathname === "/nalar"));
  const punyaCookieSesi = request.cookies
    .getAll()
    .some((c) => isJunior ? isJuniorSessionCookie(c.name, host) : c.name.startsWith("sb-") || c.name.startsWith("supabase-"));

  // Public/anonymous requests do not need an auth check. Authenticated
  // self-auth routes still pass through this Proxy so that Proxy remains the
  // single server-side owner responsible for refreshing an expiring cookie
  // session before the route handler/page reads it.
  //
  // This is intentionally different from the old "selfAuth bypass": that
  // bypass let many concurrent API/dashboard requests call getClaims()
  // independently near token expiry and could recreate the refresh race.
  const founderApi = pathname.startsWith("/api/") && !isAuthPath && punyaCookieSesi;
  if ((!founderApi && isPublic) || isAuthPath || (isSelfAuth && !punyaCookieSesi)) {
    const response = nextWithNonce();
    response.headers.set("X-RateLimit-Remaining", String(limit.remaining));
    return response;
  }

  if (!founderApi && pathname.includes(".")) {
    return nextWithNonce();
  }

  let supabaseResponse = nextWithNonce();

  // Local dev runs with masked placeholder env (opencode secret masking writes
  // literal `[SENSITIVE]` into .env.local). createServerClient throws
  // synchronously on such values, which otherwise turns every non-public page
  // into a 500. When the URL is unusable, skip the auth gate: no session can be
  // verified, so pass the request through and let page-level guards redirect at
  // the application layer instead.
  if (!isValidSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL)) {
    return supabaseResponse;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: juniorSessionOptions(host),
      global: {
        headers: (() => {
          const ip = getForwardedIp(request.headers);
          return ip ? { "sb-forwarded-for": ip } : {};
        })(),
      },
      cookies: {
        getAll() {
          return request.cookies.getAll().filter(c => !isJunior || isJuniorSessionCookie(c.name, host));
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          const domain = !isJunior && host.includes("bahasacerdas.com") ? ".bahasacerdas.com" : undefined;
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = nextWithNonce();
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, { ...options, domain })
          );
        },
      },
    }
  );

  // Proxy is the single server-side auth refresh owner.
  // Use getClaims() here so downstream Server Components and route handlers
  // consume the refreshed cookie instead of racing to refresh it themselves.
  // Arena is also shipped as an Android APK whose scope is /arena. Sending an
  // unauthenticated visitor there to the shared /login would drop them out of the
  // app into a browser tab on the very first launch, so arena traffic gets the
  // arena-flavoured login instead. Same screen, reachable without leaving scope.
  const loginPath = isJunior ? JUNIOR_LOGIN : pathname.startsWith("/arena") ? "/arena/login" : "/login";

  // `/arena` adalah URL yang dibuka APK saat diluncurkan — satu-satunya jalur
  // Arena yang sampai ke pemeriksaan auth jaringan di bawah, karena semua
  // `/arena/...` lainnya sudah tersaring sebagai selfAuth di atas.
  //
  // Cold start ponsel adalah saat jaringan paling belum siap, jadi justru di
  // sinilah panggilan ke server Auth paling sering gagal. Perlakuan lama —
  // buang cookie lalu lempar ke login — mengubah gangguan sedetik menjadi
  // logout permanen: murid menutup APK, membukanya lagi, dan harus mengetik
  // sandi dari awal.
  //
  // Untuk path ini saja, kegagalan MENGHUBUNGI Auth dibiarkan lewat tanpa
  // menyentuh cookie. Itu aman karena app/arena/layout.tsx tetap menggerbangi
  // halamannya, memakai getClaims() yang memverifikasi JWT secara LOKAL dan
  // tidak butuh jaringan. Kalau sesinya memang sudah tidak sah, layout yang
  // mengarahkannya ke /arena/login — tidak ada celah yang terbuka.
  //
  // Sengaja TIDAK diberlakukan untuk path lain: mereka tidak punya gerbang
  // tingkat halaman, dan membiarkannya lewat berarti membuka halaman tanpa auth.
  // Jawaban PASTI "tidak ada sesi" (cabang !user di bawah) tetap membuang cookie
  // seperti semula — itu pemutus loop-nya, dan mencabutnya pernah mematikan
  // login total (lihat riwayat c2cff46).
  // Syarat kedua WAJIB: hanya permintaan yang benar-benar MEMBAWA cookie sesi
  // yang berhak diberi keringanan ini. Tanpa syarat itu, supabase-js membalas
  // AuthSessionMissingError untuk pengunjung anonim — sebuah jawaban PASTI
  // "tidak ada sesi" — dan kode ini akan salah membacanya sebagai "Auth tak
  // terjangkau", lalu membiarkan siapa pun lewat tanpa login. Terpergok di
  // preview: /arena membalas 200 untuk permintaan tanpa cookie, bukan 307.
  const gerbangDiLayout = pathname === "/arena" && punyaCookieSesi;

  let claims: Record<string, any> | null = null;
  let authErrorMessage: string | null = null;

  try {
    // Proxy is the single server-side auth refresh/verification owner.
    // getClaims() verifies the JWT without forcing a user-info network call.
    const result = await supabase.auth.getClaims();
    claims = (result.data?.claims as Record<string, any> | undefined) ?? null;

    if (result.error) {
      authErrorMessage = result.error.message || String(result.error);
    }

    if (founderApi && (result.error || !claims?.sub)) {
      return NextResponse.json({ error: "Sesi belum terverifikasi." }, { status: 401 });
    }

    if (!claims?.sub) {
      if (isTransientRefreshError(authErrorMessage) && punyaCookieSesi) {
        console.warn("AUTH_REFRESH_RACE_DETECTED", {
          route: pathname,
          method: request.method,
          error: authErrorMessage,
        });
        return supabaseResponse;
      }

      // Bawa jalur asal (aman, same-origin) agar kembali setelah masuk.
      const kembali = request.method === "GET" && !pathname.startsWith("/api/") ? pathname + request.nextUrl.search : null;
      const response = NextResponse.redirect(new URL(isJunior ? JUNIOR_LOGIN : loginUrlWithNext(kembali, loginPath), isJunior ? juniorOrigin(host)! : request.url));
      request.cookies.getAll()
        .filter((c) => isJunior ? isJuniorSessionCookie(c.name, host) : c.name.startsWith("sb-") || c.name.startsWith("supabase-"))
        .forEach((c) => response.cookies.set(c.name, "", { maxAge: 0, path: "/", ...(isJunior ? { secure: juniorSessionOptions(host)?.secure, sameSite: "lax" as const } : {}) }));
      return response;
    }
  } catch (e: any) {
    authErrorMessage = e?.message || String(e);

    if (founderApi) return NextResponse.json({ error: "Verifikasi sesi belum tersedia." }, { status: 503 });
    if (gerbangDiLayout || (isTransientRefreshError(authErrorMessage) && punyaCookieSesi)) {
      console.warn("AUTH_AUTHORITY_UNAVAILABLE_SESSION_PRESERVED", {
        route: pathname,
        method: request.method,
        error: authErrorMessage,
      });
      return supabaseResponse;
    }

    const buku = request.method === "GET" && (pathname === "/b" || pathname.startsWith("/b/")) ? pathname + request.nextUrl.search : null;
    const response = NextResponse.redirect(new URL(isJunior ? JUNIOR_LOGIN : buku ? loginUrlWithNext(buku, loginPath) : loginPath, isJunior ? juniorOrigin(host)! : request.url));
    request.cookies.getAll()
      .filter((c) => isJunior ? isJuniorSessionCookie(c.name, host) : c.name.startsWith("sb-") || c.name.startsWith("supabase-"))
      .forEach((c) => response.cookies.set(c.name, "", { maxAge: 0, path: "/", ...(isJunior ? { secure: juniorSessionOptions(host)?.secure, sameSite: "lax" as const } : {}) }));
    return response;
  }

  // Some legacy routes resolve the Supabase user themselves. Apply the same
  // database-backed policy before dispatching those authenticated requests.
  if (founderApi) {
    const user = await db.user.findUnique({
      where: { supabaseId: claims.sub },
      select: { isFounder: true, email: true },
    });
    if (user && needsFounderTotp(user, claims)) {
      const response = NextResponse.json({ code: "FOUNDER_MFA_REQUIRED", error: "Verifikasi dua langkah diperlukan." }, { status: 403 });
      for (const cookie of supabaseResponse.cookies.getAll()) response.cookies.set(cookie);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  }

  // Email confirmation is handled by the login/auth flows and page-level
  // guards. The JWT claims establish identity here; they do not carry the
  // complete Supabase Auth user record, so Proxy must not manufacture an
  // email-confirmation check from incomplete claims.



  supabaseResponse.headers.set("X-RateLimit-Remaining", String(limit.remaining));
  // Never let a response that may carry refreshed auth cookies be cached.
  supabaseResponse.headers.set("Cache-Control", "private, no-store");
  return supabaseResponse;
}
