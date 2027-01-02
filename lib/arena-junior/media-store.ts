import { createHash } from "node:crypto"
import { constants } from "node:fs"
import { open, realpath } from "node:fs/promises"
import path from "node:path"
import type { Role } from "@prisma/client"
import { mediaDalamSoal, mediaIdValid, opsiMediaUnik, validasiOpsiMedia, validasiStimulusMedia, type Soal, type ReferensiMedia } from "@/lib/arena-junior/soal"

type MediaUser = { id: string; role: Role; isFounder: boolean }
type Env = Record<string, string | undefined>
type Entry = {
  kind: "audio" | "frame"
  file: string
  mime: "audio/mpeg" | "audio/mp4" | "audio/wav" | "image/png" | "image/jpeg" | "image/webp"
  bytes: number
  sha256: string
}
type Manifest = { version: 1; assets: Record<string, Entry> }
type MediaStore = { root: string; manifest: Manifest }
export type MediaAsset = { bytes: Buffer; mime: Entry["mime"] }

const MAX_MANIFEST_BYTES = 256 * 1024
const MAX_AUDIO_BYTES = 5 * 1024 * 1024
const MAX_FRAME_BYTES = 2 * 1024 * 1024
const allowed = {
  "audio/mpeg": { ext: "mp3", kind: "audio" },
  "audio/mp4": { ext: "m4a", kind: "audio" },
  "audio/wav": { ext: "wav", kind: "audio" },
  "image/png": { ext: "png", kind: "frame" },
  "image/jpeg": { ext: "jpg", kind: "frame" },
  "image/webp": { ext: "webp", kind: "frame" },
} as const

/** No deployment flag is set by this code. Founder preview only unless a
 * separate future student feature flag is explicitly configured. The route
 * must independently check the actual lesson, class and prerequisite. */
export function mediaRoleAllowed(user: MediaUser | null, env: Env = process.env): boolean {
  if (env.ARENA_JUNIOR_MEDIA_ENABLED !== "true" || !user?.id) return false
  if (user.isFounder) return env.ARENA_JUNIOR_FOUNDER_PREVIEW_ENABLED === "true"
  return user.role === "MURID" && env.ARENA_JUNIOR_MEDIA_STUDENTS_ENABLED === "true"
}

function exactKeys(obj: object, keys: readonly string[]) {
  return Object.keys(obj).length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(obj, k))
}

export function bacaManifestMedia(raw: unknown): Manifest | null {
  if (typeof raw !== "object" || !raw || Array.isArray(raw) || !exactKeys(raw, ["version", "assets"])) return null
  const { version, assets } = raw as Record<string, unknown>
  if (version !== 1 || !assets || typeof assets !== "object" || Array.isArray(assets)) return null
  const result: Record<string, Entry> = Object.create(null)
  for (const [id, value] of Object.entries(assets)) {
    if (!mediaIdValid(id) || !value || typeof value !== "object" || Array.isArray(value) ||
        !exactKeys(value, ["kind", "file", "mime", "bytes", "sha256"])) return null
    const v = value as Entry
    if (!Object.prototype.hasOwnProperty.call(allowed, v.mime)) return null
    const type = allowed[v.mime]
    const max = type.kind === "audio" ? MAX_AUDIO_BYTES : MAX_FRAME_BYTES
    if (v.kind !== type.kind || v.file !== `${id}.${type.ext}` || !Number.isSafeInteger(v.bytes) ||
        v.bytes < 1 || v.bytes > max || typeof v.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(v.sha256)) return null
    result[id] = v
  }
  if (Object.keys(result).length === 0 || Object.keys(result).length > 1024) return null
  return { version: 1, assets: result }
}

/** Open with NOFOLLOW and verify size before reading. No arbitrary filenames,
 * symbolic links, devices, or uncontrolled remote URL fetching. */
async function readBounded(file: string, max: number): Promise<Buffer | null> {
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const st = await handle.stat()
    if (!st.isFile() || st.size < 1 || st.size > max) return null
    const buffer = Buffer.alloc(st.size + 1)
    let offset = 0
    while (offset < buffer.length) {
      const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset)
      if (bytesRead === 0) break
      offset += bytesRead
    }
    return offset === st.size ? buffer.subarray(0, offset) : null
  } finally {
    await handle.close()
  }
}

function inside(dir: string, candidate: string): boolean {
  const relative = path.relative(dir, candidate)
  return relative === "" || (!relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative))
}

export async function bukaMediaStore(env: Env = process.env): Promise<MediaStore | null> {
  try {
    const configured = env.ARENA_JUNIOR_MEDIA_ROOT
    if (!configured || !path.isAbsolute(configured)) return null
    const root = await realpath(configured)
    // Private media must remain outside the app checkout/public/static tree,
    // including symlink aliases. Mount the dedicated directory read-only.
    const cwd = await realpath(process.cwd())
    if (root === path.parse(root).root || inside(cwd, root) || inside(root, cwd)) return null
    const data = await readBounded(path.join(root, "manifest.json"), MAX_MANIFEST_BYTES)
    if (!data) return null
    // Independent deploy configuration can pin exact manifest bytes; copying
    // a new manifest with newly matching file digests must not change a
    // released media package unnoticed. Default flags stay off.
    const manifestPin = env.ARENA_JUNIOR_MEDIA_MANIFEST_SHA256
    const requirePin = env.ARENA_JUNIOR_MEDIA_REQUIRE_MANIFEST_PIN === "true"
    if (requirePin || manifestPin !== undefined) {
      if (!manifestPin || !/^[a-f0-9]{64}$/.test(manifestPin) ||
          createHash("sha256").update(data).digest("hex") !== manifestPin) return null
    }
    const manifest = bacaManifestMedia(JSON.parse(data.toString("utf8")))
    return manifest ? { root, manifest } : null
  } catch {
    return null
  }
}

function hasMagic(buffer: Buffer, mime: Entry["mime"]): boolean {
  if (mime === "audio/mpeg") return buffer.subarray(0, 3).toString() === "ID3" ||
    (buffer.length > 1 && buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
  if (mime === "audio/mp4") return buffer.length > 12 && buffer.subarray(4, 8).toString() === "ftyp"
  if (mime === "audio/wav") return buffer.subarray(0, 4).toString() === "RIFF" && buffer.subarray(8, 12).toString() === "WAVE"
  if (mime === "image/png") return buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
  if (mime === "image/jpeg") return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  return buffer.subarray(0, 4).toString() === "RIFF" && buffer.subarray(8, 12).toString() === "WEBP"
}

export async function ambilMedia(store: MediaStore, ref: ReferensiMedia): Promise<MediaAsset | null> {
  const entry = store.manifest.assets[ref.id]
  if (!mediaIdValid(ref.id) || !entry || entry.kind !== ref.kind) return null
  try {
    const file = path.join(store.root, entry.file)
    if (!inside(store.root, await realpath(file))) return null
    const bytes = await readBounded(file, entry.bytes)
    if (!bytes || bytes.length !== entry.bytes || !hasMagic(bytes, entry.mime) ||
      createHash("sha256").update(bytes).digest("hex") !== entry.sha256) return null
    return { bytes, mime: entry.mime }
  } catch {
    return null
  }
}

/** Fail closed for either absent feature flag, broken/incorrect manifest or
 * missing/corrupt file. A genuine listening lesson never becomes a text one.
 * Caller still checks class/lesson authority before using this function.
 */
export async function mediaLessonReady(soal: readonly Soal[], user: MediaUser, env: Env = process.env): Promise<boolean> {
  if (soal.some((s) => !validasiStimulusMedia(s) || !Array.isArray(s.opsi) ||
      !s.opsi.every(validasiOpsiMedia) || !opsiMediaUnik(s.opsi))) return false
  const refs = mediaDalamSoal(soal)
  if (!refs.length) return true
  if (!mediaRoleAllowed(user, env)) return false
  const unique = new Map(refs.map((r) => [r.id, r]))
  const store = await bukaMediaStore(env)
  if (!store) return false
  for (const ref of unique.values()) {
    if (!(await ambilMedia(store, ref))) return false
  }
  // A cross-kind reuse of an opaque ID must never pass based on last value.
  return refs.every((ref) => store.manifest.assets[ref.id]?.kind === ref.kind)
}
