/**
 * Tautan QR SMP/SMA di `/b/[kode]` yang sama dengan indeks SD (PR #309).
 *
 *   npx tsx scripts/test-qr-short-links.ts
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { QR_CHAPTERS } from "../data/qr-codes";
import { getChapterById } from "../data/buku-panduan";
import { cariKodeBukuSD, daftarKodeBukuSD } from "../lib/buku/indeks-sd";
import { jalurPublikAudioBuku, normalisasiKodeBuku } from "../lib/buku/audio";
import {
  allQrCodes,
  archivedQrCodes,
  findQrCode,
  infoCopy,
  printedQrCodes,
  resolveQrDestination,
  targetFor,
} from "../lib/qr/resolve";

const ROOT = resolve(__dirname, "..");
let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) console.log(`PASS ${name}`);
  else {
    failed++;
    console.log(`FAIL ${name}${detail ? `\n     -> ${detail}` : ""}`);
  }
}

const murid = { role: "MURID", isFounder: false };
const guru = { role: "GURU", isFounder: false };
const founder = { role: "ADMIN", isFounder: true };
const umum = { role: "UMUM", isFounder: false };

console.log("\n== 1. SD dan SMP/SMA tidak bertabrakan ==");
check("indeks SD tetap 629", daftarKodeBukuSD().length === 629);
check("kode SD bukan kode SMP", findQrCode("BC-K4-B1-03") === null && cariKodeBukuSD("BC-SMP7-DESKRIPSI-VIDEO") === null);
check("normalisasi SD menolak kode SMP", normalisasiKodeBuku("BC-SMP7-DESKRIPSI-VIDEO") === null);
check("jalur publik SD tidak membuka kode SMP", jalurPublikAudioBuku("/b/BC-SMP7-DESKRIPSI-VIDEO", "GET") === false);
check("jalur publik SD tetap untuk kode tercetak", jalurPublikAudioBuku("/b/BC-K4-B1-03", "GET") === true);

console.log("\n== 2. Jumlah kode naskah baru ==");
const expected: Record<string, number> = {
  SMP7: 99,
  SMP8: 100,
  SMP9: 74,
  SMA10: 48,
  SMA11: 51,
  SMA12: 47,
};
const printed = printedQrCodes();
for (const [kelas, n] of Object.entries(expected)) {
  const got = printed.filter((k) => k.startsWith(`BC-${kelas}-`)).length;
  check(`${kelas}: ${n} kode tercetak`, got === n, `dapat ${got}`);
}
check("total tercetak 419", printed.length === 419, `dapat ${printed.length}`);
const arsip = archivedQrCodes();
check("arsip hanya 14 kode TANGGAPAN", arsip.length === 14 && arsip.every((k) => k.startsWith("BC-SMP9-TANGGAPAN-")), arsip.join(", "));
check("semua kode unik", new Set(allQrCodes()).size === allQrCodes().length);

console.log("\n== 3. Kode dikenali, huruf dan spasi ==");
check("huruf kecil", findQrCode("bc-smp7-deskripsi-video")?.kode === "BC-SMP7-DESKRIPSI-VIDEO");
check("spasi dan URI", findQrCode(" bc-smp7-lho-konfirmasi ")?.kode === "BC-SMP7-LHO-KONFIRMASI" && findQrCode("BC%2DSMP7%2DDESKRIPSI%2DVIDEO")?.kode === "BC-SMP7-DESKRIPSI-VIDEO");
check("surat tanpa MODEL", findQrCode("BC-SMP7-TEKSSURAT-MODEL") === null && findQrCode("BC-SMP7-TEKSSURAT-VIDEO") !== null);
check("K10 tujuh bab termasuk Debat dan Puisi", Boolean(findQrCode("BC-SMA10-DEBAT-VIDEO") && findQrCode("BC-SMA10-PUISI-BAB") && findQrCode("BC-SMA10-HIKAYAT-UJI")));
check("K11 dan K12 ada", Boolean(findQrCode("BC-SMA11-PROPOSAL-BAB") && findQrCode("BC-SMA12-LAMARAN-UJI") && findQrCode("BC-SMA12-KRITIK-BAB")));
check("TKA K9 dan K12", ["BC-SMP9-TKA-A", "BC-SMP9-TKA-B", "BC-SMA12-TKA-A", "BC-SMA12-TKA-B"].every((k) => findQrCode(k)?.fitur === "TKA"));
check("TKA belum punya halaman", resolveQrDestination(findQrCode("BC-SMP9-TKA-A")!, murid).kind === "info" && infoCopy(findQrCode("BC-SMP9-TKA-A")!).startsWith("Segera hadir"));
check("kode tak dikenal null", findQrCode("BC-SMP7-TIDAKADA-VIDEO") === null && findQrCode("BC-SMP7-FIKSI-VIDEO") === null && findQrCode("BC-SMP9-NOVEL-VIDEO") === null);
check("alias sumatif SMP dan SMA", findQrCode("BC-SMP7-GANJIL-SUMATIF")?.kode === "BC-SMP7-SUMATIF-GANJIL" && findQrCode("BC-SMA10-SUMATIF-GENAP")?.kode === "BC-SMA10-GENAP-SUMATIF");
check("sumatif genap K9 Bab 4–5", findQrCode("BC-SMP9-SUMATIF-GENAP")?.sumatif?.cakupan.includes("Bab 4–5") === true);

console.log("\n== 4. Halaman tujuan ada ==");
function collectRoutes(dir: string, segs: string[], out: string[][]) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name.startsWith("_") || name.startsWith("@")) continue;
      const next = name.startsWith("(") && name.endsWith(")") ? segs : [...segs, name];
      collectRoutes(full, next, out);
    } else if (/^(page|route)\.(tsx|ts|jsx|js)$/.test(name)) {
      out.push(segs);
    }
  }
}
const routes: string[][] = [];
collectRoutes(join(ROOT, "app"), [], routes);
function routeExists(path: string): boolean {
  const parts = path.split("?")[0].split("/").filter(Boolean);
  return routes.some((r) => r.length === parts.length && r.every((seg, i) => (seg.startsWith("[") && seg.endsWith("]")) || seg === parts[i]));
}
const badTargets: string[] = [];
for (const kode of allQrCodes()) {
  const entry = findQrCode(kode)!;
  for (const t of [targetFor(entry, "murid"), targetFor(entry, "guru"), entry.rule.tamu ?? null]) {
    if (t && !routeExists(t)) badTargets.push(`${kode} → ${t}`);
  }
}
check("setiap tujuan punya halaman", badTargets.length === 0, badTargets.slice(0, 8).join("\n     -> "));
check("satu page /b/[kode], tanpa route handler", existsSync(join(ROOT, "app/b/[kode]/page.tsx")) && !existsSync(join(ROOT, "app/b/[kode]/route.ts")));

console.log("\n== 5. unitId ==");
const badUnits = QR_CHAPTERS.filter((c) => c.unitId && !getChapterById(c.unitId)).map((c) => `${c.prefix} → ${c.unitId}`);
check("unit yang diisi ada di Panduan Guru", badUnits.length === 0, badUnits.join(", "));
const hilang = ["BC-SMA10-DEBAT", "BC-SMA10-PUISI", "BC-SMA11-CERPEN", "BC-SMA11-PROPOSAL", "BC-SMA11-RESENSI", "BC-SMA11-BERITA", "BC-SMA12-SEJARAH", "BC-SMA12-KRITIK", "BC-SMA12-CERAMAH"];
check("bab tanpa unit ditandai null", hilang.every((p) => QR_CHAPTERS.find((c) => c.prefix === p)?.unitId === null), hilang.filter((p) => QR_CHAPTERS.find((c) => c.prefix === p)?.unitId !== null).join(", "));
check("BAB tanpa unit → Segera hadir untuk guru", resolveQrDestination(findQrCode("BC-SMA10-DEBAT-BAB")!, guru).kind === "info");
check("BAB yang ada → Panduan Guru", resolveQrDestination(findQrCode("BC-SMA10-LHO-BAB")!, guru).href === "/guru/panduan-guru/x-lho");
check("murid BAB tetap ke Belajar", resolveQrDestination(findQrCode("BC-SMA10-DEBAT-BAB")!, murid).href === "/murid/belajar");

console.log("\n== 6. Pemilahan audiens ==");
const lho = findQrCode("BC-SMP7-LHO-KONFIRMASI")!;
check("tamu login dengan next", resolveQrDestination(lho, null).href === "/login?next=%2Fb%2FBC-SMP7-LHO-KONFIRMASI");
check("murid Jalur Cerdas", resolveQrDestination(lho, murid).href === "/arena/jalur-cerdas");
check("guru Panduan bab", resolveQrDestination(lho, guru).href === "/guru/panduan-guru/vii-lho");
check("founder seperti guru", resolveQrDestination(lho, founder).href === "/guru/panduan-guru/vii-lho");
check("UMUM tanpa halaman publik → info", resolveQrDestination(lho, umum).kind === "info");
check("VIDEO publik untuk tamu", resolveQrDestination(findQrCode("BC-SMP9-ARTIKEL-VIDEO")!, null).href === "/video-belajar");
const game = findQrCode("BC-SMP8-DRAMA-GAME")!;
check("GAME guru layar, murid join", resolveQrDestination(game, guru).href === "/main-bersama/layar" && resolveQrDestination(game, murid).href === "/main-bersama/join");
check("BACA murid Segera hadir", resolveQrDestination(findQrCode("BC-SMP8-BERITA-BACA")!, murid).kind === "info" && infoCopy(findQrCode("BC-SMP8-BERITA-BACA")!).includes("Segera hadir"));
const eyd = findQrCode("BC-SMP9-CERPEN-EYD")!;
check("EYD guru alat, murid info", resolveQrDestination(eyd, guru).href === "/guru/ai-tools/eyd" && resolveQrDestination(eyd, murid).kind === "info");
check("SUMATIF guru evaluasi", resolveQrDestination(findQrCode("BC-SMP7-SUMATIF-GANJIL")!, guru).href === "/guru/evaluasi-simulasi");
check("NARA tamu ke AI publik", resolveQrDestination(findQrCode("BC-SMA10-LHO-AI")!, null).href === "/ai-bc");
check("TANGGAPAN arsip masih dikenali", findQrCode("BC-SMP9-TANGGAPAN-VIDEO")?.bab?.arsip === true);

console.log("\n== 7. Proxy dan salinan 404 ==");
const proxy = readFileSync(join(ROOT, "lib/supabase/proxy.ts"), "utf8");
check("/b/ menggerbangi sendiri", /selfAuthPaths = \[[^\]]*"\/b\/"/.test(proxy));
check("login QR membawa next", proxy.includes('pathname.startsWith("/b/")') && proxy.includes("/login?next="));
check("login Arena tidak berubah", proxy.includes('pathname.startsWith("/arena") ? "/arena/login" : "/login"'));
check("kode SD tetap jalur publik", proxy.includes("jalurPublikAudioBuku"));
const halaman = readFileSync(join(ROOT, "app/b/[kode]/page.tsx"), "utf8");
check("halaman kode memakai SD dan jenjang atas", halaman.includes("normalisasiKodeBuku") && halaman.includes("HalamanJenjangAtas"));
const tidakAda = readFileSync(join(ROOT, "app/b/not-found.tsx"), "utf8");
check("kode tidak ditemukan", tidakAda.includes("Kode belum ditemukan") && tidakAda.includes("Kode tidak ditemukan"));
const cari = readFileSync(join(ROOT, "app/b/page.tsx"), "utf8");
check("formulir indeks menerima kode SMP/SMA", cari.includes("findQrCode"));

console.log(failed ? `\n${failed} gagal` : "\nSemua lulus");
process.exit(failed ? 1 : 0);
