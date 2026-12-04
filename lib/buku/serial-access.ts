import { NextResponse } from "next/server";
import { isSuperFounder } from "@/lib/auth/super-founder";
import { getUser } from "@/lib/supabase/server";
import { resolvePublicAuthOrigin } from "@/lib/auth/public-origin";
import { serialKey } from "./serial-batch";

export const serialNoStore = { "Cache-Control": "private, no-store, max-age=0" };
export const serialJson = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: serialNoStore });

export async function aksesSerial(request?: Request) {
  const user = await getUser();
  if (!user || !isSuperFounder(user)) return { error: serialJson({ error: "Akses dibatasi." }, 403) } as const;
  const key = serialKey(process.env.BC_BUKU_SERIAL_KEY_HEX);
  if (!key) return { error: serialJson({ error: "Generator belum diaktifkan." }, 503) } as const;
  if (request?.method === "POST") {
    const origin = resolvePublicAuthOrigin({ requestUrl: new URL(request.url), siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
      isProduction: process.env.NODE_ENV === "production" });
    if (request.headers.get("origin") !== origin || request.headers.get("x-bc-serial-action") !== "konfirmasi") {
      return { error: serialJson({ error: "Konfirmasi dari panel diperlukan." }, 403) } as const;
    }
  }
  return { actor: user.id, key } as const;
}
