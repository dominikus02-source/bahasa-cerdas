import "server-only";
import { aksesPilot } from "./pilot-access";
import { kodeBukuPilotAktif } from "./pilot-store";
import { bukuBisaDibacaPilot, peranBacaPilot } from "./guru-rak";

/** Uses the real application session, MFA, and the existing staging allowlist. */
export async function pemirsaBukuPilot() {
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
