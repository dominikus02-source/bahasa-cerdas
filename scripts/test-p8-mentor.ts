import assert from "node:assert/strict";
import { mentorPractice, lessonPath } from "../lib/mentor-practice";
import { SKILLS } from "../lib/question-metadata/taxonomy";
import { buildMentorSystemPrompt, buildDeterministicFallback, type MentorContext } from "../lib/ai-gateway/mentor-context";

for (const [key, title] of Object.entries(SKILLS)) {
  const p = mentorPractice(key);
  assert.equal(p.title, title);
  assert.ok(p.question && p.hint && p.check);
}
for (const value of ["__proto__", null, 1, "constructor"]) assert.equal(mentorPractice(value).title, "Membaca");
for (const value of ["//outside.invalid", "/arena/../admin", "/murid/../api", "/guru", "javascript:void(0)", null]) {
  assert.equal(lessonPath(value), "/arena/jalur-cerdas");
}
assert.equal(lessonPath("/arena/tugas?tab=kuis"), "/arena/tugas?tab=kuis");
const skill = { skill: "WRITING", label: "Menulis", accuracy: 0, trend: null };
const context: MentorContext = {
  strongestSkill: skill, focusSkill: skill, recentMistakes: [],
  recommendation: { title: null, skill: null, ctaLabel: null, ctaHref: null, reason: null, description: null },
  confidence: 0.6, hasEnoughData: true,
  diagnosticEvidence: { total: 10, recent: 5, writingResponses: 3, latestWriting: "Tulisan pribadi uji" },
};
assert.ok(!buildMentorSystemPrompt(context).includes("Tulisan pribadi uji"));
assert.match(buildDeterministicFallback(context).diagnosis, /0%/);
assert.equal(buildDeterministicFallback({ ...context, hasEnoughData: false }).ctaHref, "/arena/jalur-cerdas");
console.log("PASS NARA mentor");
