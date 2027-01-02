/** Isolated PostgreSQL integration test. Never run on a real environment. */
import assert from "node:assert/strict"
import { db } from "../lib/db"
import { E2E_SESSION_COOKIE, signE2eSession } from "../lib/auth/e2e-local"
import { submitJuniorLesson, bacaSubmitInput } from "../lib/arena-junior/submit"
import { acakOpsi, benihPercobaan, bacaIsiPelajaran, sanitasiSoal, type Soal } from "../lib/arena-junior/soal"
import { tahunAjaranAktual, pilihJenjangTerverifikasi, aksesArenaJunior, pelajaranTerbuka, statusAksesPelajaran, ambilKurikulum, punyaKelasJuniorAktif } from "../lib/arena-junior/kurikulum"

const url = new URL(process.env.DATABASE_URL ?? "postgresql://invalid/")
assert.equal(url.hostname, "127.0.0.1")
assert.equal(url.pathname, "/junior_progress")
assert.equal(process.env.DIRECT_URL, process.env.DATABASE_URL)
assert.ok(!process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL_POOLED === process.env.DATABASE_URL)
assert.equal(process.env.NODE_ENV === "production", false)
assert.equal(process.env.ARENA_JUNIOR_PROGRESS_TEST, "1")

const allTests: string[] = []
function ok(s: string, f: () => unknown) { f(); allTests.push(s); console.log("PASS", s) }
const year = tahunAjaranAktual()
const source = (stage: number, unit: number, order: number) =>
  `stage_${String(stage).padStart(2,"0")}_unit_${String(unit).padStart(2,"0")}_lesson_${String(order).padStart(2,"0")}`
const soal: Soal[] = [
  { id: "q1", tipe: "pilih-teks", perintah: "Pilih nama hewan", opsi: [{ id: "a", label: "kucing" }, { id: "b", label: "batu" }], jawaban: "a" },
  { id: "q2", tipe: "pilih-teks", perintah: "Pilih nama buah", opsi: [{ id: "a", label: "meja" }, { id: "b", label: "mangga" }], jawaban: "b" },
  { id: "q3", tipe: "pilih-teks", perintah: "Pilih benda", opsi: [{ id: "a", label: "berlari" }, { id: "b", label: "buku" }], jawaban: "b" },
  { id: "q4", tipe: "pilih-teks", perintah: "Pilih kegiatan", opsi: [{ id: "a", label: "membaca" }, { id: "b", label: "pensil" }], jawaban: "a" },
  { id: "q5", tipe: "pilih-teks", perintah: "Pilih warna", opsi: [{ id: "a", label: "botol" }, { id: "b", label: "merah" }], jawaban: "b" },
]
const content = { versi: 1, soal }
async function main() {
  assert.equal(await db.user.count(), 0, "DB fixture must be empty")
  ok("batas tahun ajaran WIB", () => {
    assert.equal(tahunAjaranAktual(new Date("2026-06-30T16:59:59Z")), "2025/2026")
    assert.equal(tahunAjaranAktual(new Date("2026-06-30T17:00:00Z")), "2026/2027")
  })
  const mem = (grade: string, tahunAjaran: string | null, isActive = true) => ({ group: { grade, tahunAjaran, isActive } })
  ok("keanggotaan aktual tunggal, lama dan nonaktif tidak menentukan jenjang", () => {
    assert.equal(pilihJenjangTerverifikasi([mem("I", year), mem("VI", "1999/2000"), mem("V", year, false)], year), "K1")
    assert.equal(pilihJenjangTerverifikasi([mem("I", year), mem("I", year)], year), "K1")
    assert.equal(pilihJenjangTerverifikasi([mem("I", null)], year), null)
    assert.equal(pilihJenjangTerverifikasi([mem("I", year), mem("VII", year)], year), null)
    assert.equal(pilihJenjangTerverifikasi([mem("I", year), mem("II", year)], year), null)
  })
  ok("masukan malformed ditolak, percobaan harus angka integer", () => {
    for (const x of [null, [], {}, { jawaban: {}, percobaan: true, revision: "x".repeat(24) }, { jawaban: [], percobaan: 1, revision: "x".repeat(24) }, { jawaban: {}, percobaan: 1 }]) {
      assert.equal(bacaSubmitInput(x), null)
    }
  })
  ok("kunci nested/field asing tidak menyeberang ke klien", () => {
    const q = { ...soal[0], correct: "a", opsi: [{ ...soal[0].opsi[0], benar: true }, soal[0].opsi[1]] }
    const aman = JSON.stringify(sanitasiSoal([q]))
    assert.ok(!aman.includes("correct") && !aman.includes("benar") && !aman.includes("jawaban"))
    assert.equal(bacaIsiPelajaran({ versi: 1, soal: [soal[0], soal[0]] }), null)
    assert.equal(bacaIsiPelajaran({ versi: 1, soal: [{ ...soal[0], opsi: [soal[0].opsi[0], soal[0].opsi[0]] }] }), null)
  })

  const makeUser = (id: string, role: "GURU" | "MURID" | "UMUM") => db.user.create({ data: { id, supabaseId: "e2e-local-" + id, email: id + "@e2e.bahasacerdas.local", fullName: id, role } })
  const guru = await makeUser("test-guru", "GURU")
  const murid = await makeUser("test-murid", "MURID")
  const umum = await makeUser("test-umum", "UMUM")
  const tanpa = await makeUser("test-tanpa-kelas", "MURID")
  await db.arenaJuniorAkun.create({ data: { userId: tanpa.id, emailSintetis: "fixture@junior.bahasacerdas.local", dibuatOlehId: guru.id } })
  assert.equal(await punyaKelasJuniorAktif(tanpa.id), true)
  assert.equal((await aksesArenaJunior(tanpa)).mode, "butuh-kelas")
  const group = await db.group.create({ data: { id: "kelas-k1", name: "Fixture K1", grade: "I", tahunAjaran: year, accessCode: "TEST1", teacherId: guru.id } })
  await db.groupMember.create({ data: { groupId: group.id, userId: murid.id } })
  const makeLesson = (id: string, grade: "TK" | "K1" | "K2", stageOrder: number, lessonOrder: number, unitOrder = 1) =>
    db.arenaJuniorLesson.create({ data: {
      id, grade, stageOrder, stageTitle: grade, unitOrder, unitTitle: "Fixture Unit", lessonOrder,
      sourceKey: source(stageOrder, unitOrder, lessonOrder),
      title: id, lessonType: "wordChoice", questionCount: soal.length, xpReward: 50, content,
    } })
  const first = await makeLesson("first", "K1", 2, 1)
  const second = await makeLesson("second", "K1", 2, 2)
  const lower = await makeLesson("lower", "TK", 1, 2)
  const higher = await makeLesson("higher", "K2", 3, 1)

  const request = (u: typeof murid, lesson: typeof first, attempt = 1, correct = true) => ({
    jawaban: Object.fromEntries(acakOpsi(soal, benihPercobaan(u.id, lesson.id, attempt)).map((q) => [
      q.id, correct ? q.jawaban : q.opsi.find((o) => o.id !== q.jawaban)!.id,
    ])),
    percobaan: attempt,
    revision: lesson.updatedAt.toISOString(),
  })
  const access = await aksesArenaJunior(murid, "K6")
  ok("jenjang URL palsu diabaikan", () => assert.deepEqual(access, { mode: "murid", grade: "K1" }))
  assert.equal(await pelajaranTerbuka(db, murid.id, access, first), true)
  assert.equal(await pelajaranTerbuka(db, murid.id, access, second), false)
  let curriculum = await ambilKurikulum(murid.id, "K1")
  assert.equal(curriculum.stages.flatMap((s) => s.units.flatMap((u) => u.lessons)).find(l => l.id === "second")?.locked, true)
  ok("kunci peta dan server konsisten", () => {})

  assert.equal((await submitJuniorLesson(murid, second.id, request(murid, second))).status, 403)
  assert.equal((await submitJuniorLesson(murid, higher.id, request(murid, higher))).status, 403)
  assert.equal((await submitJuniorLesson(tanpa, first.id, request(tanpa, first))).status, 403)
  assert.equal((await submitJuniorLesson(umum, first.id, request(umum, first))).status, 403)
  assert.equal((await submitJuniorLesson(murid, first.id, { ...request(murid, first), jawaban: { q1: "forged", q2: "a" } })).status, 400)
  assert.equal((await submitJuniorLesson(murid, first.id, { ...request(murid, first), jawaban: { q1: "a", q2: "b", extra: "c" } })).status, 400)
  assert.equal((await submitJuniorLesson(murid, first.id, { ...request(murid, first), revision: "1999-01-01T00:00:00.000Z" })).status, 409)
  assert.equal(await db.arenaJuniorProgress.count(), 0)
  ok("locked, higher, no class, UMUM, malformed and stale revision: no writes", () => {})

  const preview = await submitJuniorLesson(guru, second.id, request(guru, second))
  assert.equal(preview.status, 200)
  assert.equal(preview.body.pratinjau, true)
  assert.equal(preview.body.xpDiberikan, 0)
  assert.equal(await db.arenaJuniorProgress.count(), 0)
  ok("guru preview grades but writes no progress/XP", () => {})

  // Simultaneous HTTP-equivalent submits employ actual serializable PostgreSQL
  // transactions, not a mocked repository. One submission wins.
  const results = await Promise.all(Array.from({ length: 6 }, () => submitJuniorLesson(murid, first.id, request(murid, first))))
  assert.equal(results.filter((r) => r.status === 200).length, 1)
  assert.equal(results.filter((r) => r.status === 409).length, 5)
  const progress = await db.arenaJuniorProgress.findUniqueOrThrow({ where: { userId_lessonId: { userId: murid.id, lessonId: first.id } } })
  assert.equal(progress.attempts, 1)
  assert.equal(progress.xpEarned, 50)
  assert.equal(progress.completed, true)
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: murid.id } })).xp, 50)
  ok("6 submit paralel: 1 sukses, 5 konflik, XP +50 tepat satu kali", () => {})

  assert.equal((await submitJuniorLesson(murid, first.id, request(murid, first))).status, 409)
  const replay = await submitJuniorLesson(murid, first.id, request(murid, first, 2, false))
  assert.equal(replay.status, 200)
  assert.equal(replay.body.xpDiberikan, 0)
  const repeated = await db.arenaJuniorProgress.findUniqueOrThrow({ where: { userId_lessonId: { userId: murid.id, lessonId: first.id } } })
  assert.equal(repeated.attempts, 2)
  assert.equal(repeated.bestScore, 100)
  assert.equal(repeated.stars, 3)
  assert.equal(repeated.completedAt?.toISOString(), progress.completedAt?.toISOString())
  assert.equal(repeated.completed, true)
  ok("retry stale and replay low-score retain best/stars/first completion, no repeated XP", () => {})

  assert.equal(await pelajaranTerbuka(db, murid.id, access, second), true)
  curriculum = await ambilKurikulum(murid.id, "K1")
  assert.equal(curriculum.ringkasan.pelajaranBerikutnya, second.id)
  assert.equal((await submitJuniorLesson(murid, lower.id, request(murid, lower))).status, 403)
  assert.equal(await statusAksesPelajaran(db, murid.id, access, lower), "pendamping")
  const guruTk = await submitJuniorLesson(guru, lower.id, request(guru, lower))
  assert.equal(guruTk.status, 200)
  assert.equal(guruTk.body.xpDiberikan, 0)
  const childK2 = await makeUser("test-murid-k2", "MURID")
  const groupK2 = await db.group.create({ data: { name: "Fixture K2", grade: "II", tahunAjaran: year, accessCode: "TESTK2", teacherId: guru.id } })
  await db.groupMember.create({ data: { groupId: groupK2.id, userId: childK2.id } })
  // A valid SD lower-grade lesson is remedial, not current progression.
  assert.equal((await submitJuniorLesson(childK2, second.id, request(childK2, second))).status, 200)
  curriculum = await ambilKurikulum(childK2.id, "K2")
  assert.equal(curriculum.ringkasan.xpTerkumpul, 0)
  assert.equal(curriculum.ringkasan.xpSemuaJenjang, 50)
  ok("next opens; SD remediation separate; TK child denied scoring and preview no writes", () => {})

  // Prove settlement rollback with a synthetic trigger forcing the XP UPDATE
  // to fail after progress upsert. Remove trigger within the disposable DB.
  await db.$executeRawUnsafe('CREATE FUNCTION fail_fixture_xp() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION \'fixture XP failure\'; END; $$')
  await db.$executeRawUnsafe('CREATE TRIGGER fail_fixture_xp BEFORE UPDATE OF xp ON "User" FOR EACH ROW EXECUTE FUNCTION fail_fixture_xp()')
  try {
    await assert.rejects(submitJuniorLesson(murid, second.id, request(murid, second)))
  } finally {
    await db.$executeRawUnsafe('DROP TRIGGER fail_fixture_xp ON "User"')
    await db.$executeRawUnsafe('DROP FUNCTION fail_fixture_xp()')
  }
  assert.equal(await db.arenaJuniorProgress.findUnique({ where: { userId_lessonId: { userId: murid.id, lessonId: second.id } } }), null)
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: murid.id } })).xp, 50)
  assert.equal((await submitJuniorLesson(murid, second.id, request(murid, second))).status, 200)
  ok("XP failure rolls back progress; retry settles both atomically", () => {})

  // Full planned sequence exists even when DB omits a slot. Check a missing
  // first node, malformed middle node and stale historic bypass progress.
  const gapUser = await makeUser("test-gap", "MURID")
  const gapGroup = await db.group.create({ data: { name: "Fixture K3", grade: "III", tahunAjaran: year, accessCode: "TESTK3", teacherId: guru.id } })
  await db.groupMember.create({ data: { groupId: gapGroup.id, userId: gapUser.id } })
  const makeGap = (id: string, unitOrder: number, lessonOrder: number, valid: boolean) => db.arenaJuniorLesson.create({
    data: { id, grade: "K3", stageOrder: 4, stageTitle: "Fixture K3", unitOrder, unitTitle: "Fixture", lessonOrder,
      sourceKey: source(4, unitOrder, lessonOrder), title: id, lessonType: "wordChoice",
      questionCount: soal.length, content: valid ? content : { versi: 1, soal: [] } }
  })
  const gapSecond = await makeGap("gap-second", 1, 2, true)
  const gapMiddle = await makeGap("gap-middle-invalid", 1, 3, false)
  const gapLater = await makeGap("gap-later", 2, 1, true)
  await db.arenaJuniorProgress.create({ data: { userId: gapUser.id, lessonId: gapLater.id, completed: true, score: 100, bestScore: 100, stars: 3, attempts: 1, xpEarned: 50 } })
  const gapAccess = await aksesArenaJunior(gapUser)
  let gapMap = await ambilKurikulum(gapUser.id, "K3")
  assert.equal(gapMap.ringkasan.totalPelajaranRencana, 18)
  assert.equal(gapMap.ringkasan.totalPelajaranSiap, 2)
  assert.equal(gapMap.ringkasan.totalPelajaran, 0)
  assert.equal(gapMap.ringkasan.pelajaranBerikutnya, null)
  assert.equal(gapMap.ringkasan.selesaiJenjang, false)
  assert.equal(await statusAksesPelajaran(db, gapUser.id, gapAccess, gapSecond), "terkunci-rilis")
  assert.equal(await statusAksesPelajaran(db, gapUser.id, gapAccess, gapMiddle), "belum-tersedia")
  assert.equal((await submitJuniorLesson(gapUser, gapLater.id, request(gapUser, gapLater, 2))).status, 403)
  const gapFirst = await makeGap("gap-first", 1, 1, true)
  gapMap = await ambilKurikulum(gapUser.id, "K3")
  assert.equal(gapMap.ringkasan.totalPelajaran, 2)
  assert.equal(gapMap.ringkasan.pelajaranBerikutnya, "gap-first")
  assert.equal((await submitJuniorLesson(gapUser, gapFirst.id, request(gapUser, gapFirst))).status, 200)
  assert.equal((await submitJuniorLesson(gapUser, gapSecond.id, request(gapUser, gapSecond))).status, 200)
  gapMap = await ambilKurikulum(gapUser.id, "K3")
  assert.equal(gapMap.ringkasan.selesai, 2)
  assert.equal(gapMap.ringkasan.selesaiJenjang, false)
  assert.equal(gapMap.ringkasan.pelajaranBerikutnya, null)
  assert.equal(gapMap.ringkasan.judulPenghambat, gapMiddle.title)
  assert.equal(gapMap.ringkasan.xpTerkumpul, 100)
  assert.equal((await db.arenaJuniorProgress.findUniqueOrThrow({where:{userId_lessonId:{userId:gapUser.id,lessonId:gapLater.id}}})).completed, true)
  ok("missing first + invalid middle gaps hold released chain; historic out-of-order progress preserved but not counted", () => {})

  // Optional end-to-end Next.js route + page checks using the existing
  // localhost-only synthetic session mechanism. Never create test sessions on
  // a nonlocal host.
  if (process.env.ARENA_JUNIOR_PROGRESS_HTTP_URL) {
    const base = new URL(process.env.ARENA_JUNIOR_PROGRESS_HTTP_URL)
    assert.equal(base.protocol, "http:")
    assert.equal(base.hostname, "127.0.0.1")
    assert.equal(process.env.E2E_LOCAL_AUTH, "1")
    const headers = { Cookie: E2E_SESSION_COOKIE + "=" + signE2eSession(murid.supabaseId) }
    const fourth = await makeLesson("http-first", "K1", 2, 3)
    const fifth = await makeLesson("http-locked", "K1", 2, 1, 2)
    const pageUrl = (id: string) => new URL("/junior/pelajaran/" + id, base)
    const submit = (id: string, payload: unknown, auth = true) => fetch(
      new URL("/api/arena-junior/pelajaran/" + id + "/submit", base),
      { method: "POST", headers: { "Content-Type": "application/json", ...(auth ? headers : {}) }, body: JSON.stringify(payload), redirect: "manual" },
    )
    const blocked = await fetch(pageUrl(fifth.id), { headers, redirect: "manual" })
    if (blocked.status === 200) {
      // Next App Router may stream a redirect (HTTP 200 + NEXT_REDIRECT/meta).
      const lockedHtml = await blocked.text()
      assert.match(lockedHtml, /NEXT_REDIRECT;[^;]+;\/junior;|http-equiv="refresh"[^>]+url=\/junior"/i)
      assert.ok(!lockedHtml.includes("Pilih nama hewan"))
    } else {
      assert.ok([303, 307, 308].includes(blocked.status), `locked page ${blocked.status}`)
      assert.equal(new URL(blocked.headers.get("location")!, base).pathname, "/junior")
    }
    const page = await fetch(pageUrl(fourth.id), { headers, redirect: "manual" })
    assert.equal(page.status, 200)
    const html = await page.text()
    assert.ok(html.includes("Pilih nama hewan"))
    assert.ok(!html.includes("jawabanBenar"), "no answer key in initial rendered page")
    assert.ok(html.includes(fourth.updatedAt.toISOString()), "content revision reaches player")
    assert.equal((await submit(fourth.id, request(murid, fourth), false)).status, 401)
    assert.equal((await submit(fifth.id, request(murid, fifth))).status, 403)
    assert.equal((await submit(fourth.id, { ...request(murid, fourth), revision: undefined })).status, 409)
    assert.equal((await submit(fourth.id, { ...request(murid, fourth), percobaan: true })).status, 400)
    const resultsHttp = await Promise.all(Array.from({ length: 3 }, () => submit(fourth.id, request(murid, fourth))))
    assert.equal(resultsHttp.filter((r) => r.status === 200).length, 1)
    assert.equal(resultsHttp.filter((r) => r.status === 409).length, 2)
    const result = resultsHttp.find((r) => r.status === 200)!
    assert.equal((await result.json()).xpDiberikan, 50)
    assert.equal((await submit(fourth.id, request(murid, fourth))).status, 409)
    const httpProgress = await db.arenaJuniorProgress.findUniqueOrThrow({ where: { userId_lessonId: { userId: murid.id, lessonId: fourth.id } } })
    assert.equal(httpProgress.attempts, 1)
    assert.equal(httpProgress.xpEarned, 50)
    const unlocked = await fetch(pageUrl(fifth.id), { headers, redirect: "manual" })
    assert.equal(unlocked.status, 200)
    ok("HTTP actual: anonymous denied, locked URL redirects, revision rendered, POST settles once, next unlocked", () => {})
  }

  await db.group.update({ where: { id: group.id }, data: { isActive: false } })
  assert.equal((await submitJuniorLesson(murid, first.id, request(murid, first, 3))).status, 403)
  ok("revoked class cannot submit from stale page", () => {})
  console.log(`PASS_TOTAL=${allTests.length}`)
}
main().catch((err) => { console.error(err); process.exitCode = 1 }).finally(() => db.$disconnect())
