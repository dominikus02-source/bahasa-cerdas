import assert from "node:assert/strict";
import { learningContextOnly, maskNaraHistory, maskNaraText } from "../src/ai/bc/minimize";

for (const value of ["081234567890", "+62 812-3456-7890", "628123456789", "0812.3456.7890"]) {
  assert.equal(maskNaraText(value), "[nomor HP]");
}
assert.equal(maskNaraText("1234567890123456"), "[nomor identitas]");
assert.equal(maskNaraText("1234 5678 9012 3456"), "[nomor identitas]");
assert.equal(maskNaraText("a+1@example.invalid."), "[email].");
const lesson = "Kelas VII, 40 menit, halaman 12–16. 17 Agustus 1945.";
assert.equal(maskNaraText(lesson), lesson);
const original = [{role:"user", content:"a@example.invalid"}, {role:"assistant", content:"081234567890"}, {role:"user",content:lesson}];
const masked = maskNaraHistory(original);
assert.deepEqual(masked.map(m => m.content), ["[email]", "[nomor HP]", lesson]);
assert.deepEqual(masked.map(m => m.role), original.map(m => m.role));
assert.equal(original[0].content, "a@example.invalid");
assert.deepEqual(maskNaraHistory(masked), masked);
const fields = ["nama","kelas","sekolah","skill","level","baru"].map(key => ({ key }));
assert.deepEqual(learningContextOnly(fields, "student").map(x => x.key), ["skill","level"]);
assert.deepEqual(learningContextOnly(fields, "teacher").map(x => x.key), ["kelas","skill","level"]);
console.log("NARA minimization OK");
