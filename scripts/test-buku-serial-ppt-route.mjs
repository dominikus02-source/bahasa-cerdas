import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const code = "TERANG-KATA-4-UMUM";
const id = "kelas-4-umum-bab-01";
const output = path => ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf-8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
function load(path, deps) {
  const exports = {};
  new Function("require", "exports", output(path))(key => {
    if (!(key in deps)) throw new Error(`Unexpected module ${key}`);
    return deps[key];
  }, exports);
  return exports;
}

test("teacher PPT is served as private slides only after the staging and edition gates", async () => {
  const ppt = { kodeBuku: code, nomor: "01" };
  let user;
  let config;
  let authCalls = 0;
  let reads = 0;
  const jpeg = Uint8Array.of(255, 216, 3, 255, 217);
  const files = load("../lib/buku/pilot-ppt-files.ts", {
    "server-only": {},
    "./guru-rak-access": { aksesEdisiBukuGuru: async edition => {
      ++authCalls;
      return user?.role === "GURU" && user.active?.includes(edition);
    } },
    "./founder-runtime": {
      jumlahSlideFounder: async () => 2,
      gambarSlideFounder: async (edition, deck, n) => {
        ++reads;
        assert.equal(edition, code);
        assert.equal(deck, "01");
        return n <= 2 ? jpeg : null;
      },
    },
    "./pilot-ppt": { cariPptPilot: candidate => candidate === id ? ppt : null },
  });
  const { GET } = load("../app/api/buku-saya/ppt/[id]/route.ts", {
    "@/lib/buku/founder-runtime": { headerRakPrivat: { "Cache-Control": "private, no-store" } },
    "@/lib/buku/guru-rak": { nomorHalamanBuku: s => /^[1-9]\d{0,2}$/.test(s) ? Number(s) : null },
    "@/lib/buku/pilot-ppt-files": files,
    "@/lib/buku/serial-access": { serialJson: (body, status) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } }) },
  });
  const old = process.env.BC_BUKU_SERIAL_PILOT;
  const get = (query, candidate = id) => {
    if (config) process.env.BC_BUKU_SERIAL_PILOT = config;
    else delete process.env.BC_BUKU_SERIAL_PILOT;
    return GET(new Request("http://127.0.0.1/" + query), { params: Promise.resolve({ id: candidate }) });
  };
  try {
    user = { role: "GURU", active: [code] };
    assert.equal((await get("?slide=1")).status, 404);
    assert.equal(authCalls, 0);
    config = "staging-only";
    for (user of [null, { role: "MURID", active: [code] }, { role: "GURU", active: ["TERANG-KATA-4-KK"] }]) {
      assert.equal((await get("?slide=1")).status, 404);
    }
    assert.equal(reads, 0);
    user = { role: "GURU", active: [code] };
    assert.equal((await get("?slide=1", "unlisted")).status, 404);
    const legacy = await get("");
    assert.equal(legacy.status, 307);
    assert.equal(legacy.headers.get("location"), "/buku-saya/ppt/" + id);
    assert.equal(reads, 0);
    for (const query of ["?slide=0", "?slide=1&slide=2", "?slide=01"]) {
      assert.equal((await get(query)).status, 404);
    }
    assert.equal(reads, 0);
    const found = await get("?slide=2");
    assert.equal(found.status, 200);
    assert.equal(found.headers.get("content-type"), "image/jpeg");
    assert.equal(found.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(new Uint8Array(await found.arrayBuffer()), jpeg);
    assert.equal((await get("?slide=3")).status, 404);
  } finally {
    if (old === undefined) delete process.env.BC_BUKU_SERIAL_PILOT;
    else process.env.BC_BUKU_SERIAL_PILOT = old;
  }
});
