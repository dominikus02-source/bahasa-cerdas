// Membuat app/qa-fixture/client-pages.tsx: registri SEMUA halaman klien ("use client")
// untuk audit overflow fixture QA. Jalankan ulang bila rute klien bertambah.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SKIP = new Set(["app/(dashboard)/murid/tugasku/page.tsx"]); // default export bukan komponen (hanya redirect)
// Server wrappers stay out of the QA-only client bundle.
const CLIENT_OVERRIDES = new Map([
  ["app/(dashboard)/admin/executive/page.tsx", "app/qa-fixture/admin-executive-page.tsx"],
  ["app/arena/game/benar-salah/page.tsx", "app/arena/game/benar-salah/GameClient.tsx"],
  ["app/arena/game/bermain-kata/page.tsx", "app/arena/game/bermain-kata/GameClient.tsx"],
  ["app/arena/game/irama-kata/page.tsx", "app/arena/game/irama-kata/GameClient.tsx"],
  ["app/arena/game/kuis-tempur/page.tsx", "app/arena/game/kuis-tempur/GameClient.tsx"],
  ["app/arena/game/lari-kata/page.tsx", "app/arena/game/lari-kata/GameClient.tsx"],
  ["app/arena/game/menara/page.tsx", "app/arena/game/menara/GameClient.tsx"],
  ["app/arena/game/petualangan-kata/page.tsx", "app/arena/game/petualangan-kata/GameClient.tsx"],
  ["app/arena/game/susun-kata/page.tsx", "app/arena/game/susun-kata/GameClient.tsx"],
  ["app/arena/game/tebak-kata/page.tsx", "app/arena/game/tebak-kata/GameClient.tsx"],
  ["app/arena/game/teka-teki-silang/page.tsx", "app/arena/game/teka-teki-silang/GameClient.tsx"],
  ["app/arena/game/adu-cepat/page.tsx", "app/arena/game/adu-cepat/AduCepatClient.tsx"],
  ["app/arena/game/tantang/page.tsx", "app/arena/game/tantang/TantangClient.tsx"],
  ["app/arena/game/misi-kata/page.tsx", "app/arena/game/misi-kata/MisiKataClient.tsx"],
  ["app/(dashboard)/guru/beranda/page.tsx", "components/guru/GuruBerandaClient.tsx"],
  ["app/(dashboard)/guru/materi-ajar/page.tsx", "app/(dashboard)/guru/materi-ajar/materi-ajar-client.tsx"],
]);
function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (n !== "qa-fixture" && n !== "api") walk(p, out); }
    else if (n === "page.tsx") out.push(p);
  }
  return out;
}
const files = walk("app").filter((f) => !SKIP.has(f) && /^\s*["']use client["']/.test(readFileSync(CLIENT_OVERRIDES.get(f) ?? f, "utf8"))).sort();
const route = (f) => ("/" + f.replace(/^app\/?/, "").replace(/\/?page\.tsx$/, "")).replace(/\/\([^)]+\)/g, "").replace(/^\/\([^)]+\)/, "") || "/";
const lines = [
  '"use client";',
  "/** QA-only (dibuat oleh scripts/gen-qa-client-pages.mjs): registri halaman klien asli; tanpa data server, tanpa bypass auth. */",
  'import dynamic from "next/dynamic";',
  'import type { ComponentType } from "react";',
  "",
  "// Halaman dinamis menerima props params/searchParams (Promise); diisi QaClientPage.",
  "export const QA_CLIENT_PAGES: Record<string, ComponentType<any>> = {",
  ...files.map((f) => `  "${route(f) || "/"}": dynamic(() => import("@/${(CLIENT_OVERRIDES.get(f) ?? f).replace(/\.tsx$/, "")}"), { ssr: false }),`),
  "};",
  "",
];
writeFileSync("app/qa-fixture/client-pages.tsx", lines.join("\n"));
console.log(`${files.length} halaman klien`);
