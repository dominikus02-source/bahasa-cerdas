import { getUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { bacaDariLingkungan } from "./berkas";
import { keResponse, tanganiRekan, type Aksi } from "./http";
import { tokoPrisma } from "./prisma-toko";

function pengalihan(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "digest" in error && String((error as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT"));
}

/** Identitas hanya dari getUser(). Klien tidak mengirim peran. */
export async function layani(aksi: Aksi, req: Request): Promise<Response> {
  try {
    const user = await getUser();
    let tubuh: unknown;
    if (req.method !== "GET" && req.method !== "HEAD") tubuh = await req.json().catch(() => null);
    const hasil = await tanganiRekan(aksi, {
      url: new URL(req.url),
      tubuh,
      pengguna: user
        ? { id: user.id, email: user.email, fullName: user.fullName, role: user.role, isFounder: user.isFounder === true }
        : null,
      toko: tokoPrisma(db),
      baca: bacaDariLingkungan,
    });
    return keResponse(hasil);
  } catch (error) {
    if (pengalihan(error)) throw error;
    console.error("REKAN_GAGAL", error instanceof Error ? error.name : "galat");
    return keResponse({ jenis: "json", status: 503, tubuh: { pesan: "Layanan rekan belum siap." } });
  }
}
