import "server-only";
import { getUser } from "@/lib/supabase/server";
import { aksesPilot } from "./pilot-access";
import { kodeBukuPilotAktif } from "./pilot-store";
import { bukuBisaDibacaPilot, daftarRilisFounder, peranBacaFounderRilis, peranBacaPilot } from "./guru-rak";

/** Uses the real application session, MFA, and the existing staging allowlist. */
export async function pemirsaBukuPilot() {
  if (process.env.BC_BUKU_SERIAL_PILOT !== "staging-only") {
    const rilis = daftarRilisFounder(process.env.BC_BUKU_FOUNDER_READONLY, process.env.BC_BUKU_FOUNDER_EDITIONS);
    if (!rilis.length) return null;
    const aktor = peranBacaFounderRilis(await getUser(), rilis);
    return aktor ? { aktor, kodeAktif: async () => [] as string[] } : null;
  }
  const user = await aksesPilot();
  const aktor = peranBacaPilot(user);
  if (!user || !aktor) return null;
  return {
    aktor,
    // Founder read access creates no redemption, subscription, or role.
    kodeAktif: async () => aktor.isFounder ? [] : kodeBukuPilotAktif(user.id),
  };
}

export async function aksesEdisiBukuGuru(kode: string) {
  const pemirsa = await pemirsaBukuPilot();
  if (!pemirsa) return null;
  return bukuBisaDibacaPilot(pemirsa.aktor, await pemirsa.kodeAktif(), kode);
}
