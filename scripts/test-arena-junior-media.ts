import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdir, readFile, rm, symlink, unlink, writeFile } from "node:fs/promises"
import path from "node:path"
import { db } from "../lib/db"
import { bacaManifestMedia, mediaLessonReady, mediaRoleAllowed, bukaMediaStore, ambilMedia } from "../lib/arena-junior/media-store"
import { mediaDalamSoal, bacaIsiPelajaran, sanitasiSoal, type Soal } from "../lib/arena-junior/soal"
import { renderMediaResponse, serveJuniorMedia } from "../lib/arena-junior/media-route"
import { submitJuniorLesson } from "../lib/arena-junior/submit"
import { kesiapanPelajaran } from "../lib/arena-junior/release"
import { tahunAjaranAktual } from "../lib/arena-junior/kurikulum"
import { E2E_SESSION_COOKIE, signE2eSession } from "../lib/auth/e2e-local"

const addr = new URL(process.env.DATABASE_URL ?? "postgresql://invalid/")
assert.equal(addr.hostname, "127.0.0.1")
assert.equal(addr.pathname, "/junior_progress")
assert.equal(process.env.DIRECT_URL, process.env.DATABASE_URL)
assert.ok(!process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL_POOLED === process.env.DATABASE_URL)
assert.equal(process.env.NODE_ENV === "production", false)
assert.equal(process.env.ARENA_JUNIOR_PROGRESS_TEST, "1")
assert.equal(process.env.ARENA_JUNIOR_MEDIA_ENABLED, "true")
assert.equal(process.env.ARENA_JUNIOR_FOUNDER_PREVIEW_ENABLED, "true")
assert.equal(process.env.ARENA_JUNIOR_MEDIA_STUDENTS_ENABLED, "true")
const root = process.env.ARENA_JUNIOR_MEDIA_ROOT ?? ""
assert.match(root, /^\/tmp\/arena-junior-media-fixture-[a-z0-9-]+$/)
let tests = 0
function pass(name: string) { tests++; console.log("PASS", name) }
const audioId = "a".repeat(32), frame1 = "b".repeat(32), frame2 = "c".repeat(32)
const optionFrame1 = "d".repeat(32), optionFrame2 = "e".repeat(32)
function dummyWav() {
  // Actual container structure, but deliberately synthetic silence, NOT
  // educational speech or a music asset. Only exercises range/decode magic.
  const b = Buffer.alloc(44 + 320)
  b.write("RIFF", 0); b.writeUInt32LE(b.length - 8, 4); b.write("WAVEfmt ", 8)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write("data", 36); b.writeUInt32LE(320, 40)
  return b
}
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4S0AAAAASUVORK5CYII=", "base64")
const plain: Soal = { id: "plain", tipe: "pilih-teks", perintah: "Pilih contoh", opsi: [{ id: "a", label: "A" }, { id: "b", label: "B" }], jawaban: "a" }
const listen: Soal = { ...plain, id: "listen", tipe: "simak-audio", perintah: "Dengarkan suara.", audioClipId: audioId }
const story: Soal = { ...plain, id: "story", tipe: "cerita-gambar", perintah: "Perhatikan adegan.", storyboardFrameIds: [frame1, frame2] }
const imageChoice: Soal = { id: "private-choice", tipe: "pilih-gambar", perintah: "Pilih gambar yang cocok.",
  opsi: [{ id: "a", imageMediaId: optionFrame1 }, { id: "b", imageMediaId: optionFrame2 }], jawaban: "a" }
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex")
const manifest = { version: 1, assets: {
  [audioId]: { kind: "audio", file: audioId + ".wav", mime: "audio/wav", bytes: dummyWav().length, sha256: sha(dummyWav()) },
  [frame1]: { kind: "frame", file: frame1 + ".png", mime: "image/png", bytes: png.length, sha256: sha(png) },
  [frame2]: { kind: "frame", file: frame2 + ".png", mime: "image/png", bytes: png.length, sha256: sha(png) },
  [optionFrame1]: { kind: "frame", file: optionFrame1 + ".png", mime: "image/png", bytes: png.length, sha256: sha(png) },
  [optionFrame2]: { kind: "frame", file: optionFrame2 + ".png", mime: "image/png", bytes: png.length, sha256: sha(png) },
} }
const fixture = { versi: 1, soal: [listen, story, imageChoice, { ...plain, id: "p3" }, { ...plain, id: "p4" }] }

async function main() {
  assert.equal(await db.user.count(), 0, "disposable empty DB required")
  const makeUser = (id: string, role: "GURU" | "MURID" | "UMUM", isFounder = false) =>
    db.user.create({ data: { id, role, isFounder, supabaseId: "e2e-local-" + id, fullName: id, email: id + "@e2e.bahasacerdas.local" } })
  const founder = await makeUser("media-founder", "GURU", true)
  const teacher = await makeUser("media-teacher", "GURU")
  const child = await makeUser("media-child", "MURID")
  const ungrouped = await makeUser("media-no-class", "MURID")
  const umum = await makeUser("media-umum", "UMUM")
  const group = await db.group.create({ data: { name: "fixture", grade: "I", teacherId: teacher.id, accessCode: "MTEST", tahunAjaran: tahunAjaranAktual() } })
  await db.groupMember.create({ data: { userId: child.id, groupId: group.id } })
  const make = (id: string, grade: "K1" | "K2", stageOrder: number, lessonOrder: number, content: object) =>
    db.arenaJuniorLesson.create({ data: { id, grade, stageOrder, stageTitle: grade, unitOrder: 1, unitTitle: "synthetic", lessonOrder, title: id, lessonType: "fixture", questionCount: (content as {soal: unknown[]}).soal.length, sourceKey: `stage_0${stageOrder}_unit_01_lesson_0${lessonOrder}`, content: JSON.parse(JSON.stringify(content)) } })
  const first = await make("media-first", "K1", 2, 1, fixture)
  const next = await make("media-next", "K1", 2, 2, fixture)
  const higher = await make("media-higher", "K2", 3, 1, fixture)
  const other = await make("media-other", "K2", 3, 2, { versi: 1, soal: Array.from({ length: 5 }, (_, i) => ({...plain, id: "plain-" + i})) })

  assert.equal((await kesiapanPelajaran({
    ...first, unitOrder: 5, lessonOrder: 1, sourceKey: "stage_02_unit_05_lesson_01",
    content: { versi: 1, soal: Array.from({length:5}, (_,i)=>({...plain,id:"p"+i})) }, questionCount: 5,
  }, founder)).reason, "media-wajib-belum-ada")
  assert.ok(bacaIsiPelajaran(fixture))
  assert.equal(bacaIsiPelajaran({ versi: 1, soal: [{ ...listen, sorot: "text fallback" }] }), null)
  assert.equal(bacaIsiPelajaran({ versi: 1, soal: [{ ...listen, audioClipId: "../secret" }] }), null)
  assert.equal(bacaIsiPelajaran({ versi: 1, soal: [{ ...story, storyboardFrameIds: [frame1, frame1] }] }), null)
  const serialized = JSON.stringify(sanitasiSoal([{ ...listen, transcript: "PRIVATE_TRANSCRIPT", jawaban: "a" } as Soal]))
  assert.ok(!serialized.includes("PRIVATE_TRANSCRIPT") && !serialized.includes("jawaban"))
  assert.deepEqual(mediaDalamSoal(fixture.soal).map(r => r.id), [audioId, frame1, frame2, optionFrame1, optionFrame2])
  pass("schema and client DTO reject text fallback/path/duplicate frames; transcript and answers stripped")

  // Old public options continue unchanged; private ones need only an opaque
  // reference, not a public image path or a text label giving the answer.
  const legacy = { ...imageChoice, opsi: [{id:"a",gambar:"/junior/soal/bola.png"}, {id:"b",gambar:"/junior/soal/buku.png"}] }
  assert.ok(bacaIsiPelajaran({versi:1,soal:[imageChoice]}))
  assert.ok(bacaIsiPelajaran({versi:1,soal:[legacy]}))
  assert.equal(sanitasiSoal([legacy])[0].opsi[0].gambar, "/junior/soal/bola.png")
  assert.equal(bacaIsiPelajaran({versi:1,soal:[{...imageChoice,opsi:[{...imageChoice.opsi[0], gambar: "/fallback.png"},imageChoice.opsi[1]]}]}), null)
  assert.equal(bacaIsiPelajaran({versi:1,soal:[{...imageChoice,opsi:[{...imageChoice.opsi[0], imageMediaId: "../secret.png"},imageChoice.opsi[1]]}]}), null)
  assert.equal(bacaIsiPelajaran({versi:1,soal:[{...imageChoice,opsi:[imageChoice.opsi[0],{id:"b",imageMediaId:optionFrame1}]}]}), null)
  const cleaned = sanitasiSoal([{...imageChoice,opsi:[{...imageChoice.opsi[0], file: "/private/answer.png", isCorrect: true},imageChoice.opsi[1]]} as Soal])
  assert.deepEqual(cleaned[0].opsi[0], {id:"a",imageMediaId:optionFrame1})
  assert.ok(!JSON.stringify(cleaned).includes("jawaban"))
  assert.equal(await mediaLessonReady([imageChoice], child, {}), false)
  assert.ok(await mediaLessonReady([legacy], child, {}))
  assert.ok(await mediaLessonReady([imageChoice], child))
  pass("private option-only images need flag+file, legacy public images unchanged, duplicate/path/dual public fallback and key leaks rejected")

  assert.ok(bacaManifestMedia(manifest))
  assert.equal(bacaManifestMedia({ ...manifest, transcript: "secret" }), null)
  assert.equal(bacaManifestMedia({ version: 1, assets: { [audioId]: { ...manifest.assets[audioId], file: "../gross.wav" } } }), null)
  assert.equal(bacaManifestMedia({ version: 1, assets: { [audioId]: { ...manifest.assets[audioId], mime: "text/html" } } }), null)
  assert.equal(await bukaMediaStore({ ARENA_JUNIOR_MEDIA_ROOT: path.join(process.cwd(), "public") }), null)
  pass("strict manifest rejects traversal, wrong MIME, transcript fields, public root")

  const manifestFile = path.join(root, "manifest.json")
  const manifestBytes = await readFile(manifestFile)
  const expectedPin = sha(manifestBytes)
  const pinEnv = { ...process.env, ARENA_JUNIOR_MEDIA_REQUIRE_MANIFEST_PIN: "true",
    ARENA_JUNIOR_MEDIA_MANIFEST_SHA256: expectedPin }
  assert.ok(await bukaMediaStore(pinEnv))
  assert.equal(await bukaMediaStore({ ...pinEnv, ARENA_JUNIOR_MEDIA_MANIFEST_SHA256: undefined }), null)
  assert.equal(await bukaMediaStore({ ...pinEnv, ARENA_JUNIOR_MEDIA_MANIFEST_SHA256: "malformed" }), null)
  assert.equal(await bukaMediaStore({ ...pinEnv, ARENA_JUNIOR_MEDIA_MANIFEST_SHA256: "0".repeat(64) }), null)
  assert.ok(await bukaMediaStore({ ...pinEnv, ARENA_JUNIOR_MEDIA_REQUIRE_MANIFEST_PIN: undefined }))
  assert.equal(await bukaMediaStore({ ...pinEnv, ARENA_JUNIOR_MEDIA_REQUIRE_MANIFEST_PIN: undefined,
    ARENA_JUNIOR_MEDIA_MANIFEST_SHA256: "0".repeat(64) }), null)
  // Exact byte digest pins a revision even if parsed JSON remains identical.
  await writeFile(manifestFile, Buffer.concat([manifestBytes, Buffer.from("\n")]))
  assert.equal(await bukaMediaStore(pinEnv), null)
  assert.equal(await mediaLessonReady([imageChoice], child, pinEnv), false)
  if (process.env.ARENA_JUNIOR_MEDIA_REQUIRE_MANIFEST_PIN === "true") {
    const tamperedReq = new Request(`http://127.0.0.1/api/arena-junior/pelajaran/${first.id}/media/${optionFrame1}?revision=${encodeURIComponent(first.updatedAt.toISOString())}&percobaan=1`)
    assert.equal((await serveJuniorMedia(tamperedReq, first.id, optionFrame1, child)).status, 404)
  }
  await writeFile(manifestFile, manifestBytes)
  assert.ok(await bukaMediaStore(pinEnv))
  pass("independent manifest pin optional, required missing/malformed/wrong or changed exact bytes fail closed")

  assert.equal(mediaRoleAllowed(founder, {}), false)
  assert.ok(!mediaRoleAllowed(teacher))
  assert.ok(!mediaRoleAllowed(umum))
  assert.ok(mediaRoleAllowed(child))
  assert.equal(await mediaLessonReady([plain], child, {}), true)
  assert.equal(await mediaLessonReady([listen], founder, {}), false)
  assert.equal(await mediaLessonReady([listen], teacher), false)
  assert.equal(await mediaLessonReady([listen], child), true)
  assert.equal(await mediaLessonReady([story], founder), true)
  pass("flags fail closed; founder and synthetic enrolled child role allowed, plain lessons unaffected")

  const store = await bukaMediaStore()
  assert.ok(store)
  const data = await ambilMedia(store, { id: audioId, kind: "audio" })
  assert.ok(data)
  assert.equal(sha(data.bytes), sha(dummyWav()))
  assert.equal(await ambilMedia(store, { id: audioId, kind: "frame" }), null)
  const res = renderMediaResponse(data, "bytes=0-9")
  assert.equal(res.status, 206)
  assert.equal(res.headers.get("Content-Range"), "bytes 0-9/" + data.bytes.length)
  assert.equal((await res.arrayBuffer()).byteLength, 10)
  assert.equal(renderMediaResponse(data, "bytes=1-3,5-8").status, 416)
  assert.equal(renderMediaResponse(data, "bytes=-10").status, 206)
  assert.equal((await renderMediaResponse(data, null, true).arrayBuffer()).byteLength, 0)
  assert.ok(res.headers.get("Cache-Control")?.includes("no-store"))
  pass("verified bytes, MIME/kind, single/suffix range and HEAD, no-store")

  const req = (lesson: typeof first, id = audioId, rev = lesson.updatedAt.toISOString(), attempt = "1", range?: string) =>
    new Request(`http://127.0.0.1/api/arena-junior/pelajaran/${lesson.id}/media/${id}?revision=${encodeURIComponent(rev)}&percobaan=${attempt}`, { headers: range ? { Range: range } : {} })
  const check = async (lesson: typeof first, user: typeof child | null, expected: number, id = audioId, rev = lesson.updatedAt.toISOString(), attempt = "1") => {
    assert.equal((await serveJuniorMedia(req(lesson, id, rev, attempt), lesson.id, id, user)).status, expected)
  }
  await check(first, null, 404)
  await check(first, teacher, 404)
  await check(first, umum, 404)
  await check(first, ungrouped, 404)
  await check(first, child, 200)
  await check(first, founder, 200)
  await check(first, child, 404, "f".repeat(32))
  await check(first, child, 200, optionFrame1)
  await check(first, ungrouped, 404, optionFrame1)
  await check(other, founder, 404, optionFrame1)
  await check(next, child, 404)
  await check(higher, child, 404)
  await check(other, founder, 404)
  await check(first, founder, 404, audioId, "2000-01-01T00:00:00.000Z")
  await check(first, child, 404, audioId, first.updatedAt.toISOString(), "2")
  pass("session/role/grade/lesson membership/prerequisite/revision/attempt and opaque ID checked")

  // Missing, symlinked and tampered bytes must fail closed.
  const file = path.join(root, audioId + ".wav")
  const original = await readFile(file)
  await unlink(file)
  assert.equal(await mediaLessonReady([listen], child), false)
  await check(first, child, 404)
  await symlink(path.join(root, frame1 + ".png"), file)
  assert.equal(await ambilMedia(store, { id: audioId, kind: "audio" }), null)
  await unlink(file)
  await writeFile(file, Buffer.from(original).fill(0, 45, 50).fill(1, 50, 60))
  assert.equal(await mediaLessonReady([listen], child), false)
  const bad = await submitJuniorLesson(child, first.id, { jawaban: { listen: "a", story: "a" }, percobaan: 1, revision: first.updatedAt.toISOString() })
  assert.equal(bad.status, 409)
  assert.equal(await db.arenaJuniorProgress.count(), 0)
  await writeFile(file, original)
  assert.equal(await mediaLessonReady([listen], child), true)
  pass("missing/symlink/hash mismatch denied; bad media cannot award progress")
  const privateOptionFile = path.join(root, optionFrame1 + ".png")
  await unlink(privateOptionFile)
  assert.equal(await mediaLessonReady([imageChoice], child), false)
  await check(first, child, 404, optionFrame1)
  const missingOptionSubmit = await submitJuniorLesson(child, first.id, {jawaban:{},percobaan:1,revision:first.updatedAt.toISOString()})
  assert.equal(missingOptionSubmit.status, 409)
  assert.equal(await db.arenaJuniorProgress.count(), 0)
  await writeFile(privateOptionFile, png)
  pass("missing private option frame blocks readiness, media response, and scoring")

  if (process.env.ARENA_JUNIOR_PROGRESS_HTTP_URL) {
    const base = new URL(process.env.ARENA_JUNIOR_PROGRESS_HTTP_URL)
    assert.equal(base.protocol, "http:"); assert.equal(base.hostname, "127.0.0.1")
    const headers = { Cookie: E2E_SESSION_COOKIE + "=" + signE2eSession(child.supabaseId) }
    const audio = new URL(req(first).url, base)
    audio.port = base.port
    const anonymous = await fetch(audio)
    assert.equal(anonymous.status, 404)
    const actual = await fetch(audio, { headers: { ...headers, Range: "bytes=0-11" } })
    assert.equal(actual.status, 206)
    assert.equal(actual.headers.get("Content-Type"), "audio/wav")
    assert.equal((await actual.arrayBuffer()).byteLength, 12)
    const head = await fetch(audio, { method: "HEAD", headers })
    assert.equal(head.status, 200)
    assert.equal(head.headers.get("Content-Length"), String(original.length))
    assert.equal((await head.arrayBuffer()).byteLength, 0)
    assert.ok(head.headers.get("Cache-Control")?.includes("no-store"))
    const lockedAudio = new URL(req(next).url, base); lockedAudio.port = base.port
    assert.equal((await fetch(lockedAudio, { headers })).status, 404)
    const optionUrl = new URL(req(first,optionFrame1).url,base); optionUrl.port=base.port
    const optionRes = await fetch(optionUrl,{headers})
    assert.equal(optionRes.status,200)
    assert.equal(optionRes.headers.get("Content-Type"),"image/png")
    assert.equal(sha(Buffer.from(await optionRes.arrayBuffer())),sha(png))
    const wrongHeaders = {Cookie:E2E_SESSION_COOKIE+"="+signE2eSession(ungrouped.supabaseId)}
    assert.equal((await fetch(optionUrl,{headers:wrongHeaders})).status,404)
    assert.equal((await fetch(optionUrl)).status,404)
    pass("HTTP actual media route anonymous/ungrouped 404, authenticated audio 206/HEAD, private option image 200, locked asset 404")
  }
  console.log(`PASS_TOTAL=${tests}`)
}

async function run() {
  // mkdir without recursive ensures no existing mount is accidentally touched.
  await mkdir(root)
  try {
    await writeFile(path.join(root, "manifest.json"), JSON.stringify(manifest))
    await writeFile(path.join(root, audioId + ".wav"), dummyWav())
    await writeFile(path.join(root, frame1 + ".png"), png)
    await writeFile(path.join(root, frame2 + ".png"), png)
    await writeFile(path.join(root, optionFrame1 + ".png"), png)
    await writeFile(path.join(root, optionFrame2 + ".png"), png)
    await main()
  } finally { await rm(root, { recursive: true, force: true }) }
}
run().catch(e => { console.error(e); process.exitCode = 1 }).finally(() => db.$disconnect())
