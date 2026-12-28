import test from "node:test";
import assert from "node:assert/strict";
import { schoolReadShadow, schoolRackShadow } from "./school-read-shadow.mjs";

const start=Date.parse("2027-07-01T00:00:00+07:00");
const end=Date.parse("2028-07-01T00:00:00+07:00");
const sku="TERANG-KATA-4-UMUM", kk="TERANG-KATA-4-KK";
const actor={id:"fixture-t1",role:"GURU",verifiedSession:true,isFounder:false};
const context={reviewed:true,teacherId:actor.id,schoolId:"fixture-school1",packageId:"fixture-pkg1",assignmentEvidenceRef:"fixture-assignment1"};
const packageRecord={id:context.packageId,schoolId:context.schoolId,evidenceRef:"fixture-package-evidence",approvedBy:"fixture-founder",
  approvedAt:start-100,status:"APPROVED",skus:[sku]};
const grant={id:"fixture-grant1",teacherId:actor.id,schoolId:context.schoolId,packageId:context.packageId,
  sku,reviewRef:"fixture-review1",assignmentEvidenceRef:context.assignmentEvidenceRef,packageEvidenceRef:packageRecord.evidenceRef,
  approvedBy:"fixture-founder",approvedAt:start-100,termStart:start,termEnd:end,status:"ACTIVE"};
const facts={actor,context,packageRecord,grants:[grant],now:start,legacySerialSkus:[]};
const decide=(overrides={})=>schoolReadShadow({stage:"staging-only",requestedSku:sku,trustedFacts:facts,...overrides});
const withFacts=(overrides={})=>decide({trustedFacts:{...facts,...overrides}});

test("stage shadow cannot grant access in production/off/unknown mode",()=>{
  for(const stage of [undefined,null,"1","production","staging","disabled"])
    assert.deepEqual(decide({stage}),{schoolWouldAllow:false,reason:"OUTSIDE_ISOLATED_STAGE",legacySerialEligible:false,actualAccessChanged:false});
  assert.equal(decide().schoolWouldAllow,true);
  assert.equal(decide().actualAccessChanged,false);
});

test("actual request SKU is exact; role or scope fields provided beside facts cannot override server authority",()=>{
  for(const requestedSku of [kk,sku.toLowerCase()," "+sku,sku+" ","../"+sku,"TERANG-K04-UMUM",null,undefined])
    assert.equal(decide({requestedSku}).schoolWouldAllow,false);
  assert.equal(decide({role:"GURU",schoolId:context.schoolId,teacherId:actor.id,grant, trustedFacts:null}).schoolWouldAllow,false);
  assert.equal(withFacts({actor:{...actor,role:"MURID"}, context:{...context,reviewed:true}}).schoolWouldAllow,false);
  assert.equal(withFacts({actor:{...actor,id:"fixture-t2"}}).schoolWouldAllow,false);
  assert.equal(withFacts({actor:{...actor,verifiedSession:false}}).schoolWouldAllow,false);
  assert.equal(withFacts({actor:{...actor,isFounder:true}}).reason,"FOUNDER_PATH_UNCHANGED");
});

test("institution/assignment context must be explicitly reviewed; profile and active group are not authority",()=>{
  for(const c of [null,{...context,reviewed:false},{...context,schoolId:"fixture-school2"},
    {...context,packageId:"fixture-pkg2"},{...context,teacherId:"fixture-t2"},
    {...context,assignmentEvidenceRef:"fixture-other-assignment"}])
    assert.equal(withFacts({context:c,profile:{schoolId:context.schoolId},groups:[{teacherId:actor.id,isActive:true}]}).schoolWouldAllow,false);
  assert.equal(withFacts({packageRecord:{...packageRecord,status:"REVOKED"}}).schoolWouldAllow,false);
  assert.equal(withFacts({grants:null}).reason,"GRANT_LOOKUP_UNAVAILABLE");
});

test("revocation and expiry checked on next request; independent legacy rights not changed or combined",()=>{
  const legacy=[sku];
  const before=withFacts({legacySerialSkus:legacy});
  assert.equal(before.schoolWouldAllow,true); assert.equal(before.legacySerialEligible,true);
  const after=withFacts({legacySerialSkus:legacy,grants:[{...grant,status:"REVOKED"}]});
  assert.equal(after.schoolWouldAllow,false); assert.equal(after.reason,"REVOKED");
  assert.equal(after.legacySerialEligible,true); assert.equal(after.actualAccessChanged,false);
  assert.equal(withFacts({legacySerialSkus:legacy,now:end}).schoolWouldAllow,false);
  assert.equal(withFacts({legacySerialSkus:legacy,now:end-1}).schoolWouldAllow,true);
  assert.equal(withFacts({legacySerialSkus:legacy,now:start-1}).schoolWouldAllow,false);
  assert.equal(withFacts({legacySerialSkus:legacy,grants:[]}).schoolWouldAllow,false);
  assert.deepEqual(legacy,[sku]);
});

test("ambiguous same-school active grant records fail closed, historical revocation alone never grants",()=>{
  assert.equal(withFacts({grants:[grant,{...grant,id:"fixture-grant2"}]}).reason,"AMBIGUOUS_ACTIVE_GRANTS");
  assert.equal(withFacts({grants:[{...grant,status:"REVOKED"}]}).schoolWouldAllow,false);
  assert.equal(withFacts({grants:[{...grant,schoolId:"fixture-school2"}]}).schoolWouldAllow,false);
  assert.equal(withFacts({grants:[{...grant,sku:kk}]}).schoolWouldAllow,false);
});

test("rack metadata and page/PPT checks cannot drift for same server facts",()=>{
  const candidates=[sku,kk,sku,"invalid"];
  const list=schoolRackShadow({stage:"staging-only",candidateSkus:candidates,trustedFacts:facts});
  assert.deepEqual(list.map(({sku,schoolWouldAllow})=>({sku,schoolWouldAllow})),[{sku,schoolWouldAllow:true},{sku:kk,schoolWouldAllow:false}]);
  for(const row of list) {
    for(const path of ["book detail","book reader","book JPEG","PPT metadata","PPT slide"]) {
      const result=schoolReadShadow({stage:"staging-only",requestedSku:row.sku,trustedFacts:facts,path});
      assert.equal(result.schoolWouldAllow,row.schoolWouldAllow,path);
      assert.equal(result.actualAccessChanged,false);
    }
  }
  const revoked=schoolRackShadow({stage:"staging-only",candidateSkus:candidates,trustedFacts:{...facts,grants:[{...grant,status:"REVOKED"}]}});
  assert.deepEqual(revoked.map(x=>x.schoolWouldAllow),[false,false]);
});
