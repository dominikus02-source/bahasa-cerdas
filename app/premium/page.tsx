import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { loginUrlWithNext } from "@/lib/auth/login-next";
import { premiumPathForRole } from "@/lib/premium/jalur";

// Bergantung pada sesi, jadi selalu dirender saat permintaan.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Premium — BahasaCerdas",
  robots: { index: false, follow: false },
};

/**
 * /premium hanya pengarah. Sudah masuk: ke halaman Premium perannya.
 * Belum masuk: ke /login?next=/premium, lalu pengarah ini jalan lagi.
 * Tidak ada halaman harga publik; tiap peran punya halaman Premium sendiri.
 */
export default async function PremiumPage() {
  const user = await getUser();
  if (!user) redirect(loginUrlWithNext("/premium"));
  redirect(premiumPathForRole(user.role, user.isFounder));
}
