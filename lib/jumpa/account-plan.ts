/**
 * Paket akun untuk tampilan JUMPA. Sumbernya langganan yang sudah ada
 * (resolvePlan + tierForRoomKind). Tidak ada paket baru.
 */
import { db } from "@/lib/db";
import { resolvePlan, type PlanCode } from "@/lib/premium-economy/plans";
import { tierForRoomKind } from "./entitlement";
import type { JumpaTier } from "./tiers";

export interface JumpaAccountPlan {
  jumpaTier: JumpaTier;
  jumpaTierLabel: "Free" | "Premium";
  plan: PlanCode;
  /** ISO. null bila Free, Founder, atau tanggal tidak tercatat. */
  planExpiresAt: string | null;
  planTrial: boolean;
}

function future(value: Date | null | undefined, now: Date): Date | null {
  if (!value) return null;
  return value.getTime() > now.getTime() ? value : null;
}

export async function loadJumpaAccountPlan(userId: string, now = new Date()): Promise<JumpaAccountPlan> {
  const resolved = await resolvePlan(userId);
  const tier = tierForRoomKind(resolved.plan, "GURU");
  let expires = resolved.subscriptionEndsAt;
  if (!expires && resolved.plan !== "FREE" && resolved.plan !== "FOUNDER") {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { premiumUntil: true, trialEndsAt: true },
    });
    expires = future(user?.premiumUntil ?? null, now) ?? future(user?.trialEndsAt ?? null, now);
  }
  return {
    jumpaTier: tier,
    jumpaTierLabel: tier === "PREMIUM" ? "Premium" : "Free",
    plan: resolved.plan,
    planExpiresAt: expires ? expires.toISOString() : null,
    planTrial: resolved.subscriptionStatus === "TRIALING",
  };
}
