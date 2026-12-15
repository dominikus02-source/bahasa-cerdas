/**
 * Konsistensi info publik BahasaCerdas.
 * Run: npm run test:info-publik
 *
 * Menjaga:
 *  1. Nama orang di halaman publik/pengetahuan tanpa gelar akademik
 *     (satu-satunya pengecualian: kredit penelaah buku Terang Kata "Melany Kusumawati, S.Pd., M.S.").
 *  2. Jabatan direksi/advisor sama dengan lib/ai/knowledge/bahasa-cerdas-identity.ts
 *     (dua bahasa), Soleh = CBO, Melany & B. Widharyanto hanya "Advisor".
 *  3. Paket guru disebut "Guru Pro" (bukan "Guru Premium") di NARA.
 *  4. Merek ditulis "BahasaCerdas" (nama badan hukum "PT Bahasa Cerdas Indonesia" tetap).
 */
import { readFileSync } from "node:fs";
import { buildBahasaCerdasIdentityInstruction } from "@/lib/ai/knowledge/bahasa-cerdas-identity";
import { join } from "node:path";

const ROOT = join(__dirname, "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

let fail = 0;
const ok = (label: string, cond: boolean) => {
  if (!cond) fail++;
  console.log((cond ? "PASS  " : "FAIL  ") + label);
};

const GELAR = /\bDr\.|\bProf\.|\bDrs\.|\bDra\.|, ?S\.Pd|, ?M\.Pd|, ?M\.Sc|, ?M\.S\.|, ?M\.Si|, ?S\.H\.|, ?M\.Kn/;
const orangPublik = [
  "components/tentang/AboutTeam.tsx",
  "components/landing/AboutBridge.tsx",
  "lib/webinar/catalog.ts",
  "public/company-profile/index.html",
  "lib/ai/knowledge/bahasa-cerdas-identity.ts",
];
for (const f of orangPublik) {
  // Hanya baris yang memuat nama orang tim; contoh placeholder formulir tidak dihitung.
  const baris = read(f).split("\n").filter((l) =>
    /Widharyanto|Melany|Suryanta|Sugeng Riyanto|Soleh|Dominikus Wahyu Heru/.test(l));
  const kena = baris.filter((l) => GELAR.test(l.replace("Melany Kusumawati, S.Pd., M.S.", "Melany Kusumawati")));
  ok(f + ": nama tim tanpa gelar akademik", baris.length > 0 && kena.length === 0);
}

// Jabatan sesuai berkas identitas.
const peran = [
  "Direktur Utama (Chief Executive Officer)",
  "Direktur Pembelajaran (Chief Learning Officer)",
  "Direktur Teknologi (Chief Technology Officer)",
  "Direktur Bisnis (Chief Business Officer)",
];
for (const f of ["components/tentang/AboutTeam.tsx", "components/landing/AboutBridge.tsx"]) {
  const s = read(f);
  ok(f + ": jabatan dua bahasa sesuai berkas identitas", peran.every((r) => s.includes('role: "' + r + '"')));
}
const cp = read("public/company-profile/index.html");
const peranHtml = [
  "Direktur Utama (Chief Executive Officer)",
  "Direktur Pembelajaran (Chief Learning Officer)",
  "Direktur Teknologi (Chief Technology Officer)",
  "Direktur Bisnis (Chief Business Officer)",
];
ok("company-profile: jabatan dua bahasa sesuai berkas identitas", peranHtml.every((r) => cp.includes(">" + r + "<")));
ok("company-profile: tidak ada 'Head of Business Development'", !cp.includes("Head of Business Development"));
ok("company-profile: advisor hanya 'Advisor'", !cp.includes("Penelaah dan penasihat") && cp.includes('<p class="role">Advisor</p>'));
for (const f of ["components/tentang/AboutTeam.tsx", "components/landing/AboutBridge.tsx"]) {
  const s = read(f);
  ok(f + ": Melany & Widharyanto hanya Advisor, tanpa Komisaris",
    !/Komisaris|Penelaah dan penasihat/.test(s) && s.includes('role: "Advisor"'));
}
ok("webinar: narasumber B. Widharyanto tanpa gelar", read("lib/webinar/catalog.ts").includes('name: "B. Widharyanto"'));

// Jabatan: Indonesia dulu, Inggris dalam kurung. Format lama (Inggris dulu) tidak boleh tampil.
const lama = /Founder &amp; CEO|Founder & CEO \(|\bCTO \(|\bCBO \(|CLO \(/;
for (const f of ["components/tentang/AboutTeam.tsx", "components/landing/AboutBridge.tsx", "public/company-profile/index.html"]) {
  ok(f + ": tidak ada jabatan format lama (Inggris dulu)", !lama.test(read(f)));
}
{
  const t = buildBahasaCerdasIdentityInstruction();
  ok("NARA/identitas: jabatan Indonesia dulu", ["Direktur Utama (Chief Executive Officer): Dominikus", "Direktur Pembelajaran (Chief Learning Officer): Alexander", "Direktur Teknologi (Chief Technology Officer): Sugeng", "Direktur Bisnis (Chief Business Officer): Soleh"].every((x) => t.includes(x)) && !/CTO \(|CBO \(|Founder & CEO \(/.test(t));
}

// Guru Pro.
ok("NARA: paket guru disebut Guru Pro", read("lib/ai/knowledge/bahasa-cerdas-products.ts").includes("- Guru Pro:"));
ok("NARA: tidak ada 'Guru Premium'", !read("lib/ai/knowledge/bahasa-cerdas-products.ts").includes("Guru Premium"));

// Merek satu kata pada halaman/berkas yang tampil ke pengguna.
const merek = [
  "app/android-demo/page.tsx",
  "app/webapp/layout.tsx",
  "app/webapp/page.tsx",
  "public/manifest-webapp.json",
  "app/(dashboard)/guru/penilaian/rapor/page.tsx",
  "app/api/player/mentor/route.ts",
  "components/student-home/PremiumValueCard.tsx",
  "lib/navigation/breadcrumbs.ts",
  "components/tentang/AboutTeam.tsx",
  "components/landing/AboutBridge.tsx",
  "public/company-profile/index.html",
];
for (const f of merek) {
  const s = read(f).replace(/PT Bahasa Cerdas Indonesia/g, "").replace(/Bahasa Cerdas Indonesia/g, "");
  ok(f + ': merek tidak ditulis "Bahasa Cerdas"', !/Bahasa Cerdas|BAHASA CERDAS/.test(s));
}

// Company profile & halaman publik: tanpa Zoom/Google Meet, NPWP, komisaris.
for (const f of ["public/company-profile/index.html", "components/tentang/AboutTeam.tsx", "components/tentang/AboutLegal.tsx"]) {
  const s = read(f);
  ok(f + ": tanpa Zoom/Google Meet/NPWP/Komisaris", !/zoom|google meet/i.test(s.replace(/textZoom/g, "")) && !/NPWP|Komisaris/.test(s));
}

console.log(fail === 0 ? "\nSemua uji lulus." : "\n" + fail + " uji GAGAL.");
process.exit(fail === 0 ? 0 : 1);
