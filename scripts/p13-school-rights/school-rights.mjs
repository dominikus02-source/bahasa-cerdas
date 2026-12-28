// P13 staging contract prototype. No I/O/auth/DB/network/billing integration.
// All identifiers must be synthetic fixtures; dates are explicit epoch milliseconds.
// Trusted inputs must come from independently reviewed server evidence in any future integration.
const opaque = value => typeof value === "string" && /^fixture-[a-z0-9][a-z0-9-]{0,63}$/.test(value);
const time = value => Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000;
import { exactFixtureSku as sku } from "./book-edition-fixture.mjs";
const founder = actor => !!actor && opaque(actor.id) && actor.isFounder === true && actor.verifiedSession === true;
const sameScope = (a,b) => a?.schoolId === b?.schoolId && a?.teacherId === b?.teacherId &&
  a?.packageId === b?.packageId && a?.sku === b?.sku;
const deny = reason => ({ allowed: false, reason });
const allow = () => ({ allowed: true, reason: "ACTIVE_EXACT_GRANT" });
const validTerm = t => time(t?.termStart) && time(t?.termEnd) && t.termStart < t.termEnd;

export function validPackage(p) {
  return !!p && opaque(p.id) && opaque(p.schoolId) && opaque(p.evidenceRef) &&
    opaque(p.approvedBy) && time(p.approvedAt) && p.status === "APPROVED" &&
    Array.isArray(p.skus) && p.skus.length > 0 && p.skus.every(sku);
}
const validScope = g => opaque(g?.packageId) && opaque(g?.schoolId) && opaque(g?.teacherId) && sku(g?.sku);
function packageMatches(p, g) {
  return validPackage(p) && p.id === g.packageId && p.schoolId === g.schoolId && p.skus.includes(g.sku);
}
function validGrant(g) {
  return validScope(g) && opaque(g.id) && opaque(g.reviewRef) &&
    opaque(g.assignmentEvidenceRef) && opaque(g.packageEvidenceRef) &&
    opaque(g.approvedBy) && time(g.approvedAt) && validTerm(g) &&
    ["ACTIVE", "REVOKED"].includes(g.status);
}
// Authorization decision for resource metadata AND every private page/slide.
// Session role+identity from server, independent reviewed institution context,
// exact package/grant, supplied now. Ignore Profile, Group, QR, serial and bonus.
export function decideTeacherMaterials({ actor, requested, packageRecord, grant, now }) {
  if (!actor || actor.verifiedSession !== true || actor.role !== "GURU" || !opaque(actor.id)) return deny("TEACHER_SESSION_REQUIRED");
  if (!validScope(requested) || requested.teacherId !== actor.id || !time(now)) return deny("INVALID_REQUEST_SCOPE");
  if (!packageMatches(packageRecord, requested)) return deny("PACKAGE_NOT_APPROVED");
  if (!validGrant(grant) || !sameScope(grant, requested) || grant.packageEvidenceRef !== packageRecord.evidenceRef) return deny("NO_EXACT_REVIEWED_GRANT");
  if (grant.status !== "ACTIVE") return deny("REVOKED");
  if (grant.approvedAt > now || packageRecord.approvedAt > now) return deny("NOT_APPROVED_AT_TIME");
  if (now < grant.termStart || now >= grant.termEnd) return deny("OUTSIDE_APPROVED_TERM");
  return allow();
}

// Pure append-only proposal ledger, separate from actual grant persistence.
// Exact idempotency key and fingerprint: same retry returns original result,
// different request with same key rejected. Caller must commit atomically if ever adopted.
export const emptyLedger = () => ({ grants: [], decisions: [], audit: [] });
const canonical = x => JSON.stringify(x);
function previousDecision(state, key, fingerprint) {
  const past = state.decisions.find(d => d.key === key);
  return past ? (past.fingerprint === fingerprint
    ? { state, result: past.result, replayed: true }
    : { state, result: deny("IDEMPOTENCY_CONFLICT"), replayed: false }) : null;
}
function rejected(state, reason) { return { state, result: deny(reason), replayed: false }; }
function append(state, key, fingerprint, grant, actor, action, now) {
  const event = {
    key, action, grantId: grant.id, packageId: grant.packageId, schoolId: grant.schoolId,
    teacherId: grant.teacherId, sku: grant.sku, actorId: actor.id, at: now,
    reason: action === "APPROVE" ? "EXPLICIT_REVIEW" : "EXPLICIT_REVOCATION",
    ...(action === "REVOKE" ? { reasonCode: grant.revocationReason } : {}),
  };
  const result = { allowed: true, reason: event.reason, grantId: grant.id };
  return {
    state: {
      grants: [...state.grants.filter(g => g.id !== grant.id), grant],
      decisions: [...state.decisions, { key, fingerprint, result }],
      audit: [...state.audit, event],
    },
    result, replayed: false,
  };
}
export function approveTeacherGrant(state, { actor, key, packageRecord, reviewed, now }) {
  if (!founder(actor) || !opaque(key) || !time(now)) return rejected(state,"FOUNDER_REVIEW_REQUIRED");
  if (!reviewed || !validScope(reviewed) || !opaque(reviewed.id) || !opaque(reviewed.reviewRef) ||
      !opaque(reviewed.assignmentEvidenceRef) || reviewed.approvedBy !== actor.id ||
      !validTerm(reviewed) || reviewed.teacherRole !== "GURU" ||
      !packageMatches(packageRecord, reviewed) || packageRecord.approvedAt > now ||
      reviewed.packageEvidenceRef !== packageRecord.evidenceRef)
    return rejected(state, "MISSING_EXPLICIT_REVIEW");
  const grant = {
    id: reviewed.id, packageId: reviewed.packageId, schoolId: reviewed.schoolId, teacherId: reviewed.teacherId,
    sku: reviewed.sku, reviewRef: reviewed.reviewRef, assignmentEvidenceRef: reviewed.assignmentEvidenceRef,
    packageEvidenceRef: reviewed.packageEvidenceRef, approvedBy: actor.id, approvedAt: now,
    termStart: reviewed.termStart, termEnd: reviewed.termEnd, status:"ACTIVE",
  };
  // Retry time excluded: approval dates must not extend because of transport retries.
  const { approvedAt: _time, ...fingerprintGrant } = grant;
  const fingerprint = canonical(["APPROVE",fingerprintGrant]);
  const prior = previousDecision(state,key,fingerprint);
  if (prior) return prior;
  if (state.grants.some(g=>g.id===grant.id)) return rejected(state,"DUPLICATE_GRANT_ID");
  // No inferred renewal or teacher reassignment. Overlapping same scope is rejected
  // in this fixture; any business renewal policy needs explicit approval.
  if (state.grants.some(g=>g.status==="ACTIVE" && sameScope(g,grant) &&
      grant.termStart<g.termEnd && g.termStart<grant.termEnd)) return rejected(state,"OVERLAP_REVIEW_REQUIRED");
  return append(state,key,fingerprint,grant,actor,"APPROVE",now);
}

export function revokeTeacherGrant(state, { actor, key, requested, grantId, reasonCode, now }) {
  if (!founder(actor) || !opaque(key) || !opaque(grantId) || !opaque(reasonCode) || !validScope(requested) || !time(now))
    return rejected(state,"FOUNDER_REVIEW_REQUIRED");
  const fingerprint = canonical(["REVOKE",actor.id,grantId,requested.packageId,requested.schoolId,requested.teacherId,requested.sku,reasonCode]);
  const prior = previousDecision(state,key,fingerprint);
  if (prior) return prior;
  const current = state.grants.find(g=>g.id===grantId);
  if (!validGrant(current) || !sameScope(current,requested) || current.status!=="ACTIVE" || now<current.approvedAt)
    return rejected(state,"NO_ACTIVE_EXACT_GRANT");
  return append(state,key,fingerprint,{...current,status:"REVOKED",revokedAt:now,revokedBy:actor.id,revocationReason:reasonCode},actor,"REVOKE",now);
}
