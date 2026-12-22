import assert from "node:assert/strict";
import { lesson } from "../lib/game/bermain-latihan";
for (const level of ["mudah", "sedang", "tantangan"] as const)
  for (const mode of ["susun", "rumpang", "pasangan", "makna"] as const)
    for (let n = 0; n < 150; n++) {
      const questions = lesson(mode, level);
      assert.equal(questions.length, 8);
      assert.equal(new Set(questions.map((q) => q.key)).size, 8);
      for (const q of questions) {
        assert.ok(q.hint && q.why && q.prompt);
        if (mode === "susun") {
          const chars = q.key.split("-").join("");
          assert.notEqual(q.options.join(""), chars);
          assert.deepEqual([...q.options].sort(), [...chars].sort());
        } else {
          assert.equal(q.options.length, level === "mudah" ? 3 : 4);
          assert.equal(new Set(q.options).size, q.options.length);
          assert.ok(q.options.includes(q.answer));
          if (q.pattern) assert.equal(q.pattern.replace("_", q.answer), q.key);
          if (mode === "pasangan")
            assert.ok(q.why.toUpperCase().includes(q.key));
        }
      }
    }
console.log("PASS 1800 sessions");
