import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  GAME_AUDIENCE, canonicalAudienceGameId, curationActive, resolveAudienceLane,
  decideGameAudience, regularSurfaceAudience, bermainLevelFor,
  type TrustedActor, type PolicyGates, type CurrentMembership, type SchoolGrade,
} from "../lib/arena/audience-policy";

const off: PolicyGates = { audienceCurationEnabled: false, juniorReleaseReady: false };
const active: PolicyGates = { audienceCurationEnabled: true, juniorReleaseReady: true };
const released: PolicyGates = { ...active, juniorBermainStudentReady: true };
const membership = (grade: string, classId = "class-a", termId = "2027-s2", active = true): CurrentMembership => ({ grade, classId, termId, active });
const murid = (grade: string): TrustedActor => ({
  role: "MURID", isFounder: false, school: { verified: true, designatedClassId: "class-a", currentTermId: "2027-s2", memberships: [membership(grade)], guardianConsentVerified: true },
});
const actor = (role: string, isFounder = false): TrustedActor => ({ role, isFounder });
const reg = (g = "VII") => resolveAudienceLane(murid(g), active);
const jun = (g = "I") => resolveAudienceLane(murid(g), active);

test("migration fail-closed until BOTH gates; defer-existing is not allow", () => {
  for (const gates of [off, { ...off, audienceCurationEnabled: true }, { ...off, juniorReleaseReady: true }]) {
    assert.equal(curationActive(gates), false);
    const lane = resolveAudienceLane(murid("I"), gates);
    assert.deepEqual(lane, { lane: "legacy" });
    assert.equal(decideGameAudience("kuis-tempur", lane, "junior", gates).kind, "defer-existing");
    assert.equal(regularSurfaceAudience(lane, gates), "defer-existing");
  }
});
test("14 registry IDs accounted for, no second route/catalog metadata; NALAR separate", () => {
  const registry = readFileSync(new URL("../lib/arena/game-registry.ts", import.meta.url), "utf8");
  const ids = [...registry.matchAll(/^\s*id:\s*"([a-z-]+)",/gm)].map((x) => x[1]).sort();
  assert.deepEqual(ids, Object.keys(GAME_AUDIENCE).filter((id) => id !== "nalar").sort());
  assert.equal(ids.length, 14);
  assert.equal(canonicalAudienceGameId("kata-play"), "bermain-kata");
  assert.equal(canonicalAudienceGameId("unknown"), null);
  assert.equal(canonicalAudienceGameId("__proto__"), null);
});
test("verified grades split Junior, guided TK, and regular VII-XII", () => {
  assert.deepEqual(jun("TK"), { lane: "guided", grade: "TK" });
  for (const g of ["I","II","III","IV","V","VI"]) assert.deepEqual(jun(g), { lane: "junior", grade: g });
  for (const g of ["VII","VIII","IX","X","XI","XII"]) assert.deepEqual(reg(g), { lane: "regular", grade: g });
});
test("unknown, unverified, or absent current class/term never fall into regular", () => {
  const a = murid("I");
  for (const school of [
    undefined,
    { ...a.school!, verified: false },
    { ...a.school!, designatedClassId: null },
    { ...a.school!, currentTermId: null },
    { ...a.school!, memberships: [] },
    { ...a.school!, memberships: [membership("I", "class-a", "2026-s1")] },
    { ...a.school!, memberships: [membership("I", "class-a", "2027-s2", false)] },
    { ...a.school!, memberships: [membership("SMA")] },
    { ...a.school!, memberships: [membership("VI"), membership("VII", "class-b")] },
    { ...a.school!, memberships: [membership("I"), membership("II", "class-b")] },
    { ...a.school!, memberships: [membership("VI"), membership("VI")] },
  ]) {
    const lane = resolveAudienceLane({ ...a, school }, active);
    assert.equal(lane.lane, "verification");
    assert.equal(regularSurfaceAudience(lane, active), "deny");
    assert.equal(decideGameAudience("menara", lane, "regular", active).kind, "deny");
  }
});
test("stale other-term or inactive membership does not block verified designated class", () => {
  const a = murid("VII");
  const school = { ...a.school!, memberships: [membership("VII"), membership("VI","class-b","2026-s1"),membership("VI","class-c","2027-s2",false)] };
  assert.deepEqual(resolveAudienceLane({ ...a, school }, active), { lane: "regular", grade: "VII" });
});
test("missing Junior consent produces verification gate, no game or regular fallback", () => {
  const a = murid("IV");
  const lane = resolveAudienceLane({ ...a, school: { ...a.school!, guardianConsentVerified: false } }, released);
  assert.deepEqual(lane, { lane: "verification", reason: "guardian-consent" });
  assert.equal(regularSurfaceAudience(lane, released), "deny");
  assert.equal(decideGameAudience("bermain-kata", lane, "junior", released).kind, "deny");
});
test("guided PAUD/TK has no game access or score-producing regular surface", () => {
  const lane = jun("TK");
  for (const id of Object.keys(GAME_AUDIENCE)) {
    assert.equal(decideGameAudience(id, lane, "junior", released).kind, "deny");
    assert.equal(decideGameAudience(id, lane, "regular", released).kind, "deny");
  }
  assert.equal(regularSurfaceAudience(lane, active), "deny");
});
test("BK only Junior with explicit release, class forces level; legacy alias not escape", () => {
  for (const [g,level] of [["I","mudah"],["II","sedang"],["III","sedang"],["IV","tantangan"],["V","tantangan"],["VI","tantangan"]]) {
    const lane = jun(g);
    assert.equal(bermainLevelFor(g as SchoolGrade), level);
    assert.equal(decideGameAudience("bermain-kata", lane, "junior", active).kind, "deny");
    assert.deepEqual(decideGameAudience("kata-play", lane, "junior", released), {kind:"eligible",gameId:"bermain-kata",scope:"student",grade:g,bermainLevel:level});
    assert.equal(decideGameAudience("bermain-kata", lane, "regular", released).kind, "deny");
  }
  assert.equal(decideGameAudience("bermain-kata", reg(), "regular", released).kind, "deny");
  assert.equal(decideGameAudience("kata-play", reg(), "regular", released).kind, "deny");
});
test("regular-only games never appear or get audience eligibility for Junior, direct/API blocked", () => {
  const lane = jun("VI");
  for (const [id,audience] of Object.entries(GAME_AUDIENCE)) {
    if (audience !== "regular-only") continue;
    assert.equal(decideGameAudience(id, lane, "junior", released).kind, "deny");
    assert.equal(decideGameAudience(id, lane, "regular", released).kind, "deny");
    assert.equal(decideGameAudience(id, reg("IX"), "regular", released).kind, "eligible");
  }
  assert.equal(regularSurfaceAudience(lane, active), "deny");
  assert.equal(regularSurfaceAudience(reg(), active), "eligible");
});
test("RPG held, no student audience eligibility even if migration on", () => {
  for (const lane of [jun(),reg()]) {
    assert.equal(decideGameAudience("rpg", lane, "regular", active).kind, "deny");
  }
  // Existing founder-specific RPG gate must retain the original authority.
  assert.deepEqual(decideGameAudience("rpg",resolveAudienceLane(actor("ADMIN",true),active),"regular",active),{kind:"defer-existing",reason:"founder-regular-review"});
});
test("NALAR both target, but real student engine AND exact grade approval required; no inferred launch", () => {
  for (const [grade,surface] of [["I","junior"],["VIII","regular"]] as const) {
    const lane = resolveAudienceLane(murid(grade), active);
    assert.equal(decideGameAudience("nalar",lane,surface,active).kind,"deny");
    assert.equal(decideGameAudience("nalar",lane,surface,{...active,nalarStudentHostReady:true}).kind,"deny");
    assert.equal(decideGameAudience("nalar",lane,surface,{...active,nalarApprovedStudentGrades:[grade]}).kind,"deny");
    const g = {...active,nalarStudentHostReady:true,nalarApprovedStudentGrades:[grade]};
    assert.equal(decideGameAudience("nalar",lane,surface,g).kind,"eligible");
    assert.equal(decideGameAudience("nalar",lane,surface === "junior" ? "regular" : "junior",g).kind,"deny");
  }
  assert.equal(decideGameAudience("nalar",jun("V"),"junior",{...active,nalarStudentHostReady:true,nalarApprovedStudentGrades:["IV"]}).kind,"deny");
});
test("founder preview existing gates only, NALAR I-IV & BK I-VI; no student authorization", () => {
  const lane = resolveAudienceLane(actor("ADMIN", true), active);
  const fg = {...active,founderJuniorPreviewAllowed:true,founderNalarPreviewAllowed:true};
  assert.equal(decideGameAudience("nalar",lane,"founder-preview",active,{previewGrade:"I"}).kind,"deny");
  for(const g of ["I","II","III","IV"] as const) assert.equal(decideGameAudience("nalar",lane,"founder-preview",fg,{previewGrade:g}).kind,"eligible");
  for(const g of ["TK","V","VI","VII"] as const) assert.equal(decideGameAudience("nalar",lane,"founder-preview",fg,{previewGrade:g}).kind,"deny");
  assert.equal(decideGameAudience("bermain-kata",lane,"founder-preview",fg,{previewGrade:"VI"}).kind,"eligible");
  assert.equal(decideGameAudience("bermain-kata",lane,"junior",fg,{previewGrade:"VI"}).kind,"deny");
  assert.equal(decideGameAudience("nalar",jun("V"),"founder-preview",fg,{previewGrade:"I"}).kind,"deny");
});
test("teacher/shared tools defer to existing teacher role checks, not student catalogue", () => {
  const lane = resolveAudienceLane(actor("GURU"),active);
  assert.equal(decideGameAudience("menara",lane,"teacher",active).kind,"defer-existing");
  assert.equal(decideGameAudience("bermain-kata",lane,"junior",active).kind,"deny");
  assert.equal(decideGameAudience("menara",jun(),"teacher",active).kind,"deny");
});
test("UMUM preserves existing explicitly allowlisted solo games (including BK), never gets NALAR or Junior school route", () => {
  const lane = resolveAudienceLane(actor("UMUM"),active);
  const options = {umumAllowlistedGameIds: ["menara","bermain-kata","nalar"]};
  assert.deepEqual(decideGameAudience("menara",lane,"umum",active,options),{kind:"defer-existing",reason:"umum-existing"});
  assert.equal(decideGameAudience("menara",lane,"umum",active).kind,"deny");
  assert.deepEqual(decideGameAudience("bermain-kata",lane,"umum",active,options),{kind:"defer-existing",reason:"umum-existing"});
  assert.equal(decideGameAudience("nalar",lane,"umum",active,options).kind,"deny");
  assert.equal(decideGameAudience("menara",lane,"regular",active,options).kind,"deny");
});
test("anonymous, ADMIN non-founder, unknown roles never eligible after migration", () => {
  for (const a of [null,actor("ADMIN"),actor("OTHER")]) {
    const lane = resolveAudienceLane(a,active);
    assert.deepEqual(lane,{lane:"denied"});
    assert.equal(decideGameAudience("menara",lane,"regular",active).kind,"deny");
    assert.equal(regularSurfaceAudience(lane,active),"deny");
  }
});

test("Founder/teacher existing regular review retained when migration active; does not confer a student grant", () => {
  for (const a of [actor("ADMIN",true),actor("GURU")]) {
    const lane = resolveAudienceLane(a,active);
    for (const id of ["menara","bermain-kata","rpg"]) {
      assert.equal(decideGameAudience(id,lane,"regular",active).kind,"defer-existing");
      assert.equal(decideGameAudience(id,resolveAudienceLane(a,off),"regular",off).kind,"defer-existing");
    }
    assert.equal(decideGameAudience("menara",lane,"junior",active).kind,"deny");
  }
});
