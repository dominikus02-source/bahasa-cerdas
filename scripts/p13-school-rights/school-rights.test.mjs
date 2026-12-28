import assert from "node:assert/strict";
import test from "node:test";
import { emptyLedger, approveTeacherGrant, decideTeacherMaterials, revokeTeacherGrant } from "./school-rights.mjs";

const start = Date.parse("2027-07-01T00:00:00+07:00");
const end = Date.parse("2028-07-01T00:00:00+07:00");
const approvalAt = start - 86400000;
const founder = { id:"fixture-founder", isFounder:true, role:"ADMIN", verifiedSession:true };
const teacher = { id:"fixture-t1", role:"GURU", verifiedSession:true };
const otherTeacher = { id:"fixture-t2", role:"GURU", verifiedSession:true };
const code = "TERANG-KATA-4-UMUM";
const otherEdition = "TERANG-KATA-4-KK";
const packageRecord = { id:"fixture-package1", schoolId:"fixture-school1", evidenceRef:"fixture-package-evidence",
  approvedBy:founder.id, approvedAt:approvalAt, status:"APPROVED", skus:[code] };
const scope = { packageId:packageRecord.id, schoolId:packageRecord.schoolId, teacherId:teacher.id, sku:code };
const reviewed = { ...scope, id:"fixture-grant1", reviewRef:"fixture-review", assignmentEvidenceRef:"fixture-assignment",
  packageEvidenceRef:packageRecord.evidenceRef, approvedBy:founder.id, teacherRole:"GURU", termStart:start, termEnd:end };
const approve = (state=emptyLedger(), changes={}) => approveTeacherGrant(state, {
  actor:founder, key:"fixture-request1", packageRecord, reviewed, now:approvalAt, ...changes,
});
const baseline = approve();
assert.equal(baseline.result.allowed,true);
const grant = baseline.state.grants[0];
const decide = (changes={}) => decideTeacherMaterials({
  actor:teacher, requested:scope, packageRecord, grant, now:start, ...changes,
});
const revoke = (state=baseline.state, changes={}) => revokeTeacherGrant(state, {
  actor:founder, key:"fixture-revoke1", requested:scope, grantId:grant.id, reasonCode:"fixture-leaving-school", now:start+1, ...changes,
});

test("exact scope and explicit WIB time fixture allows only [start,end)", () => {
  assert.equal(decide({now:start-1}).allowed,false);
  assert.equal(decide({now:start}).allowed,true);
  assert.equal(decide({now:end-1}).allowed,true);
  assert.equal(decide({now:end}).allowed,false);
  assert.equal(decide({now:end+1}).allowed,false);
  assert.equal(decide({now:NaN}).allowed,false);
  assert.equal(decide({now:"2027-07-01"}).allowed,false);
});

test("deny missing session, non-teacher, wrong teacher, and wrong edition", () => {
  for (const actor of [null, {...teacher,verifiedSession:false}, {...teacher,role:"MURID"},
    {...teacher,role:"UMUM"}, {...teacher,role:"ADMIN",isFounder:true}, otherTeacher])
    assert.equal(decide({actor}).allowed,false);
  assert.equal(decide({requested:{...scope,teacherId:otherTeacher.id}}).allowed,false);
  assert.equal(decide({requested:{...scope,sku:otherEdition}}).allowed,false);
  assert.equal(decide({requested:{...scope,sku:"../TERANG-KATA-4-UMUM"}}).allowed,false);
});

test("deny wrong institution/package, fabricated or unapproved evidence, and absent grant", () => {
  for (const requested of [{...scope,schoolId:"fixture-school2"},{...scope,packageId:"fixture-package2"}])
    assert.equal(decide({requested}).allowed,false);
  for (const candidatePackage of [null, {...packageRecord,status:"PENDING"}, {...packageRecord,status:"REVOKED"},
    {...packageRecord,schoolId:"fixture-school2"}, {...packageRecord,evidenceRef:"fixture-other-evidence"},
    {...packageRecord,skus:[otherEdition]}, {...packageRecord,approvedAt:start+1}])
    assert.equal(decide({packageRecord:candidatePackage}).allowed,false);
  for (const candidateGrant of [null, {...grant,reviewRef:null},{...grant,assignmentEvidenceRef:null},
    {...grant,packageEvidenceRef:"fixture-other-evidence"},{...grant,approvedAt:start+1},
    {...grant,teacherId:otherTeacher.id},{...grant,termEnd:start}])
    assert.equal(decide({grant:candidateGrant}).allowed,false);
});

test("approval requires explicit founder-reviewed package, teacher, SKU, term and evidence", () => {
  const empty = emptyLedger();
  for (const actor of [null, teacher, {...founder,isFounder:false}, {...founder,verifiedSession:false}]) {
    const out=approve(empty,{actor}); assert.equal(out.result.allowed,false); assert.equal(out.state,empty);
  }
  for (const review of [null, {...reviewed,schoolId:"fixture-school2"}, {...reviewed,sku:otherEdition},
    {...reviewed,teacherRole:"MURID"}, {...reviewed,approvedBy:teacher.id},
    {...reviewed,termStart:undefined},{...reviewed,termEnd:undefined},{...reviewed,termEnd:start},
    {...reviewed,reviewRef:undefined},{...reviewed,assignmentEvidenceRef:undefined},
    {...reviewed,packageEvidenceRef:"fixture-other-evidence"}]) {
    const out=approve(empty,{reviewed:review}); assert.equal(out.result.allowed,false); assert.equal(out.state,empty);
  }
  assert.equal(approve(empty,{packageRecord:{...packageRecord,status:"PENDING"}}).result.allowed,false);
});

test("approval retry returns one immutable decision, audit event, and fixed dates", () => {
  const initial=JSON.stringify(baseline.state);
  const retry=approve(baseline.state,{now:start+86400000});
  assert.equal(retry.replayed,true); assert.equal(retry.state,baseline.state);
  assert.deepEqual(retry.result,baseline.result);
  assert.equal(retry.state.grants.length,1); assert.equal(retry.state.decisions.length,1); assert.equal(retry.state.audit.length,1);
  assert.equal(retry.state.grants[0].approvedAt,approvalAt);
  assert.equal(retry.state.grants[0].termEnd,end);
  assert.equal(JSON.stringify(baseline.state),initial);
  const conflict=approve(baseline.state,{reviewed:{...reviewed,termEnd:end+1000}});
  assert.equal(conflict.result.reason,"IDEMPOTENCY_CONFLICT"); assert.equal(conflict.state,baseline.state);
  const duplicate=approve(baseline.state,{key:"fixture-request2"});
  assert.equal(duplicate.result.reason,"DUPLICATE_GRANT_ID");
  const overlap=approve(baseline.state,{key:"fixture-request3",reviewed:{...reviewed,id:"fixture-grant2"}});
  assert.equal(overlap.result.reason,"OVERLAP_REVIEW_REQUIRED");
});

test("revocation denies next asset check; retries do not duplicate audit; no transfer", () => {
  assert.equal(revoke(baseline.state,{actor:teacher}).result.allowed,false);
  assert.equal(revoke(baseline.state,{requested:{...scope,schoolId:"fixture-school2"}}).result.allowed,false);
  const result=revoke();
  assert.equal(result.result.allowed,true); assert.equal(result.state.audit.length,2);
  assert.equal(result.state.grants.length,1); assert.equal(result.state.grants[0].status,"REVOKED");
  assert.equal(decide({grant:result.state.grants[0],now:start+2}).allowed,false);
  assert.equal(decide({grant:result.state.grants[0],actor:otherTeacher,requested:{...scope,teacherId:otherTeacher.id},now:start+2}).allowed,false);
  const replay=revoke(result.state,{now:start+5});
  assert.equal(replay.replayed,true); assert.equal(replay.state,result.state);
  assert.equal(replay.state.audit.length,2);
  assert.equal(revoke(result.state,{reasonCode:"fixture-different-reason"}).result.reason,"IDEMPOTENCY_CONFLICT");
  assert.equal(revoke(result.state,{key:"fixture-revoke2"}).result.allowed,false);
  assert.equal(grant.status,"ACTIVE"); // old state preserved
});

test("QR, school profile, class membership, serial owner and simulated premium never imply teacher grant", () => {
  const pupils=Array.from({length:30},(_,i)=>"fixture-pupil-"+(i+1));
  const otherRights={ qrMember:true, profile:{schoolId:scope.schoolId}, groupTeacherId:teacher.id,
    members:pupils, serialOwners:pupils.map((owner,i)=>({owner,label:i+1,sku:code})),
    simulatedPremium:{validFrom:start,validUntil:start+86400000} };
  const before=JSON.stringify(otherRights);
  assert.equal(decide({...otherRights,grant:null}).allowed,false);
  assert.equal(decide({...otherRights,actor:{...otherTeacher,profile:{schoolId:scope.schoolId}},requested:{...scope,teacherId:otherTeacher.id}}).allowed,false);
  assert.equal(decide({...otherRights,now:start+2*86400000}).allowed,true);
  assert.equal(JSON.stringify(otherRights),before);
  assert.equal(otherRights.serialOwners.length,30); // no 31st student serial consumed
});

test("read guard runs before protected asset lookup (synthetic bytes only)", () => {
  let reads=0;
  const fetchFixture=changes=>{const result=decide(changes); if(!result.allowed)return null; reads++; return Uint8Array.of(255,216,255,217);};
  assert.equal(fetchFixture({grant:null}),null);
  assert.equal(fetchFixture({actor:otherTeacher}),null);
  assert.equal(fetchFixture({now:end}),null);
  assert.equal(fetchFixture({grant:{...grant,status:"REVOKED"}}),null);
  assert.equal(reads,0);
  assert.deepEqual(fetchFixture({}),Uint8Array.of(255,216,255,217));
  assert.equal(reads,1);
});
