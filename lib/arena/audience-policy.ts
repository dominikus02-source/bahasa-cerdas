/**
 * Proposed Arena audience policy. PURE: no DB, cookies, env reads, UI or writes.
 *
 * This is one educational audience map, not a second Game Registry. The
 * registry remains canonical for titles, art, routes, publish/plan flags.
 * Call ONLY after trusted server authentication/membership resolution.
 * "eligible" means audience eligible; never replaces route/entitlement,
 * availability, unpublished, premium, consent or verified session checks.
 *
 * Both migration gates must be true. Otherwise callers must KEEP all current
 * checks and rendering (defer-existing is NOT permission). No imports from
 * existing pages yet; this module does not alter the running application.
 */

export const GAME_AUDIENCE = {
  "bermain-kata": "junior-only",
  "nalar": "both",
  "kuis-tempur": "regular-only",
  "menara": "regular-only",
  "irama-kata": "regular-only",
  "benar-salah": "regular-only",
  "petualangan-kata": "regular-only",
  "tebak-kata": "regular-only",
  "teka-teki-silang": "regular-only",
  "susun-kata": "regular-only",
  "lari-kata": "regular-only",
  "tantang": "regular-only",
  "misi-kata": "regular-only",
  "adu-cepat": "regular-only",
  "rpg": "held",
} as const;

export type AudienceGameId = keyof typeof GAME_AUDIENCE;
export type GameAudience = (typeof GAME_AUDIENCE)[AudienceGameId];
export type SchoolGrade = "TK" | "I" | "II" | "III" | "IV" | "V" | "VI" | "VII" | "VIII" | "IX" | "X" | "XI" | "XII";
export type JuniorGrade = "TK" | "I" | "II" | "III" | "IV" | "V" | "VI";
export type ArenaSurface = "junior" | "regular" | "founder-preview" | "teacher" | "umum";
export type BKLevel = "mudah" | "sedang" | "tantangan";
export type PolicyGates = {
  audienceCurationEnabled: boolean;
  juniorReleaseReady: boolean;
  juniorBermainStudentReady?: boolean;
  nalarStudentHostReady?: boolean;
  /** Trusted server/publisher approved exact lanes; default empty. */
  nalarApprovedStudentGrades?: readonly SchoolGrade[];
  /** These are the EXISTING server preview gates, not new flags. */
  founderJuniorPreviewAllowed?: boolean;
  founderNalarPreviewAllowed?: boolean;
};
export type CurrentMembership = { classId: string; grade: string; termId: string; active: boolean };
export type SchoolEnrollment = {
  /** Must be resolved by an authoritative server-side class+term workflow. */
  verified: boolean;
  designatedClassId: string | null;
  currentTermId: string | null;
  memberships: readonly CurrentMembership[];
  /** Product release gate; never infer from account role or age. */
  guardianConsentVerified: boolean;
};
export type TrustedActor = {
  role: string;
  isFounder: boolean;
  school?: SchoolEnrollment;
};
export type AudienceLane =
  | { lane: "legacy" }
  | { lane: "regular"; grade: Exclude<SchoolGrade, JuniorGrade> }
  | { lane: "junior"; grade: Exclude<JuniorGrade, "TK"> }
  | { lane: "guided"; grade: "TK" }
  | { lane: "founder-preview" }
  | { lane: "teacher" }
  | { lane: "umum" }
  | { lane: "verification"; reason: "missing-class" | "conflicting-class" | "unknown-grade" | "guardian-consent" }
  | { lane: "denied" };
export type AudienceDecision =
  | { kind: "defer-existing"; reason: "migration-off" | "teacher-system" | "founder-regular-review" | "umum-existing" }
  | { kind: "eligible"; gameId: AudienceGameId; scope: "student" | "founder-preview" | "umum"; grade?: SchoolGrade; bermainLevel?: BKLevel }
  | { kind: "deny"; reason: "unknown-game" | "held" | "wrong-audience" | "preview-not-approved" | "student-release-not-approved" | "verification-required" | "guided-only" | "role-not-allowed" };

const JUNIOR_GRADES = new Set<SchoolGrade>(["TK", "I", "II", "III", "IV", "V", "VI"]);
const GRADES = new Set<SchoolGrade>([...JUNIOR_GRADES, "VII", "VIII", "IX", "X", "XI", "XII"]);
const NALAR_FOUNDERS_PILOT_GRADES = new Set<SchoolGrade>(["I", "II", "III", "IV"]);

/** Preserve aliases while matching ID exactly. Unregistered IDs fail closed. */
export function canonicalAudienceGameId(raw: string): AudienceGameId | null {
  const id = raw === "kata-play" ? "bermain-kata" : raw;
  return Object.hasOwn(GAME_AUDIENCE, id) ? id as AudienceGameId : null;
}

export function curationActive(gates: PolicyGates): boolean {
  return gates.audienceCurationEnabled === true && gates.juniorReleaseReady === true;
}

/** Accept canonical Group.grade only. Reject "SD", arbitrary free text and URL values. */
function schoolGrade(value: string): SchoolGrade | null {
  const grade = value.trim().toUpperCase() as SchoolGrade;
  return GRADES.has(grade) ? grade : null;
}
export function resolveAudienceLane(actor: TrustedActor | null, gates: PolicyGates): AudienceLane {
  if (!curationActive(gates)) return { lane: "legacy" };
  if (!actor) return { lane: "denied" };
  // Founder is explicit server role evidence. Does not make learner claims.
  if (actor.isFounder) return { lane: "founder-preview" };
  if (actor.role === "GURU") return { lane: "teacher" };
  if (actor.role === "UMUM") return { lane: "umum" };
  if (actor.role !== "MURID") return { lane: "denied" };

  const school = actor.school;
  if (!school?.verified || !school.currentTermId?.trim() || !school.designatedClassId?.trim()) {
    return { lane: "verification", reason: "missing-class" };
  }
  const current = school.memberships.filter((m) => m.active && m.termId === school.currentTermId);
  const designated = current.filter((m) => m.classId === school.designatedClassId);
  if (designated.length !== 1) return { lane: "verification", reason: "missing-class" };
  const grades = current.map((m) => schoolGrade(m.grade));
  if (grades.some((g) => g === null)) return { lane: "verification", reason: "unknown-grade" };
  if (new Set(grades).size !== 1) return { lane: "verification", reason: "conflicting-class" };
  const grade = schoolGrade(designated[0].grade);
  if (!grade) return { lane: "verification", reason: "unknown-grade" };
  if (JUNIOR_GRADES.has(grade)) {
    if (school.guardianConsentVerified !== true) return { lane: "verification", reason: "guardian-consent" };
    if (grade === "TK") return { lane: "guided", grade };
    return { lane: "junior", grade: grade as Exclude<JuniorGrade, "TK"> };
  }
  return { lane: "regular", grade: grade as Exclude<SchoolGrade, JuniorGrade> };
}

/** Existing Junior BK engine levels: no extra game or copy of the bank. */
export function bermainLevelFor(grade: SchoolGrade): BKLevel | null {
  if (grade === "I") return "mudah";
  if (grade === "II" || grade === "III") return "sedang";
  if (grade === "IV" || grade === "V" || grade === "VI") return "tantangan";
  return null; // PAUD/TK is guided; VII+ uses different games.
}

/**
 * One decision for discovery cards AND direct routes.
 * previewGrade is an explicit founder-only display selection, NEVER a student
 * grade. umumAllowlistedGameIds must be the EXISTING role allowlist from
 * lib/auth/roles.ts; not supplied by a request/URL.
 */
export function decideGameAudience(
  rawId: string,
  lane: AudienceLane,
  surface: ArenaSurface,
  gates: PolicyGates,
  options: { previewGrade?: SchoolGrade; umumAllowlistedGameIds?: readonly string[] } = {},
): AudienceDecision {
  if (lane.lane === "legacy" || !curationActive(gates)) return { kind: "defer-existing", reason: "migration-off" };
  const gameId = canonicalAudienceGameId(rawId);
  if (!gameId) return { kind: "deny", reason: "unknown-game" };
  if (lane.lane === "verification") return { kind: "deny", reason: "verification-required" };
  if (lane.lane === "guided") return { kind: "deny", reason: "guided-only" };
  if (lane.lane === "denied") return { kind: "deny", reason: "role-not-allowed" };

  if (surface === "teacher" && (lane.lane === "teacher" || lane.lane === "founder-preview")) {
    // Teacher's existing role-specific tools remain independent. No new access.
    return { kind: "defer-existing", reason: "teacher-system" };
  }
  // Scope-specific existing staff access is a defer, never a new student
  // eligibility or write grant. Existing RPG preview/publication gate still
  // decides held RPG. Keep founders' regular review and teachers' established
  // preview routes reachable independently of the Junior preview.
  if (surface === "regular" && lane.lane === "founder-preview") return { kind: "defer-existing", reason: "founder-regular-review" };
  if (surface === "regular" && lane.lane === "teacher") return { kind: "defer-existing", reason: "teacher-system" };
  const audience = GAME_AUDIENCE[gameId];
  if (audience === "held") return { kind: "deny", reason: "held" };

  if (lane.lane === "founder-preview") {
    if (surface !== "founder-preview" || gates.founderJuniorPreviewAllowed !== true) return { kind: "deny", reason: "preview-not-approved" };
    const grade = options.previewGrade;
    if (!grade || grade === "TK") return { kind: "deny", reason: "guided-only" };
    if (gameId === "nalar" && NALAR_FOUNDERS_PILOT_GRADES.has(grade) && gates.founderNalarPreviewAllowed === true) {
      return { kind: "eligible", gameId, scope: "founder-preview", grade };
    }
    const level = bermainLevelFor(grade);
    if (gameId === "bermain-kata" && level) return { kind: "eligible", gameId, scope: "founder-preview", grade, bermainLevel: level };
    return { kind: "deny", reason: "wrong-audience" };
  }
  if (lane.lane === "teacher") return { kind: "deny", reason: "wrong-audience" };
  if (lane.lane === "umum") {
    // Preserve existing non-school solo allowlist (including the current
    // general Bermain Kata entry). This is not Junior school enrollment,
    // and does not add NALAR, a new grade lane, multiplayer or new grants.
    return surface === "umum" && gameId !== "nalar" &&
      options.umumAllowlistedGameIds?.includes(gameId)
      ? { kind: "defer-existing", reason: "umum-existing" }
      : { kind: "deny", reason: "wrong-audience" };
  }
  if ((lane.lane === "junior" && surface !== "junior") || (lane.lane === "regular" && surface !== "regular")) {
    return { kind: "deny", reason: "wrong-audience" };
  }
  if (gameId === "nalar") {
    return gates.nalarStudentHostReady === true && gates.nalarApprovedStudentGrades?.includes(lane.grade)
      ? { kind: "eligible", gameId, scope: "student", grade: lane.grade }
      : { kind: "deny", reason: "student-release-not-approved" };
  }
  if (lane.lane === "junior" && audience === "junior-only") {
    const level = bermainLevelFor(lane.grade);
    return level && gates.juniorBermainStudentReady === true
      ? { kind: "eligible", gameId, scope: "student", grade: lane.grade, bermainLevel: level }
      : { kind: "deny", reason: "student-release-not-approved" };
  }
  if (lane.lane === "regular" && audience === "regular-only") {
    return { kind: "eligible", gameId, scope: "student", grade: lane.grade };
  }
  return { kind: "deny", reason: "wrong-audience" };
}

/**
 * Existing regular APIs and sensitive Arena paths (rank/coin/community)
 * may use this coarse gate BEFORE any query or mutation. Then apply their
 * own auth/feature/room membership/entitlement checks. Do not trust gameType
 * provided by a client to override whether an endpoint is regular-only.
 */
export function regularSurfaceAudience(lane: AudienceLane, gates: PolicyGates) {
  if (lane.lane === "legacy" || !curationActive(gates)) return "defer-existing" as const;
  if (lane.lane === "regular") return "eligible" as const;
  if (lane.lane === "teacher" || lane.lane === "founder-preview" || lane.lane === "umum") return "defer-role-specific-checks" as const;
  return "deny" as const;
}
