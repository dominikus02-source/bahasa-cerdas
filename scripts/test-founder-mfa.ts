import assert from "node:assert/strict";
import { test } from "node:test";
import { needsFounderTotp } from "../lib/auth/founder-mfa";

const founder = { email: "pilot@example.test", isFounder: true };
const verified = { aal: "aal2", amr: [{ method: "password" }, { method: "totp" }] };

test("peran founder berasal dari basis data", () => {
  assert.equal(needsFounderTotp({ ...founder, isFounder: false }, {}, founder.email), false);
});
test("pilot hanya berlaku bagi founder yang dipilih", () => {
  assert.equal(needsFounderTotp(founder, {}, founder.email.toUpperCase()), true);
  assert.equal(needsFounderTotp(founder, {}, "other@example.test"), false);
});
test("seluruh founder perlu sesi AAL2 dengan metode TOTP", () => {
  for (const claims of [{}, { ...verified, aal: "aal1" }, { aal: "aal2", amr: [{ method: "phone" }] }]) {
    assert.equal(needsFounderTotp(founder, claims, ""), true);
  }
  assert.equal(needsFounderTotp(founder, verified, ""), false);
  assert.equal(needsFounderTotp(founder, { aal: "aal2", amr: ["mfa/totp"] }, ""), false);
  assert.equal(needsFounderTotp(founder, { aal: "aal2", amr: [{ method: "mfa/totp" }] }, ""), false);
});
