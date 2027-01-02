/** Pure routing plan used by both the server hub and each direct game page. */
import { canonicalAudienceGameId, curationActive, decideGameAudience, resolveAudienceLane } from "./audience-policy";
import type { AudienceLane, PolicyGates, TrustedActor } from "./audience-policy";

export const ARENA_SAFE_VERIFICATION_PATH = "/arena/verifikasi-kelas";
export const ARENA_GAME_HUB_PATH = "/arena/game";
export type RegularEntryPlan =
  | { kind: "existing" }
  | { kind: "redirect"; to: typeof ARENA_SAFE_VERIFICATION_PATH | typeof ARENA_GAME_HUB_PATH | "/arena/login" | "/umum" }
  | { kind: "catalog"; allowedGameIds: string[] };

/**
 * "existing" never grants access: it preserves role-specific auth, publication,
 * Premium, and old gameplay checks. For flag-off this routine is a total no-op.
 * A request cannot supply actor, trusted enrollment or gates from its URL.
 */
export function regularEntryPlan(
  actor: TrustedActor | null,
  gates: PolicyGates,
  options: { gameId?: string; registryIds?: readonly string[]; umumAllowlistedGameIds?: readonly string[] } = {},
): RegularEntryPlan {
  if (!curationActive(gates)) return { kind: "existing" };
  if (!actor) return { kind: "redirect", to: "/arena/login" };
  // Existing founder/GURU review and other role-specific handling remain
  // independent; no additional permissions or writes conferred.
  if (actor.isFounder || actor.role === "GURU") return { kind: "existing" };
  if (actor.role === "UMUM") {
    const id = options.gameId && canonicalAudienceGameId(options.gameId);
    if (options.gameId && (!id || !options.umumAllowlistedGameIds?.includes(id))) return { kind: "redirect", to: "/umum" };
    return { kind: "existing" }; // existing UMUM role gate/catalog still apply
  }
  if (actor.role !== "MURID") return { kind: "redirect", to: ARENA_SAFE_VERIFICATION_PATH }; // dashboard role gate remains
  const lane = resolveAudienceLane(actor, gates);
  if (lane.lane !== "regular") return { kind: "redirect", to: ARENA_SAFE_VERIFICATION_PATH };
  if (options.gameId) {
    return decideGameAudience(options.gameId, lane, "regular", gates).kind === "eligible"
      ? { kind: "existing" }
      : { kind: "redirect", to: ARENA_GAME_HUB_PATH };
  }
  const allowedGameIds = (options.registryIds ?? []).filter((id) => decideGameAudience(id, lane, "regular", gates).kind === "eligible");
  return { kind: "catalog", allowedGameIds };
}

/** Any non-regular student lane needs a safe in-scope route rather than a regular shell. */
export function needsSafeRegularShell(lane: AudienceLane): boolean {
  return lane.lane === "junior" || lane.lane === "guided" || lane.lane === "verification";
}

/** Preserve the old home enrollment helper only with migration OFF. */
export function shouldRouteLegacyJuniorHome(actor: Pick<TrustedActor, "role">, gates: PolicyGates): boolean {
  return actor.role === "MURID" && !curationActive(gates);
}
