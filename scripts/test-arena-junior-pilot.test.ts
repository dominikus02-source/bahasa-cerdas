import test from "node:test"
import assert from "node:assert/strict"
import { juniorPilotAllowed, pilotGrade, pilotGames, pilotBand, pilotHref, PILOT_GRADES } from "../lib/arena-junior/pilot"
import { mapPilotCurriculum } from "../lib/arena-junior/pilot-curriculum"
import { readFileSync } from "node:fs"

test("pilot default off; only an authenticated explicit founder gains access", () => {
  const on = { ARENA_JUNIOR_FOUNDER_PREVIEW_ENABLED: "true" }
  const founder = { id: "test", isFounder: true }
  assert.equal(juniorPilotAllowed(founder, {}), false)
  assert.equal(juniorPilotAllowed(founder, { ARENA_JUNIOR_FOUNDER_PREVIEW_ENABLED: "1" }), false)
  assert.equal(juniorPilotAllowed(founder, on), true)
  for (const user of [null, undefined, { id: "test", isFounder: false }, { id: "", isFounder: true }]) assert.equal(juniorPilotAllowed(user, on), false)
})

test("age routing is explicit; no NALAR outside I–IV, no text-only PAUD game", () => {
  assert.equal(pilotGrade("K5"), "K5")
  for (const invalid of [null, undefined, [], "../admin", "K7", "k1", {}]) assert.equal(pilotGrade(invalid), "TK")
  assert.equal(pilotHref("K3"), "/junior/pratinjau?jenjang=K3")
  assert.deepEqual(PILOT_GRADES.filter(g => pilotGames(g).nalar), ["K1", "K2", "K3", "K4"])
  assert.equal(pilotGames("TK").bermain, null)
  assert.equal(pilotGames("K1").bermain, "mudah")
  assert.equal(pilotGames("K3").bermain, "sedang")
  assert.equal(pilotGames("K6").bermain, "tantangan")
  assert.match(pilotBand("TK"), /pendamping/)
  assert.match(pilotBand("K1"), /dasar literasi/)
  assert.match(pilotBand("K6"), /membaca, menulis, dan bernalar/)
})

const founder = { id:"fixture-founder",role:"GURU" as const,isFounder:true }

test("fallback is real source plan not readiness; all seven grades have 18 planned lessons", async () => {
  for (const grade of PILOT_GRADES) {
    const result = await mapPilotCurriculum(grade, [], founder)
    assert.equal(result.source, "plan")
    assert.equal(result.units.length, 6)
    assert.equal(result.units.flatMap(u => u.lessons).length, 18)
    assert.ok(result.units.every(u => u.lessons.every(l => !l.ready)))
  }
})

test("planned identity, actual readiness and private data projection agree", async () => {
  const base = { id: "a", grade: "K1" as const, sourceKey: "stage_02_unit_01_lesson_01", stageOrder: 2, stageTitle: "Stage", unitOrder: 1, unitTitle: "Unit", lessonOrder: 1, title: "Lesson", estimatedMinutes: 5, questionCount: 5, isActive: true }
  const content = { versi: 1, soal: Array.from({length:5}, (_,i)=>({ id: "q"+i, tipe: "pilih-teks", perintah: "Pilih A", opsi: [{ id: "a", label: "A" }, { id: "b", label: "B" }], jawaban: "a", pembahasan: "KEY_SECRET_EXPLANATION" })) }
  const result = await mapPilotCurriculum("K1", [{ ...base, content }, { ...base, id: "b", lessonOrder: 2, sourceKey:"stage_02_unit_01_lesson_02", content: null }, { ...base, id: "c", lessonOrder: 3, sourceKey:"stage_02_unit_01_lesson_03", content: {} }], founder)
  assert.equal(result.source, "database")
  assert.equal(result.units.flatMap(u=>u.lessons).length,18)
  assert.deepEqual(result.units[0].lessons.map(l => l.ready), [true,false,false])
  assert.doesNotMatch(JSON.stringify(result), /jawaban|pembahasan|KEY_SECRET/)
  const mismatch = await mapPilotCurriculum("K1", [{...base, content, sourceKey:"wrong"}], founder)
  assert.equal(mismatch.units[0].lessons[0].ready,false)
  assert.equal(mismatch.units[0].lessons[0].reason,"identitas-belum-cocok")
})

test("pilot routes gated on server; no writes, payment, voice or NALAR pupil entitlement", () => {
  const files = ["app/junior/pratinjau/page.tsx","app/junior/pratinjau/layout.tsx","app/junior/pratinjau/bermain-kata/page.tsx","app/junior/pratinjau/pelajaran/[id]/page.tsx","app/api/arena-junior/pratinjau/pelajaran/[id]/submit/route.ts","components/admin/JuniorPilotCard.tsx"]
  for (const path of files) {
    const src = readFileSync(path, "utf8")
    assert.match(src,/juniorPilotAllowed\(user\)/, path)
    assert.doesNotMatch(src,/\.(upsert|update|create|delete|createMany|updateMany|deleteMany)\s*\(|midtrans|premium\?/, path)
  }
  assert.match(readFileSync(files[2],"utf8"),/guestMode/)
  assert.match(readFileSync(files[3],"utf8"),/sanitasiSoal\(/)
  assert.match(readFileSync(files[4],"utf8"),/xpDiberikan: 0, pratinjau: true/)
  assert.match(readFileSync(files[0],"utf8"),/href="\/junior\/nalar"/)
})
