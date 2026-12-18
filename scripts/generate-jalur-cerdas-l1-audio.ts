/**
 * Suara Level 1 Jalur Cerdas (pra-baca).
 *   pip install edge-tts
 *   npx tsx scripts/generate-jalur-cerdas-l1-audio.ts
 *
 * Suara: id-ID-GadisNeural. Tanpa kunci API.
 * Berkas yang sudah ada dan cukup besar tidak ditulis ulang.
 */
import { spawnSync } from "node:child_process"
import * as fs from "node:fs"
import * as path from "node:path"
import { klipLevel1 } from "../lib/jalur-cerdas/prabaca-konten"

const OUT = path.join(__dirname, "..", "public", "audio", "jalur-cerdas", "l1")
const MIN_BYTES = 500
const VOICE = "id-ID-GadisNeural"

function edge(): { cmd: string; base: string[] } | null {
  const py = spawnSync("python3", ["-m", "edge_tts", "--help"], { encoding: "utf8" })
  if (py.status === 0) return { cmd: "python3", base: ["-m", "edge_tts"] }
  const bin = spawnSync("edge-tts", ["--help"], { encoding: "utf8" })
  if (bin.status === 0) return { cmd: "edge-tts", base: [] }
  return null
}

function tulis(runner: { cmd: string; base: string[] }, ucap: string, berkas: string): boolean {
  const args = [...runner.base, "--voice", VOICE, "--rate=-8%", "--text", ucap, "--write-media", berkas]
  const hasil = spawnSync(runner.cmd, args, { encoding: "utf8" })
  if (hasil.status !== 0) {
    console.error(hasil.stderr || hasil.stdout || "edge-tts gagal")
    return false
  }
  return fs.existsSync(berkas) && fs.statSync(berkas).size >= MIN_BYTES
}

function main() {
  const runner = edge()
  if (!runner) {
    console.error("edge-tts tidak terpasang. Pasang dengan: pip install edge-tts")
    process.exit(2)
  }
  fs.mkdirSync(OUT, { recursive: true })
  const klip = klipLevel1()
  let baru = 0
  for (const item of klip) {
    const berkas = path.join(OUT, `${item.id}.mp3`)
    if (fs.existsSync(berkas) && fs.statSync(berkas).size >= MIN_BYTES) continue
    const ok = tulis(runner, item.ucap, berkas)
    if (!ok) {
      if (fs.existsSync(berkas) && fs.statSync(berkas).size < MIN_BYTES) fs.unlinkSync(berkas)
      console.error(`Gagal: ${item.id}`)
      process.exit(1)
    }
    baru++
    console.log(`  ${item.id}.mp3 (${fs.statSync(berkas).size} byte)`)
  }
  const ukuran = klip.reduce((n, item) => n + fs.statSync(path.join(OUT, `${item.id}.mp3`)).size, 0)
  console.log(`Selesai. ${klip.length} klip, ${baru} baru, ${Math.round(ukuran / 1024)} KB.`)
}

main()
