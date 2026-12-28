// Legacy scope labels never widen the current authorized audience.
import assert from "node:assert/strict";
import { buildKaryaScopeWhere, resolveKaryaFeedScope, KARYA_FEED_SCOPES } from "../lib/karya/feed-scope";
for (const scope of KARYA_FEED_SCOPES) {
  assert.equal(buildKaryaScopeWhere(scope, [], "QA school"), "EMPTY");
  assert.deepEqual(buildKaryaScopeWhere(scope, ["qa-allowed"], "QA school"), { userId: { in: ["qa-allowed"] } });
}
assert.equal(resolveKaryaFeedScope(null, "GURU"), "students");
assert.equal(resolveKaryaFeedScope("students", "MURID"), "global");
console.log("Legacy scope boundaries PASS; see synthetic handler suite for the server audience.");
