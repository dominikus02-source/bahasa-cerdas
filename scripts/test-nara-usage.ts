import assert from "node:assert/strict";
import { naraEstimateUSD, readStreamUsage } from "../src/ai/core/stream-usage";
import { streamProviderText } from "../src/ai/core/provider";

const sample = { prompt_tokens: 80, completion_tokens: 20, total_tokens: 100,
  prompt_cache_hit_tokens: 30, prompt_cache_miss_tokens: 50 };
const usage = readStreamUsage(sample);
assert.ok(usage);
const cost = (at: string, model = "deepseek-flash") => naraEstimateUSD(model, usage, Date.parse(at));
assert.equal(cost("2026-12-22T01:00Z"), 0.00003918);
assert.equal(cost("2026-12-22T04:00Z"), 0.00001959);
assert.equal(cost("2026-12-22T06:00Z"), 0.00003918);
assert.equal(cost("2026-12-22T10:00Z"), 0.00001959);
assert.equal(cost("2026-12-20T01:00Z"), 0.00001959);
assert.equal(cost("2026-12-22T06:00Z","unknown"), null);
assert.equal(readStreamUsage({ ...sample, total_tokens: 99 }), undefined);
assert.equal(readStreamUsage({ ...sample, prompt_tokens: -1 }), undefined);
assert.equal(readStreamUsage(null), undefined);
assert.equal(readStreamUsage({ ...sample, prompt_cache_hit_tokens: undefined })?.cacheHitTokens, 30);
assert.equal(readStreamUsage({ ...sample, prompt_cache_miss_tokens: 51 })?.cacheHitTokens, undefined);
assert.equal(naraEstimateUSD("deepseek-flash", { ...usage, cacheHitTokens: undefined }, 0), null);

async function streamTest() {
  const saved = globalThis.fetch;
  const oldKey = process.env.DEEPSEEK_API_KEY;
  try {
    process.env.DEEPSEEK_API_KEY = "local-fixture";
    for (const stats of [sample, null]) {
      const frames = [
        { choices: [{delta:{content:"Bahasa "}}], usage: null },
        { choices: [{delta:{content:"Indonesia"}}] },
        { choices: [{delta:{}, finish_reason:"stop"}], usage: stats },
      ].map(data => "data: " + JSON.stringify(data)).join("\r\n\r\n");
      globalThis.fetch = async () => new Response(new ReadableStream({
        start(controller) {
          const bytes = new TextEncoder().encode(frames);
          for (let i = 0; i < bytes.length; i += 7) controller.enqueue(bytes.slice(i, i + 7));
          controller.close();
        },
      }));
      let text = "";
      const result = await streamProviderText({ model:"deepseek-flash", messages:[{ role:"user",content:"tes" }],
        temperature:0, maxTokens:80, timeoutMs:2000 }, delta => { text += delta; }, { providerPriority:["deepseek"] });
      assert.equal(text, "Bahasa Indonesia");
      assert.equal(result.usage.totalTokens, stats ? 100 : 0);
      assert.equal(result.usage.cacheHitTokens, stats ? 30 : undefined);
    }
  } finally {
    globalThis.fetch = saved;
    if (oldKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = oldKey;
  }
}
streamTest().then(() => console.log("NARA usage OK")).catch(error => { console.error(error); process.exitCode = 1; });
