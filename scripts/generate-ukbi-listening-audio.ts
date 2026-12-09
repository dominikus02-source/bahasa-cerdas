/**
 * Bangkitkan audio Mendengarkan dari naskah asli.
 *
 * Memakai edge-tts (suara id-ID). Tidak perlu kunci API.
 *   pip install edge-tts
 *   npx tsx scripts/generate-ukbi-listening-audio.ts
 *
 * Jika edge-tts tidak terpasang atau unduhan gagal, skrip berhenti
 * dan tidak menulis berkas mp3 palsu. audioUrl di JSON hanya diisi
 * setelah berkas sungguhan ada (ukuran minimal 1 KB).
 */
import { spawnSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

const ROOT = path.join(__dirname, "..");
const BANK = path.join(ROOT, "data", "question-bank", "ukbi");
const OUT_DIR = path.join(ROOT, "public", "audio", "ukbi");
const MIN_BYTES = 1024;

const VOICE: Record<string, string> = {
  sd: "id-ID-GadisNeural",
  smp: "id-ID-ArdiNeural",
  sma: "id-ID-ArdiNeural",
  guru: "id-ID-ArdiNeural",
};

interface Item {
  id: string;
  audioScript?: string;
  audioUrl?: string | null;
}

function findSets(): string[] {
  const found: string[] = [];
  if (!fs.existsSync(BANK)) return found;
  for (const track of fs.readdirSync(BANK)) {
    const dir = path.join(BANK, track, "mendengarkan");
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      if (file.startsWith("set-audio-") && file.endsWith(".json")) {
        found.push(path.join(dir, file));
      }
    }
  }
  return found;
}

function edgeCommand(): { cmd: string; base: string[] } | null {
  const py = spawnSync("python3", ["-m", "edge_tts", "--help"], { encoding: "utf8" });
  if (py.status === 0) return { cmd: "python3", base: ["-m", "edge_tts"] };
  const bin = spawnSync("edge-tts", ["--help"], { encoding: "utf8" });
  if (bin.status === 0) return { cmd: "edge-tts", base: [] };
  return null;
}

function synthesize(runner: { cmd: string; base: string[] }, voice: string, text: string, outFile: string): boolean {
  const args = [...runner.base, "--voice", voice, "--text", text, "--write-media", outFile];
  const result = spawnSync(runner.cmd, args, { encoding: "utf8" });
  if (result.status !== 0) {
    console.error(result.stderr || result.stdout || "edge-tts gagal");
    return false;
  }
  return fs.existsSync(outFile) && fs.statSync(outFile).size >= MIN_BYTES;
}

function main(): void {
  const files = findSets();
  if (files.length === 0) {
    console.error("Tidak ada set-audio-*.json");
    process.exit(1);
  }
  const runner = edgeCommand();
  if (!runner) {
    console.error("edge-tts tidak terpasang. Pasang dengan: pip install edge-tts");
    console.error("Tidak ada kunci API. Suara: id-ID-ArdiNeural dan id-ID-GadisNeural.");
    console.error("Berkas mp3 tidak ditulis.");
    process.exit(2);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  let written = 0;
  for (const file of files) {
    const track = path.basename(path.dirname(path.dirname(file)));
    const data = JSON.parse(fs.readFileSync(file, "utf8")) as { questions: Item[] };
    const groups = new Map<string, Item[]>();
    for (const item of data.questions) {
      const script = (item.audioScript || "").trim();
      if (!script) continue;
      const list = groups.get(script) || [];
      list.push(item);
      groups.set(script, list);
    }
    for (const [script, items] of groups) {
      const fileName = `${items[0].id}.mp3`;
      const outFile = path.join(OUT_DIR, fileName);
      const voice = VOICE[track] || VOICE.sma;
      const ok = synthesize(runner, voice, script, outFile);
      if (!ok) {
        if (fs.existsSync(outFile) && fs.statSync(outFile).size < MIN_BYTES) fs.unlinkSync(outFile);
        console.error(`Gagal: ${fileName}. audioUrl tidak diubah.`);
        process.exit(1);
      }
      const publicPath = `/audio/ukbi/${fileName}`;
      for (const item of items) item.audioUrl = publicPath;
      written++;
      console.log(`  ${publicPath} (${fs.statSync(outFile).size} byte)`);
    }
    fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
  }
  console.log(`Selesai. ${written} berkas audio.`);
}

main();
