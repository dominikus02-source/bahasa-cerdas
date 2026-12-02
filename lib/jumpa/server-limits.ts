import { PREMIUM_SEATS } from "./capacity";
/** Runtime server only: apply the operational ceiling after resolving the plan. */
import { limitsFor, type JumpaTier } from "./tiers";
import { JUMPA_TRIAL } from "./trial-policy";
export function parseParticipantLimit(raw: string | undefined): number {
  if (!raw?.trim()) return JUMPA_TRIAL.maxParticipants;
  if (!/^\d+$/.test(raw) || Number(raw) < 2 || Number(raw) > 500) {
    throw new Error("Batas peserta harus bilangan bulat 2–500.");
  }
  return Number(raw);
}
export function jumpaRoomLimits(tier: JumpaTier = "FREE") {
  const plan = limitsFor(tier, "GURU");
  const operational = parseParticipantLimit(process.env.JUMPA_MAX_PARTICIPANTS);
  const ceiling = process.env.JUMPA_PREMIUM_50_ENABLED === "true" ? PREMIUM_SEATS : JUMPA_TRIAL.maxParticipants;
  return { maxParticipants: Math.min(plan.maxParticipants, operational, ceiling), maxDurationMin: plan.maxDurationMin };
}
