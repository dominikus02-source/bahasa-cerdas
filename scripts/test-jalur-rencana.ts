import assert from "node:assert/strict";
import { rencanaBelajar } from "../lib/jalur-cerdas/rencana";

const now = new Date("2026-12-21T17:01:00Z");
const levels = [{ level: 1, units: [{ id: "a" }, { id: "b" }] }, { level: 2, units: [{ id: "c" }] }];
const done = (unitId: string, time: string) => ({ unitId, completed: true, completedAt: new Date(time) });
const wrong = (activityId: string) => ({ activityId, answeredAt: now, isCorrect: false });
const start = rencanaBelajar(levels, [], [wrong("c"), wrong("lain")], now);
assert.equal(start.berikut, "a");
assert.deepEqual([...start.terbuka], ["a"]);
assert.equal(start.salah.size, 0);
assert.equal(start.dimulai, false);
const yesterday = done("a", "2026-12-21T16:59:00Z");
const middle = rencanaBelajar(levels, [yesterday], [wrong("a"), wrong("b")], now);
assert.equal(middle.berikut, "b");
assert.equal(middle.dimulai, true);
assert.equal(middle.ulang, "a");
assert.equal(middle.beruntun, 1);
assert.equal(middle.tercapai, false);
assert.equal(middle.terbuka.has("c"), false);
const today = done("b", "2026-12-21T17:00:00Z");
const end = rencanaBelajar(levels, [yesterday, today, done("c", now.toISOString())], [], now);
assert.equal(end.tercapai, true);
assert.equal(end.beruntun, 2);
assert.equal(end.berikut, undefined);
assert.equal(end.ulang, undefined);
assert.equal(rencanaBelajar([], [today], [], now).beruntun, 0);
assert.equal(rencanaBelajar(levels, [done("a", "2026-12-18T12:00:00Z")], [], now).beruntun, 0);
const recap = rencanaBelajar(levels, [
  { ...yesterday, xpEarned: 24, score: 100 },
  { ...today, xpEarned: 0, score: 80 },
  { ...today, unitId: "c", completed: false, xpEarned: 99, score: 100 },
  { ...today, unitId: "arsip", xpEarned: 100, score: 100 },
], [wrong("b"), wrong("a"), wrong("b"), wrong("c")], now);
assert.equal(recap.xp, 24);
assert.equal(recap.sempurna, 1);
assert.deepEqual(recap.latihanUlang, ["b", "a"]);
assert.equal(recap.ulang, "b");
assert.deepEqual(recap.pekan.map(d => d.tercapai), [false, false, false, false, false, true, true]);
assert.equal(recap.pekan[6].waktu, Date.UTC(2026, 11, 22));
assert.equal(start.xp, 0);
assert.equal(start.pekan.some(d => d.tercapai), false);
assert.deepEqual(rencanaBelajar(levels, [today], [wrong("b")], now).latihanUlang, []);
console.log("Jalur Cerdas: OK");

const old = done("a", "2026-12-10T00:00:00Z");
const graded = { activityId: "a", isCorrect: true, answeredAt: new Date("2026-12-11T00:00:00Z") };
const spaced = rencanaBelajar(levels, [old], [graded], now);
assert.equal(spaced.ulang, "a");
assert.ok((spaced.tinjau.get("a") ?? 0) >= 7);
assert.equal(spaced.salah.has("a"), false);
assert.equal(rencanaBelajar(levels, [old], [{ ...graded, answeredAt: now }], now).ulang, undefined);
assert.equal(rencanaBelajar(levels, [old], [], now).ulang, undefined);
assert.equal(rencanaBelajar(levels, [old], [{ ...graded, answeredAt: new Date(now.getTime() + 1) }], now).ulang, undefined);
