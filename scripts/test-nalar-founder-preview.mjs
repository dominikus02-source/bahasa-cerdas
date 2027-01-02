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
