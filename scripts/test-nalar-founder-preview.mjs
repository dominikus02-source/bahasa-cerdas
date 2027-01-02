import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, mkdir, writeFile, symlink, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { createHash } from "node:crypto"
import { previewAllowed, parseSingleRange, serveNalarPreview } from "../lib/nalar/preview-gate.mjs"
const sha = x => createHash("sha256").update(x).digest("hex")
const user = { id: "fixture-founder", isFounder: true }
async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), "nalar-preview-test-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(path.join(root, "dist", "assets"), { recursive: true })
  const data = { "index.html": "<!DOCTYPE html><title>Mock</title>", "levels.mjs": "export const fixture = true;", "assets/audio.mp3": "0123456789" }
  const files = {}
  for (const [k, v] of Object.entries(data)) {
    await writeFile(path.join(root, "dist", k), v)
    files[k] = { size: Buffer.byteLength(v), sha256: sha(v) }
  }
  const manifest = JSON.stringify({ version: "nalar-2027-01-02-v07-40", files })
  await writeFile(path.join(root, "manifest.json"), manifest)
  return { root, data, env: { NALAR_FOUNDER_PREVIEW_ENABLED: "true", NALAR_PREVIEW_ROOT: root, NALAR_PREVIEW_MANIFEST_SHA256: sha(manifest) } }
}
test("default closed, login and explicit founder required, valid settings necessary", async t => {
  const f = await fixture(t)
  for (const other of [null, { id: "fixture", role: "ADMIN", isFounder: false }, { id: "fixture", role: "MURID", isFounder: false }, { id: "fixture", isFounder: "true" }]) {
    assert.equal(previewAllowed(other, f.env), false)
    assert.equal((await serveNalarPreview({ user: other, env: f.env, segments: ["index.html"] })).status, 404)
  }
  assert.equal(previewAllowed(user, { ...f.env, NALAR_FOUNDER_PREVIEW_ENABLED: "false" }), false)
  assert.equal(previewAllowed(user, { ...f.env, NALAR_PREVIEW_MANIFEST_SHA256: "" }), false)
  assert.equal(previewAllowed(user, f.env), true)
})
test("founder serves only byte-authenticated private asset; restrictive headers", async t => {
  const f = await fixture(t)
  const res = await serveNalarPreview({ user, env: f.env, segments: ["index.html"] })
  assert.equal(res.status, 200)
  assert.equal(await res.text(), f.data["index.html"])
  assert.match(res.headers.get("cache-control"), /no-store/)
  assert.match(res.headers.get("content-security-policy"), /connect-src 'none'/)
  assert.equal(res.headers.get("x-frame-options"), "DENY")
  assert.equal((await serveNalarPreview({ user, env: f.env, segments: ["levels.mjs"], head: true })).status, 200)
  for (const segments of [["manifest.json"], ["..", "manifest.json"], ["%2e%2e", "manifest.json"], ["assets", "..", "index.html"], ["assets/audio.mp3"], ["README.txt"]]) {
    assert.equal((await serveNalarPreview({ user, env: f.env, segments })).status, 404, segments.join("/"))
  }
})
test("pin, size/hash, symlink and public directory checks fail closed", async t => {
  const f = await fixture(t)
  assert.equal((await serveNalarPreview({ user, env: { ...f.env, NALAR_PREVIEW_MANIFEST_SHA256: "a".repeat(64) }, segments: ["index.html"] })).status, 404)
  assert.equal((await serveNalarPreview({ user, env: f.env, segments: ["index.html"], publicRoot: f.root })).status, 404)
  await writeFile(path.join(f.root, "dist", "levels.mjs"), f.data["levels.mjs"].replace("true", "null"))
  assert.equal((await serveNalarPreview({ user, env: f.env, segments: ["levels.mjs"] })).status, 404)
  await rm(path.join(f.root, "dist", "index.html"))
  await symlink(path.join(f.root, "manifest.json"), path.join(f.root, "dist", "index.html"))
  assert.equal((await serveNalarPreview({ user, env: f.env, segments: ["index.html"] })).status, 404)
})
test("single range audio and HEAD, invalid range returns 416", async t => {
  const f = await fixture(t)
  assert.deepEqual(parseSingleRange("bytes=2-4", 10), [2,4])
  assert.deepEqual(parseSingleRange("bytes=-3", 10), [7,9])
  assert.equal(parseSingleRange("bytes=0-1,3-4", 10), false)
  const res = await serveNalarPreview({ user, env: f.env, segments: ["assets", "audio.mp3"], range: "bytes=2-4" })
  assert.equal(res.status, 206); assert.equal(res.headers.get("content-range"), "bytes 2-4/10"); assert.equal(await res.text(), "234")
  assert.equal((await serveNalarPreview({ user, env: f.env, segments: ["assets", "audio.mp3"], range: "bytes=99-" })).status, 416)
})


test("founder entry is independent of Arena Junior and guarded on the server", async () => {
  const { readFile } = await import("node:fs/promises");
  const root = new URL("../", import.meta.url);
  const read = file => readFile(new URL(file, root), "utf8");
  const card = await read("components/admin/NalarFounderCard.tsx");
  const page = await read("app/nalar/page.tsx");
  assert.match(page, /redirect\(loginUrlWithNext\("\/nalar"\)\)/);
  assert.match(card, /if \(!previewAllowed\(user\)\) return null/);
  assert.match(card, /href="\/nalar"/);
  assert.doesNotMatch(card, /use client/);
  assert.match(page, /if \(!previewAllowed\(user\)\) notFound\(\)/);
  assert.match(page, /href="\/api\/junior\/nalar-preview\/index\.html"/);
  assert.match(page, /href="\/guru\/beranda"/);
  for (const file of ["app/(dashboard)/guru/beranda/page.tsx", "app/(dashboard)/admin/executive/page.tsx", "app/(dashboard)/admin/arena/page.tsx"]) assert.match(await read(file), /<NalarFounderCard user=\{user\}/);
});

test("separate teacher practice default closed; explicit roles and config required", async t => {
  const {teacherAllowed,serveNalarTeacher}=await import("../lib/nalar/preview-gate.mjs");
  const f=await fixture(t)
  const manifest=JSON.parse(await (await import("node:fs/promises")).readFile(path.join(f.root,"manifest.json"),"utf8"))
  manifest.version="nalar-2027-01-02-v22-guru"
  const bytes=JSON.stringify(manifest)
  await writeFile(path.join(f.root,"manifest.json"),bytes)
  const env={NALAR_TEACHER_PRACTICE_ENABLED:"true",NALAR_TEACHER_ROOT:f.root,NALAR_TEACHER_MANIFEST_SHA256:sha(bytes)}
  const guru={id:"synthetic-teacher",role:"GURU",isFounder:false}
  assert.equal(teacherAllowed(guru,env),true)
  assert.equal(teacherAllowed(user,env),true)
  for(const other of [null,{id:"m",role:"MURID",isFounder:false},{id:"u",role:"UMUM",isFounder:false},{id:"a",role:"ADMIN",isFounder:false},{id:"g",role:"guru"},{id:"",role:"GURU"}]) {
    assert.equal(teacherAllowed(other,env),false)
    for(const segments of [["index.html"],["levels.mjs"],["assets","audio.mp3"]]) assert.equal((await serveNalarTeacher({user:other,env,segments})).status,404)
  }
  assert.equal(teacherAllowed(guru,{...env,NALAR_TEACHER_PRACTICE_ENABLED:"false"}),false)
  assert.equal(previewAllowed(guru,env),false)
  assert.equal(teacherAllowed(guru,f.env),false)
  const html=await serveNalarTeacher({user:guru,env,segments:["index.html"]})
  assert.equal(html.status,200);assert.equal(await html.text(),f.data["index.html"])
  assert.match(html.headers.get("cache-control"),/no-store/);assert.match(html.headers.get("content-security-policy"),/connect-src 'none'/)
  assert.equal((await serveNalarTeacher({user:guru,env,segments:["assets","audio.mp3"],range:"bytes=2-4"})).status,206)
  assert.equal((await serveNalarTeacher({user:guru,env,segments:["manifest.json"]})).status,404)
  assert.equal((await serveNalarTeacher({user:guru,env,segments:["..","manifest.json"]})).status,404)
  assert.equal((await serveNalarTeacher({user:guru,env:{...env,NALAR_TEACHER_MANIFEST_SHA256:"a".repeat(64)},segments:["index.html"]})).status,404)
  assert.equal((await serveNalarTeacher({user:guru,env,segments:["index.html"],publicRoot:f.root})).status,404)
  await writeFile(path.join(f.root,"dist","levels.mjs"),"tampered")
  assert.equal((await serveNalarTeacher({user:guru,env,segments:["levels.mjs"]})).status,404)
})

test("teacher path and asset route share server gate; not a Junior release", async () => {
  const {readFile}=await import("node:fs/promises")
  const read=file=>readFile(new URL("../"+file,import.meta.url),"utf8")
  const page=await read("app/nalar/guru/page.tsx"), card=await read("components/guru/NalarTeacherCard.tsx"), route=await read("app/api/nalar/practice/[...asset]/route.ts"), content=await read("components/guru/NalarTeacherContent.tsx"), canonical=await read("app/nalar/page.tsx")
  assert.match(page,/if \(!teacherAllowed\(user\)\) notFound\(\)/)
  assert.match(content,/href="\/api\/nalar\/practice\/index\.html"/)
  assert.match(canonical,/if \(!?teacherAllowed\(user\)\) return <NalarTeacherContent \/>/)
  assert.match(page,/return <NalarTeacherContent \/>/)
  assert.match(card,/if \(!teacherAllowed\(user\)\) return null/)
  assert.match(route,/await getUser\(\)/)
  assert.match(route,/return serveNalarTeacher\(\{ user,/)
  assert.doesNotMatch(page+card+route,/ARENA_JUNIOR_RELEASE_READY|ARENA_AUDIENCE_CURATION_ENABLED/)
})
