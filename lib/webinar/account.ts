import { createClient } from "@supabase/supabase-js";
import { createClient as createSessionClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { isValidSupabaseUrl } from "@/lib/supabase/url-guard";

export type AccountLink =
  | { ok: true; userId: string; created: boolean }
  | { ok: false; code: "LOGIN_REQUIRED" | "ACCOUNT_REQUIRED" | "EMAIL_MISMATCH" | "PASSWORD_INVALID" | "UNAVAILABLE"; message: string };

const LOGIN_MSG = "Email ini sudah punya akun. Masuk dulu, lalu lanjutkan pembayaran.";
const PASSWORD_MSG = "Buat kata sandi minimal 8 karakter untuk akun BahasaCerdas. Premium aktif di akun ini.";

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!isValidSupabaseUrl(url) || !key) return null;
  return createClient(url!, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function alreadyExists(error: { message?: string; code?: string; status?: number } | null): boolean {
  const message = (error?.message || "").toLowerCase();
  const code = String(error?.code || "").toLowerCase();
  return (
    code === "email_exists" ||
    code === "user_already_exists" ||
    message.includes("already") ||
    message.includes("email_exists")
  );
}

/**
 * Tautkan pendaftaran ke akun yang sedang masuk, atau buat akun GURU baru.
 * Tidak pernah menimpa kata sandi akun yang sudah ada.
 */
export async function linkWebinarAccount(args: {
  email: string;
  fullName: string;
  password?: string;
  session: { id: string; email: string } | null;
}): Promise<AccountLink> {
  const email = args.email.toLowerCase();
  if (args.session) {
    if (args.session.email.toLowerCase() !== email) {
      return { ok: false, code: "EMAIL_MISMATCH", message: "Gunakan email akun yang sedang masuk." };
    }
    return { ok: true, userId: args.session.id, created: false };
  }

  const existing = await db.user.findFirst({ where: { email }, select: { id: true } });
  if (existing) return { ok: false, code: "LOGIN_REQUIRED", message: LOGIN_MSG };

  if (!args.password) return { ok: false, code: "ACCOUNT_REQUIRED", message: PASSWORD_MSG };
  if (args.password.length < 8 || args.password.length > 128) {
    return { ok: false, code: "PASSWORD_INVALID", message: "Kata sandi minimal 8 karakter." };
  }

  const admin = adminClient();
  if (!admin) return { ok: false, code: "UNAVAILABLE", message: "Pendaftaran akun sedang tidak tersedia. Coba lagi nanti." };

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: args.password,
    email_confirm: true,
    user_metadata: { role: "GURU", full_name: args.fullName },
  });

  if (error || !data.user) {
    if (alreadyExists(error)) return { ok: false, code: "LOGIN_REQUIRED", message: LOGIN_MSG };
    const weak = (error?.message || "").toLowerCase().includes("password");
    if (weak) return { ok: false, code: "PASSWORD_INVALID", message: "Kata sandi belum memenuhi persyaratan." };
    console.error("[webinar] buat akun gagal", { status: error?.status });
    return { ok: false, code: "UNAVAILABLE", message: "Akun belum berhasil dibuat. Coba lagi." };
  }

  const authUserId = data.user.id;
  try {
    const user = await db.user.create({
      data: { supabaseId: authUserId, email, fullName: args.fullName, role: "GURU" },
    });
    await db.profile.create({ data: { userId: user.id } }).catch(() => {});
    try {
      const session = await createSessionClient();
      await session.auth.signInWithPassword({ email, password: args.password });
    } catch {
      // Akun sudah ada. Pembayaran tetap tertaut ke userId ini.
    }
    return { ok: true, userId: user.id, created: true };
  } catch (err) {
    await admin.auth.admin.deleteUser(authUserId, false).catch(() => {});
    const code = (err as { code?: string })?.code;
    if (code === "P2002") return { ok: false, code: "LOGIN_REQUIRED", message: LOGIN_MSG };
    console.error("[webinar] simpan akun gagal");
    return { ok: false, code: "UNAVAILABLE", message: "Akun belum berhasil dibuat. Coba lagi." };
  }
}
