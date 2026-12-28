import assert from "node:assert/strict";
import { compareDashboardDeadlines } from "../lib/dashboard/deadlines";

const now = new Date("2026-12-23T10:00:00+07:00");
const at = (offset: number) => new Date(now.getTime() + offset * 60_000);
const offsets = [null, 24, -12, 3, 9, 60, -1, 0, 4, null];
const tasks = offsets.map((offset) => offset === null ? null : at(offset));
const sorted = tasks.sort((a, b) => compareDashboardDeadlines(a, b, now));
assert.deepEqual(sorted.slice(0, 5), [0, 3, 4, 9, 24].map(at));
assert.deepEqual(sorted.slice(5), [at(60), at(-1), at(-12), null, null]);
assert.equal(compareDashboardDeadlines(at(1), at(1), now), 0);
assert.equal(compareDashboardDeadlines(null, null, now), 0);
console.log("Urutan tugas beranda lulus.");
