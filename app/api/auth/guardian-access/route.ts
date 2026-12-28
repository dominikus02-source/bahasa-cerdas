import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createLoginClient } from "@/lib/supabase/server-login";
import { rateLimitRoute } from "@/lib/rate-limit";
import { getForwardedIp } from "@/lib/security";
import { resolvePublicAuthOrigin } from "@/lib/auth/public-origin";

const headers = { "Cache-Control": "private, no-store" };
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
const input = z.object({ email: z.string().trim().email().max(254).transform(v => v.toLowerCase()) }).strict();

// Only a guardian explicitly requesting a link initiates an email. GoTrue
// verifies email control and owns token expiration/single use. This route
// never creates an application User, links a child or grants consent.
export async function POST(req: Request) {
  const origin = resolvePublicAuthOrigin({
    requestUrl: new URL(req.url),
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    isProduction: process.env.NODE_ENV === "production",
  });
  if (req.headers.get("origin") !== origin || !req.headers.get("content-type")?.startsWith("application/json")) {
    return response({ error: "Permintaan tidak valid. Buka halaman wali terlebih dahulu." }, 403);
  }
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return response({ error: "Masukkan alamat email yang benar." }, 400);
  const email = parsed.data.email;
  const ipLimit = await rateLimitRoute(req, { identifier: "guardian-access-ip", subject: getForwardedIp(req.headers) || "unknown", maxRequests: 12, windowSeconds: 900 });
  if (ipLimit) return ipLimit;
  const subject = createHash("sha256").update(email).digest("hex");
  const emailLimit = await rateLimitRoute(req, { identifier: "guardian-access-email", subject, maxRequests: 3, windowSeconds: 900 });
  if (emailLimit) return emailLimit;
  try {
    const supabase = await createLoginClient();
    const callback = new URL("/auth/callback", origin);
    callback.searchParams.set("guardian", "1");
    callback.searchParams.set("next", "/auth/guardian-consent");
    const { error } = await supabase.auth.signInWithOtp({
      email, options: { shouldCreateUser: true, emailRedirectTo: callback.href },
    });
    if (error) {
      // Never reveal whether an email has an existing account or its role.
      if (error.status === 429) return response({ error: "Terlalu banyak permintaan. Tunggu sebentar sebelum mencoba lagi." }, 429);
      return response({ error: "Tautan belum dapat dikirim. Coba lagi nanti." }, 503);
    }
    return response({ message: "Periksa email Anda, termasuk folder Spam. Buka tautan di browser yang sama untuk melanjutkan persetujuan wali." }, 202);
  } catch {
    return response({ error: "Tautan belum dapat dikirim. Coba lagi nanti." }, 503);
  }
}
