import { db } from "@/lib/db";
import { ageGateSatisfied } from "@/lib/roblox/age-gate";
import { robloxAgeGate } from "@/lib/roblox/config";

export type RobloxPlayAccess = {
  allowed: boolean;
  minAge: number;
};

/** Gerbang usia banner. Tanpa tanggal lahir: izin = konfirmasi batas yang berlaku. */
export async function getRobloxPlayAccess(userId: string): Promise<RobloxPlayAccess> {
  const gate = robloxAgeGate();
  if (!gate.enabled || gate.minAge <= 0) return { allowed: true, minAge: 0 };
  try {
    const row = await db.robloxAgeAttestation.findUnique({
      where: { userId },
      select: { confirmedMinAge: true },
    });
    return { allowed: ageGateSatisfied(row?.confirmedMinAge, gate), minAge: gate.minAge };
  } catch {
    return { allowed: false, minAge: gate.minAge };
  }
}
