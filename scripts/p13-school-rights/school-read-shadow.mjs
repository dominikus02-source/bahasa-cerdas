// P13.2 local-only shadow decision adapter. No route, storage, schema, flags,
// environment reads, network, or actual grants. Call only with server facts.
// requestedSku is the only untrusted request field; identity and scope must
// come from getUser() and separately approved institution/package context.
import { decideTeacherMaterials } from "./school-rights.mjs";

import { exactFixtureSku as exact } from "./book-edition-fixture.mjs";
const fixture = value => typeof value === "string" && /^fixture-[a-z0-9][a-z0-9-]{0,63}$/.test(value);
const no = (reason, legacySerialEligible = false) => Object.freeze({
  schoolWouldAllow:false, reason, legacySerialEligible, actualAccessChanged:false,
});
const yes = legacySerialEligible => Object.freeze({
  schoolWouldAllow:true, reason:"APPROVED_EXACT_SCHOOL_GRANT", legacySerialEligible,
  actualAccessChanged:false,
});

// trustedFacts describes server-only values. Existing actual serial-backed
// eligibility is informational; we never union, subtract, or change it.
// Missing or ambiguous school context cannot be inferred from class/profile.
export function schoolReadShadow({ stage, requestedSku, trustedFacts }) {
  if (stage !== "staging-only") return no("OUTSIDE_ISOLATED_STAGE");
  if (!exact(requestedSku)) return no("INVALID_EXACT_SKU");
  if (!trustedFacts || typeof trustedFacts !== "object") return no("MISSING_TRUSTED_FACTS");
  const { actor, context, packageRecord, grants, now, legacySerialSkus } = trustedFacts;
  const legacy = actor?.role === "GURU" && actor?.verifiedSession === true &&
    Array.isArray(legacySerialSkus) && legacySerialSkus.includes(requestedSku);
  if (actor?.isFounder === true) return no("FOUNDER_PATH_UNCHANGED", legacy);
  if (!actor || actor.verifiedSession !== true || actor.role !== "GURU" || !fixture(actor.id))
    return no("TEACHER_SESSION_REQUIRED", legacy);
  if (!context || context.reviewed !== true || !fixture(context.schoolId) ||
      !fixture(context.packageId) || !fixture(context.teacherId) ||
      context.teacherId !== actor.id || !fixture(context.assignmentEvidenceRef))
    return no("EXPLICIT_SERVER_CONTEXT_REQUIRED", legacy);
  const requested = {
    teacherId: actor.id, schoolId: context.schoolId, packageId: context.packageId, sku: requestedSku,
  };
  if (!Array.isArray(grants)) return no("GRANT_LOOKUP_UNAVAILABLE", legacy);
  const matches = grants.filter(g=>g?.teacherId === requested.teacherId &&
    g?.schoolId === requested.schoolId && g?.packageId === requested.packageId &&
    g?.sku === requested.sku && g?.assignmentEvidenceRef === context.assignmentEvidenceRef);
  const active = matches.filter(g=>g.status === "ACTIVE");
  // Even one invalid active row cannot be bypassed by looking at another.
  if (active.length > 1) return no("AMBIGUOUS_ACTIVE_GRANTS", legacy);
  if (!active.length) return no(matches.some(g=>g.status==="REVOKED") ? "REVOKED" : "NO_EXACT_REVIEWED_GRANT", legacy);
  const result = decideTeacherMaterials({ actor, requested, packageRecord, grant: active[0], now });
  return result.allowed ? yes(legacy) : no(result.reason, legacy);
}

// Evaluate the complete list of candidate exact SKUs once per request. This is
// a shadow report only, not the actual kodeAktif() used by teacher rack/PPT.
export function schoolRackShadow({ stage, candidateSkus, trustedFacts }) {
  if (!Array.isArray(candidateSkus)) return [];
  return [...new Set(candidateSkus.filter(exact))].map(requestedSku => ({
    sku:requestedSku, ...schoolReadShadow({stage,requestedSku,trustedFacts}),
  }));
}
