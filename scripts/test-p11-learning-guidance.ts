import assert from "node:assert/strict";
import { learningGuidance } from "../lib/learning-guidance";
import { SKILLS } from "../lib/question-metadata/taxonomy";
import type { LearnerSkillState } from "../lib/learner-state/types";
const now = Date.parse("2026-12-24T00:00:00Z");
const state: LearnerSkillState = {
  skill: "READING", label: SKILLS.READING, attemptCount: 15, correctCount: 13, accuracy: 13/15,
  recentAttemptCount: 10, recentCorrectCount: 9, recentAccuracy: .9, lastPracticedAt: "2026-12-23T00:00:00Z",
  firstPracticedAt: "2026-12-01T00:00:00Z", trend: "STABLE", confidence: "HIGH", masteryState: "PROFICIENT",
};
assert.equal(learningGuidance([],now).kind,"START");
assert.equal(learningGuidance([{...state,recentAttemptCount:4,recentCorrectCount:2}],now).skill,null);
assert.equal(learningGuidance([state],now).kind,"EXTEND");
const weak = {...state,skill:"GRAMMAR",recentCorrectCount:0};
const stale = {...state,skill:"LITERATURE",lastPracticedAt:"2026-12-16T00:00:00Z"};
assert.equal(learningGuidance([state,stale,weak],now).skill,"GRAMMAR");
assert.match(learningGuidance([weak],now).explanation,/0 dari 10/);
assert.equal(learningGuidance([stale,state],now).kind,"REVIEW");
assert.equal(learningGuidance([state,stale],now).skill,"LITERATURE");
assert.equal(learningGuidance([{...state,lastPracticedAt:"2026-12-25T00:00:00Z"}],now).kind,"START");
assert.equal(learningGuidance([{...state,skill:"__proto__"}],now).kind,"START");
assert.equal(learningGuidance([{...state,recentCorrectCount:11}],now).kind,"START");
console.log("PASS P11 learning guidance");
