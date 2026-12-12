import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { E2E_SESSION_COOKIE, e2eEmailDiizinkan, e2eLocalEnabled, signE2eSession } from "@/lib/auth/e2e-local";

/** Masuk uji lokal. 404 di luar localhost + E2E_LOCAL_AUTH. */
export async function POST(req: NextRequest) {
  if (!e2eLocalEnabled()) {
    return NextResponse.json({ error: "Tidak ditemukan." }, { status: 404 });
  }
  const body = (await req.json().catch(() => null)) as { email?: string; password?: string } | null;
  const email = body?.email?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";
  const sandi = process.env.E2E_LOCAL_PASSWORD ?? "";
  if (!e2eEmailDiizinkan(email) || !sandi || password !== sandi) {
    return NextResponse.json({ error: "Email atau kata sandi salah." }, { status: 401 });
  }
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.supabaseId.startsWith("e2e-local-")) {
    return NextResponse.json({ error: "Email atau kata sandi salah." }, { status: 401 });
  }
  const res = NextResponse.json({
    ok: true,
    user: { role: user.role, isFounder: user.isFounder },
  });
  res.cookies.set(E2E_SESSION_COOKIE, signE2eSession(user.supabaseId), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: false,
  });
  return res;
}
