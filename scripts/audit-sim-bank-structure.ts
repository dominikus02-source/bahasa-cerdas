/**
 * Struktur bank JSON UKBI dan TKA (bukan master yang dikarantina).
 * Gagal jika kunci hilang, kunci di luar opsi, opsi kembar, atau batang soal kosong.
 * Penjelasan kosong dihitung dan dilaporkan, tidak menggagalkan — banyak butir
 * lama belum punya pembahasan dan tidak boleh diisi dengan tebakan.
 */
import * as fs from "fs";
import * as path from "path";

interface Opt {
  id?: string;
  text?: string;
}

interface Q {
  id?: string;
  stem?: string;
  text?: string;
  type?: string;
  options?: Opt[] | Record<string, unknown>;
  correctAnswer?: string;
  explanation?: string;
}

const roots = ["data/question-bank/ukbi", "data/question-bank/tka"].map((p) => path.join(process.cwd(), p));

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith(".json")) out.push(full);
  }
  return out;
}

const hard: string[] = [];
let items = 0;
let emptyExplanation = 0;
let constructed = 0;
const seen = new Map<string, string>();

for (const file of roots.flatMap(walk)) {
  const data = JSON.parse(fs.readFileSync(file, "utf8")) as { questions?: Q[] } | Q[];
  const questions = Array.isArray(data) ? data : data.questions || [];
  const rel = path.relative(process.cwd(), file);
  questions.forEach((q, index) => {
    items++;
    const where = `${rel}#${index} ${q.id || "(tanpa id)"}`;
    const stem = (q.stem || q.text || (q as { prompt?: string }).prompt || "").trim();
    const type = String(q.type || "").toLowerCase();
    const isConstructed = type.includes("construct") || type.includes("menulis") || type.includes("berbicara");
    const blocked = String((q as { status?: string }).status || "").toLowerCase() === "blocked";
    if (isConstructed) constructed++;
    if (blocked) return;
    if (!stem) hard.push(`${where}: batang soal kosong`);
    if (q.id) {
      const prev = seen.get(q.id);
      if (prev) hard.push(`${where}: id kembar dengan ${prev}`);
      else seen.set(q.id, where);
    } else {
      hard.push(`${where}: tanpa id`);
    }
    if (!isConstructed && (!q.explanation || !q.explanation.trim())) emptyExplanation++;
    if (isConstructed) return;
    if (!Array.isArray(q.options) || q.options.length < 2) {
      hard.push(`${where}: opsi kurang dari 2`);
      return;
    }
    const ids = q.options.map((o) => String(o.id || "").trim());
    const texts = q.options.map((o) => String(o.text || "").trim());
    if (ids.some((id) => !id)) hard.push(`${where}: ada opsi tanpa id`);
    if (new Set(ids).size !== ids.length) hard.push(`${where}: id opsi kembar`);
    if (new Set(texts).size !== texts.length) hard.push(`${where}: teks opsi kembar`);
    const key = String(q.correctAnswer || "").trim();
    const kategori = type.includes("kategori") || type.includes("true_false") || type.includes("pgk");
    if (kategori) {
      const parts = key.split(",").map((p) => p.trim()).filter(Boolean);
      if (parts.length !== q.options.length) hard.push(`${where}: jumlah nilai kategori tidak sama dengan pernyataan`);
      parts.forEach((part) => {
        const [idx, mark] = part.split(":");
        if (!["benar", "salah"].includes(mark || "")) hard.push(`${where}: nilai kategori harus benar atau salah`);
        if (!Number.isInteger(Number(idx)) || Number(idx) < 0 || Number(idx) >= q.options.length) {
          hard.push(`${where}: indeks kategori di luar pernyataan`);
        }
      });
      return;
    }
    if (!key) hard.push(`${where}: kunci kosong`);
    else if (key.includes(",") || key.includes("|")) {
      const parts = key.split(/[,|]/).map((p) => p.trim()).filter(Boolean);
      if (parts.some((part) => !ids.includes(part))) hard.push(`${where}: kunci majemuk di luar opsi`);
    } else if (!ids.includes(key)) {
      hard.push(`${where}: kunci di luar opsi`);
    }
  });
}

console.log(`Butir ${items}, konstruktif ${constructed}, penjelasan kosong ${emptyExplanation}, kesalahan struktur ${hard.length}`);
hard.slice(0, 40).forEach((line) => console.log(" - " + line));
if (hard.length > 40) console.log(` … ${hard.length - 40} lagi`);
if (hard.length) process.exit(1);
process.exit(0);
