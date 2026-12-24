import assert from "node:assert/strict";
import { retentionRate, startOfWibWeek, wibDate } from "../lib/admin/retention-math";

assert.equal(wibDate(new Date("2026-12-23T16:59:59.999Z")), "2026-12-23");
assert.equal(wibDate(new Date("2026-12-23T17:00:00Z")), "2026-12-24");
assert.equal(startOfWibWeek(new Date("2026-12-20T16:59:00Z")).toISOString(), "2026-12-13T17:00:00.000Z");
assert.equal(startOfWibWeek(new Date("2026-12-20T17:00:00Z")).toISOString(), "2026-12-20T17:00:00.000Z");
assert.deepEqual(retentionRate(0, 0), { eligible: 0, returned: 0, rate: null });
assert.deepEqual(retentionRate(10, 0), { eligible: 10, returned: 0, rate: 0 });
assert.deepEqual(retentionRate(3, 1), { eligible: 3, returned: 1, rate: 33.3 });
assert.deepEqual(retentionRate(3, 3), { eligible: 3, returned: 3, rate: 100 });
console.log("PASS WIB day/week boundaries, eligible denominator and null vs zero");
