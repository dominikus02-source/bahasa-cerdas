import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, writeFile, chmod, unlink, symlink, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require=createRequire(import.meta.url);
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const uploadActor={id:"fixture-upload",role:"ADMIN",isFounder:false};
const reviewer={id:"fixture-review",role:"ADMIN",isFounder:false};
const founder={id:"fixture-founder",role:"GURU",isFounder:true};
const student={id:"fixture-member",role:"MURID",isFounder:false};
export async function originalMediaFixture(db,ts) {
  const root=await mkdtemp("/tmp/bc-original-media-fixture-");await chmod(root,0o700);
  const scratch=await mkdtemp("/tmp/bc-original-media-input-");
  const env={...process.env};let actor=null;
  const auditRows=[];
  // PrismaClient raw/transaction methods are not plain enumerable values.
  // Bind to the original client; only audit persistence is synthetic.
  const auditDb={
    $queryRaw:db.$queryRaw.bind(db),
    $executeRaw:db.$executeRaw.bind(db),
    $transaction:db.$transaction.bind(db),
    adminAuditLog:{create:async({data})=>{auditRows.push(data);return data;}},
  };
  const cache=new Map();
  const mock={"server-only":{},"@/lib/db":{db:auditDb},"@/lib/supabase/server":{getUser:async()=>actor?{...actor,email:actor.id+"@fixture.invalid"}:null},"next/server":{NextResponse:{json:(body,init)=>Response.json(body,init)}},"next/headers":{headers:async()=>new Headers()},"@/lib/rate-limit":{rateLimitRoute:async()=>null}};
  function load(file) {
    if(cache.has(file))return cache.get(file);
    const ext=path.extname(file);
    if(ext===".json")return JSON.parse(readFileSync(file,"utf-8"));
    const exports={};cache.set(file,exports);
    const source=ts.transpileModule(readFileSync(file,"utf-8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
    new Function("require","exports",source)(name=>{
      if(Object.hasOwn(mock,name))return mock[name];
      if(name.startsWith("node:"))return require(name);
      if(name.startsWith("@/")||name.startsWith(".")){
        const target=name.startsWith("@/")?path.resolve(ROOT,name.slice(2)):path.resolve(path.dirname(file),name);
        return load(path.extname(target)?target:target+".ts");
      }
      throw new Error("unexpected module "+name);
    },exports);return exports;
  }
  const mod=file=>load(path.join(ROOT,file));
  process.env.NODE_ENV="test";process.env.BC_BUKU_ORIGINAL_MEDIA="1";process.env.BC_BUKU_ORIGINAL_MEDIA_ROOT=root;
  const policy=mod("lib/buku/original-media-policy.ts"),fmt=mod("lib/buku/original-media-format.ts"),store=mod("lib/buku/original-media-storage.ts"),catalog=mod("lib/buku/original-media-catalog.ts");
  const admin=mod("app/api/admin/buku-media/route.ts"),preview=mod("app/api/admin/buku-media/[id]/preview/route.ts"),playback=mod("app/api/buku/original-media/[kode]/route.ts");
  const code="BC-SMP7-DESKRIPSI-VIDEO",split="BC-SMP7-FANTASI-MODEL",sd="BC-K4-B1-03",origin="http://127.0.0.1:3000";
  // Synthetic blank/color and silent audio, no actual manuscript/child data/music ever stored.
  const video=path.join(scratch,"fixture.mp4"),mp3=path.join(scratch,"fixture.mp3"),m4a=path.join(scratch,"fixture.m4a");
  const ff=args=>execFileSync("ffmpeg",["-v","error","-y",...args],{stdio:"pipe"});
  ff(["-f","lavfi","-i","color=c=blue:s=160x90:r=12","-t","0.5","-c:v","libx264","-pix_fmt","yuv420p","-an",video]);
  ff(["-f","lavfi","-i","anullsrc=r=22050:cl=mono","-t","0.3","-c:a","libmp3lame",mp3]);
  ff(["-f","lavfi","-i","anullsrc=r=22050:cl=mono","-t","0.3","-c:a","aac",m4a]);
  const v=await readFile(video),m=await readFile(mp3),a=await readFile(m4a);
  const wav=Buffer.alloc(44+800);wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(800,40);
  const hash=b=>createHash("sha256").update(b).digest("hex");
  const ctx=k=>({params:Promise.resolve({kode:k})});
  const get=(k,edition,version,params={})=>playback.GET(new Request(origin+`/api/buku/original-media/${k}?edisi=${edition}&versi=${version}`,params),ctx(k));
  const post=(k,e,bytes,mime,overrides={})=>admin.POST(new Request(origin+`/api/admin/buku-media?kode=${k}&edisi=${e}`,{method:"POST",body:new Uint8Array(bytes),headers:{origin,"content-type":mime,"content-length":String(bytes.length),"x-media-bytes":String(bytes.length),"x-media-sha256":hash(bytes),...overrides}}));
  const reviewFlags={reviewReference:"FIXTURE_001",matchChecked:true,editionChecked:true,rightsChecked:true,privacyChecked:true,playbackChecked:true,sharedChecked:true};
  const patch=(action,version,extra={},confirm=true)=>{const body=JSON.stringify({action,id:version.id,sha256:version.sha256,...(action==="publish"?{expectedCurrentId:null}:{}),...extra});return admin.PATCH(new Request(origin+"/api/admin/buku-media",{method:"PATCH",headers:{origin,"content-type":"application/json","content-length":String(Buffer.byteLength(body)),...(confirm?{"x-admin-confirm":"KONFIRMASI"}:{})},body}))};
  const bodyOf=async res=>Buffer.from(await res.arrayBuffer());
  async function upload(k,e,b,mime){actor=uploadActor;const r=await post(k,e,b,mime);assert.equal(r.status,201,await r.clone().text());return (await r.json()).version}
  async function reviewed(row){actor=reviewer;const r=await patch("verify",row,reviewFlags);assert.equal(r.status,200,await r.clone().text());return(await r.json()).version}
  async function publish(row,expectedCurrentId=null){actor=founder;const r=await patch("publish",row,{expectedCurrentId});assert.equal(r.status,200,await r.clone().text());return(await r.json()).version}
  try{
    assert.equal(policy.daftarKodeMediaAsli().length,160); // 108 SD audio/video, 52 menengah
    assert.equal(policy.cariKodeMediaAsli(code.toLowerCase()),null);assert.equal(policy.cariKodeMediaAsli("BC-SMA10-NOT-REGISTERED"),null);
    assert.deepEqual(policy.cariKodeMediaAsli(split).slots,["U","K"]);
    assert.equal(policy.edisiUnggah(policy.cariKodeMediaAsli(split),"UK"),null);
    assert.ok(fmt.mediaFormatMatches(v,"video/mp4"));assert.ok(fmt.mediaFormatMatches(m,"audio/mpeg"));assert.ok(fmt.mediaFormatMatches(a,"audio/mp4"));assert.ok(fmt.mediaFormatMatches(wav,"audio/wav"));
    assert.equal(fmt.mediaFormatMatches(a,"video/mp4"),false);assert.equal(fmt.mediaFormatMatches(v,"audio/mp4"),false);assert.equal(fmt.mediaFormatMatches(Buffer.from("hello"),"video/mp4"),false);
    assert.equal(await store.privateMediaRoot(),root);
    actor=null;assert.equal((await post(code,"U",v,"video/mp4")).status,401);
    actor=student;assert.equal((await post(code,"U",v,"video/mp4")).status,403);
    actor=uploadActor;assert.equal((await post(code,"U",v,"video/mp4",{origin:"https://unrelated.invalid"})).status,403);
    assert.equal((await post(code.toLowerCase(),"U",v,"video/mp4")).status,400);
    assert.equal((await post(split,"UK",m,"audio/mpeg")).status,400);
    assert.equal((await post(code,"U",m,"audio/mpeg")).status,400);
    assert.equal((await post(code,"U",v,"video/mp4",{"x-media-bytes":"33554433"})).status,413);
    // Actual withAdmin + actual sanitizer; unauthorized must not consume bytes.
    const metadata=(body,type="application/json",extra={})=>new Request(origin+"/api/admin/buku-media",{method:"PATCH",headers:{origin,"content-type":type,...extra},body});
    const trap=req=>{Object.defineProperty(req,"clone",{value:()=>{throw Error("private body must not be cloned")}});return req;};
    actor=null;const anon=trap(metadata("x".repeat(4097)));assert.equal((await admin.PATCH(anon)).status,401);assert.equal(anon.bodyUsed,false);
    actor=student;const denied=trap(metadata("x".repeat(4097)));assert.equal((await admin.PATCH(denied)).status,403);assert.equal(denied.bodyUsed,false);
    const unauthorizedUpload=trap(new Request(origin+"/api/admin/buku-media?kode="+code+"&edisi=U",{method:"POST",headers:{origin,"content-type":"application/json"},body:"x".repeat(4097)}));
    assert.equal((await admin.POST(unauthorizedUpload)).status,403);assert.equal(unauthorizedUpload.bodyUsed,false);
    actor=uploadActor;
    assert.equal((await admin.PATCH(trap(metadata("x".repeat(4097))))).status,413);
    assert.equal((await admin.PATCH(trap(metadata("x","application/json",{"content-length":"4097"})))).status,413);
    assert.equal((await admin.PATCH(trap(metadata("x","text/plain")))).status,415);
    assert.equal((await admin.POST(trap(new Request(origin+"/api/admin/buku-media?kode="+code+"&edisi=U",{method:"POST",headers:{origin,"content-type":"application/json"},body:"sensitive_fixture_body"})))).status,415);
    assert.equal((await post(code,"U",v,"video/mp4",{"content-length":"33554433"})).status,413);
    const overStream=trap(new Request(origin+"/api/admin/buku-media?kode="+code+"&edisi=U",{method:"POST",headers:{origin,"content-type":"video/mp4","x-media-bytes":String(v.length-1),"x-media-sha256":hash(v)},body:new Uint8Array(v)}));
    assert.equal((await admin.POST(overStream)).status,413);
    const mediaAudit=auditRows.filter(x=>x.path==="/api/admin/buku-media");
    assert.ok(mediaAudit.some(r=>r.status===413&&r.actorId===uploadActor.id&&r.method==="PATCH"&&r.metadata.input.omitted===true));
    assert.ok(mediaAudit.some(r=>r.status===415&&r.actorId===uploadActor.id&&r.method==="POST"&&r.metadata.query.kode===code&&r.metadata.input.omitted===true));
    assert.ok(!JSON.stringify(mediaAudit).includes("sensitive_fixture_body"));
    assert.equal((await post(code,"U",v,"video/mp4",{"x-media-sha256":"a".repeat(64)})).status,422);
    assert.equal((await post(code,"U",Buffer.from("not-mp4"),"video/mp4")).status,415);
    assert.equal((await readdir(root)).length,0,"invalid uploads must not create stored media");
    const pending=await upload(code,"U",v,"video/mp4");
    assert.equal(pending.status,"PENDING");assert.equal(await catalog.publishedOriginalMedia(code).then(x=>x.length),0);
    actor=null;assert.equal((await get(code,"U",pending.id)).status,401); // absent/revoked getUser identity
    actor=student;assert.equal((await get(code,"U",pending.id)).status,404);
    assert.equal((await preview.HEAD(new Request(origin+"/preview",{method:"HEAD"}),{params:Promise.resolve({id:pending.id})})).status,403);
    assert.equal((await preview.GET(new Request(origin+"/preview"),{params:Promise.resolve({id:pending.id})})).status,403);
    actor=uploadActor;const pv=await preview.GET(new Request(origin+"/preview",{headers:{Range:"bytes=0-15"}}),{params:Promise.resolve({id:pending.id})});
    assert.equal(pv.status,206);assert.deepEqual(await bodyOf(pv),v.subarray(0,16));
    const ph=await preview.HEAD(new Request(origin+"/preview",{method:"HEAD",headers:{Range:"bytes=0-15"}}),{params:Promise.resolve({id:pending.id})});
    assert.equal(ph.status,206);assert.equal(ph.headers.get("content-length"),"16");assert.equal((await ph.arrayBuffer()).byteLength,0);
    assert.equal((await patch("verify",pending,reviewFlags)).status,409); // no self-review
    actor=reviewer;assert.equal((await patch("verify",pending,{...reviewFlags,privacyChecked:false})).status,400);
    const verified=await reviewed(pending);assert.equal(verified.status,"VERIFIED");
    actor=reviewer;assert.equal((await patch("publish",verified)).status,403);
    actor=founder;assert.equal((await patch("publish",verified,{},false)).status,428);
    const published=await publish(verified);
    assert.equal((await catalog.publishedOriginalMedia(code)).length,1);assert.equal((await catalog.publishedOriginalMedia(code))[0].edisi,"U");
    actor=student;
    const full=await get(code,"U",published.id);assert.equal(full.status,200);assert.deepEqual(await bodyOf(full),v);
    assert.equal(full.headers.get("cache-control"),"private, no-store, max-age=0");
    assert.equal((await get(code,"K",published.id)).status,404);
    assert.equal((await get(sd,"U",published.id)).status,404);
    const partial=await get(code,"U",published.id,{headers:{Range:"bytes=4-11"}});
    assert.equal(partial.status,206);assert.equal(partial.headers.get("content-range"),`bytes 4-11/${v.length}`);assert.deepEqual(await bodyOf(partial),v.subarray(4,12));
    const suffix=await get(code,"U",published.id,{headers:{Range:"bytes=-7"}});assert.equal(suffix.status,206);assert.deepEqual(await bodyOf(suffix),v.subarray(-7));
    assert.equal((await get(code,"U",published.id,{headers:{Range:"bytes=0-1,4-5"}})).status,416);
    const head=await playback.HEAD(new Request(origin+`/api/buku/original-media/${code}?edisi=U&versi=${published.id}`,{method:"HEAD",headers:{Range:"bytes=0-5"}}),ctx(code));
    assert.equal(head.status,206);assert.equal(head.headers.get("content-length"),"6");assert.equal((await head.arrayBuffer()).byteLength,0);
    // Replacement does not disrupt current version until atomic founder publication.
    const next=await upload(code,"U",v,"video/mp4");
    actor=student;assert.equal((await get(code,"U",published.id)).status,200);assert.equal((await get(code,"U",next.id)).status,404);
    const nextReviewed=await reviewed(next);
    actor=founder;assert.equal((await patch("publish",nextReviewed)).status,409,"stale publication confirmation");
    const nextPublished=await publish(nextReviewed,published.id);actor=student;
    assert.equal((await get(code,"U",published.id)).status,404);assert.equal((await get(code,"U",nextPublished.id)).status,200);
    // Two reviewed versions competing on the same displayed active slot: exactly one succeeds.
    const candidateA=await reviewed(await upload(code,"U",v,"video/mp4"));
    const candidateB=await reviewed(await upload(code,"U",v,"video/mp4"));
    actor=founder;
    const race=await Promise.all([patch("publish",candidateA,{expectedCurrentId:nextPublished.id}),patch("publish",candidateB,{expectedCurrentId:nextPublished.id})]);
    assert.deepEqual(race.map(x=>x.status).sort(),[200,409]);
    const winner=(await race.find(x=>x.status===200).json()).version;
    // Prevent shared/per-edition ambiguity.
    const shared=await reviewed(await upload(code,"UK",v,"video/mp4"));actor=founder;
    assert.equal((await patch("publish",shared)).status,409);
    assert.equal((await patch("retire",winner)).status,200);
    const sharedPublished=await publish(shared);actor=student;
    assert.equal((await get(code,"U",sharedPublished.id)).status,200);assert.equal((await get(code,"K",sharedPublished.id)).status,200);
    // Separate exact audio slots; member URL never points at a different edition.
    const au=await publish(await reviewed(await upload(split,"U",m,"audio/mpeg")));
    const ak=await publish(await reviewed(await upload(split,"K",wav,"audio/wav")));
    actor=student;
    assert.equal((await get(split,"K",au.id)).status,404);assert.deepEqual(await bodyOf(await get(split,"U",au.id)),m);assert.deepEqual(await bodyOf(await get(split,"K",ak.id)),wav);
    actor=null;assert.equal((await get(split,"U",au.id)).status,401);
    // Same-length tampering and symlinks must fail closed rather than serve any bytes.
    const target=path.join(root,au.id+".media");
    const changed=Buffer.from(m);changed[changed.length-1]^=1;
    await writeFile(target,changed);actor=student;assert.equal((await get(split,"U",au.id)).status,503);
    assert.equal((await catalog.publishedOriginalMedia(split)).some(x=>x.edisi==="U"),false);
    await unlink(target);await symlink(mp3,target);assert.equal((await get(split,"U",au.id)).status,503);
    process.env.BC_BUKU_ORIGINAL_MEDIA="0";assert.equal((await catalog.publishedOriginalMedia(split)).length,0);
    assert.equal((await get(split,"K",ak.id)).status,503);
    // Schema-level private grants; dynamic RLS tests run against the isolated database.
    const r=await db.$queryRaw`SELECT relrowsecurity FROM pg_class WHERE oid='bc_book_media.asset'::regclass`;
    assert.equal(r[0].relrowsecurity,true);
    console.log("PASS catalog RLS, 160 exact codes, MIME/sniff/checksum, size limits, role/consent facade, preview/review/publish, replacement and edition slots, streaming GET/HEAD/ranges, tamper/symlink, disabled fallback");
  }finally{
    if(env.NODE_ENV===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=env.NODE_ENV;
    if(env.BC_BUKU_ORIGINAL_MEDIA===undefined)delete process.env.BC_BUKU_ORIGINAL_MEDIA;else process.env.BC_BUKU_ORIGINAL_MEDIA=env.BC_BUKU_ORIGINAL_MEDIA;
    if(env.BC_BUKU_ORIGINAL_MEDIA_ROOT===undefined)delete process.env.BC_BUKU_ORIGINAL_MEDIA_ROOT;else process.env.BC_BUKU_ORIGINAL_MEDIA_ROOT=env.BC_BUKU_ORIGINAL_MEDIA_ROOT;
    await rm(root,{recursive:true,force:true});await rm(scratch,{recursive:true,force:true});
  }
}
