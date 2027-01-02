import "server-only";

import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { UMUM_GAME_IDS } from "@/lib/auth/roles";
import { GAME_REGISTRY } from "@/lib/arena/game-registry";
import { curationActive, resolveAudienceLane } from "@/lib/arena/audience-policy";
import type { PolicyGates, SchoolEnrollment, TrustedActor } from "@/lib/arena/audience-policy";
import { regularEntryPlan } from "@/lib/arena/regular-audience-entry";

type SessionUser = NonNullable<Awaited<ReturnType<typeof getUser>>>;

/**
 * Deliberately default OFF. Do not set these env flags until the authoritative
 * current-term/class/consent workflow, Student Junior host, API/room gates and
 * all launch QA are approved. The current schema lacks those fields.
 */
export function currentArenaAudienceGates(): PolicyGates {
  return {
    audienceCurationEnabled: process.env.ARENA_AUDIENCE_CURATION_ENABLED === "true",
    juniorReleaseReady: process.env.ARENA_JUNIOR_RELEASE_READY === "true",
    // No student NALAR host / approved lanes or Junior BK student mode exist.
    juniorBermainStudentReady: false,
    nalarStudentHostReady: false,
    nalarApprovedStudentGrades: [],
  };
}

/**
 * FAIL CLOSED: Group.grade/tahunAjaran/isActive and a membership do NOT prove
 * a designated active class, term, or guardian consent. That read model has
 * not been implemented. Never infer it or accept it from a URL/body/cookie.
 * A future reviewed server resolver replaces this function, not the policy.
 */
async function designatedEnrollment(_userId: string): Promise<SchoolEnrollment | undefined> {
  return undefined;
}

async function actorFromSession(user: SessionUser | null): Promise<TrustedActor | null> {
  if (!user) return null;
  const role = user.role;
  const isFounder = user.isFounder === true;
  return {
    role, isFounder,
    school: role === "MURID" && !isFounder ? await designatedEnrollment(user.id) : undefined,
  };
}

export async function serverRegularLane(user: SessionUser, gates = currentArenaAudienceGates()) {
  if (!curationActive(gates)) return { lane: "legacy" } as const;
  return resolveAudienceLane(await actorFromSession(user), gates);
}

/** Auth + audience on every direct game PAGE; existing gameplay guards remain. */
export async function enforceRegularGamePage(gameId: string, knownUser?: SessionUser) {
  const gates = currentArenaAudienceGates();
  if (!curationActive(gates)) return; // no extra DB/session read on existing paths
  const user = knownUser ?? await getUser();
  const plan = regularEntryPlan(await actorFromSession(user), gates, { gameId, umumAllowlistedGameIds: UMUM_GAME_IDS });
  if (plan.kind === "redirect") redirect(plan.to);
}

/** Allowed IDs serializable for discovery. undefined retains previous exact catalog. */
export async function regularCatalogFor(user: SessionUser): Promise<string[] | undefined> {
  const gates = currentArenaAudienceGates();
  if (!curationActive(gates)) return undefined;
  const plan = regularEntryPlan(await actorFromSession(user), gates, {
    registryIds: GAME_REGISTRY.map((game) => game.id),
    umumAllowlistedGameIds: UMUM_GAME_IDS,
  });
  if (plan.kind === "redirect") redirect(plan.to);
  if (plan.kind === "catalog") return plan.allowedGameIds;
  return undefined;
}
