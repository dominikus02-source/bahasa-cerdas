import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = readFileSync(new URL("../lib/buku/pilot-access.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const exports = {};
new Function("require", "exports", js)(() => ({}), exports);
const guard = exports.bolehLihatAktivasiPilot;
const keys = ["BC_BUKU_SERIAL_PILOT", "BC_BUKU_PILOT_USER_IDS"];
const original = keys.map(k => process.env[k]);
try {
  process.env.BC_BUKU_PILOT_USER_IDS = "direksi-uji, admin-uji, guru-uji";
  delete process.env.BC_BUKU_SERIAL_PILOT;
  assert.equal(guard({ id: "direksi-uji", isFounder: true }), false);
  process.env.BC_BUKU_SERIAL_PILOT = "staging-only";
  assert.equal(guard(null), false);
  assert.equal(guard({ id: "admin-uji", role: "ADMIN", isFounder: false }), false);
  assert.equal(guard({ id: "guru-uji", role: "GURU" }), false);
  assert.equal(guard({ id: "direksi-di-luar-pilot", isFounder: true }), false);
  assert.equal(guard({ id: "direksi-uji", isFounder: true }), true);
  console.log("LULUS: laporan hanya untuk founder terverifikasi yang diizinkan di pilot.");
} finally {
  keys.forEach((k, i) => {
    if (original[i] === undefined) delete process.env[k];
    else process.env[k] = original[i];
  });
}
