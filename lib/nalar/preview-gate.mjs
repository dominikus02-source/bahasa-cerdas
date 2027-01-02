// Founder-only read-only preview. This intentionally does NOT implement
// student entitlement or persistence; those require a server-authoritative API.
import { createHash } from "node:crypto"
import { readFile, realpath, stat } from "node:fs/promises"
import path from "node:path"

const MAX_MANIFEST = 512 * 1024
const MAX_ASSET = 12 * 1024 * 1024
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".txt": "text/plain; charset=utf-8",
}
const safeSegment = /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,160}$/
const sha = data => createHash("sha256").update(data).digest("hex")
const within = (parent, child) => {
  const relative = path.relative(parent, child)
  return relative !== "" && !relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative)
}
const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "Vary": "Cookie, Authorization",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; font-src 'self'; connect-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; object-src 'none'",
}
/** @param {{id:string,isFounder:boolean}|null|undefined} user @param {Record<string,string|undefined>} env */
export const previewAllowed = (user, env = process.env) =>
  env.NALAR_FOUNDER_PREVIEW_ENABLED === "true" &&
  user?.isFounder === true &&
  typeof user.id === "string" && user.id.length > 0 &&
  typeof env.NALAR_PREVIEW_ROOT === "string" && path.isAbsolute(env.NALAR_PREVIEW_ROOT) &&
  /^[a-f0-9]{64}$/i.test(env.NALAR_PREVIEW_MANIFEST_SHA256 || "")

function fail(status = 404) {
  return new Response(null, { status, headers })
}
export function parseSingleRange(value, length) {
  if (value === null) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(value)
  if (!match || (!match[1] && !match[2])) return false
  let start, end
  if (!match[1]) {
    const suffix = Number(match[2])
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return false
    start = Math.max(0, length - suffix); end = length - 1
  } else {
    start = Number(match[1]); end = match[2] ? Math.min(Number(match[2]), length - 1) : length - 1
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= length || end < start) return false
  return [start, end]
}

async function loadPinnedAsset(env, segments, publicRoot, manifestVersion) {
  if (!Array.isArray(segments) || segments.length < 1 || segments.length > 6 || segments.some(s => typeof s !== "string" || !safeSegment.test(s) || s === "." || s === "..")) return null
  const relative = segments.join("/")
  const type = MIME[path.extname(relative)]
  if (!type) return null
  const root = await realpath(env.NALAR_PREVIEW_ROOT)
  const publicPath = path.resolve(publicRoot)
  if (root === publicPath || within(publicPath, root) || within(root, publicPath)) return null
  const manifestPath = path.join(root, "manifest.json")
  if (await realpath(manifestPath) !== manifestPath || (await stat(manifestPath)).size > MAX_MANIFEST) return null
  const manifestBytes = await readFile(manifestPath)
  if (sha(manifestBytes) !== env.NALAR_PREVIEW_MANIFEST_SHA256.toLowerCase()) return null
  const manifest = JSON.parse(manifestBytes.toString("utf8"))
  if (manifest.version !== manifestVersion || !manifest.files || !Object.hasOwn(manifest.files, relative)) return null
  const entry = manifest.files[relative]
  if (!entry || !Number.isSafeInteger(entry.size) || entry.size <= 0 || entry.size > MAX_ASSET || !/^[a-f0-9]{64}$/.test(entry.sha256)) return null
  const distPath = path.join(root, "dist")
  const expected = path.join(distPath, ...segments)
  if (!within(distPath, expected) || await realpath(expected) !== expected) return null
  const info = await stat(expected)
  if (!info.isFile() || info.size !== entry.size) return null
  const data = await readFile(expected)
  if (data.length !== entry.size || sha(data) !== entry.sha256) return null
  return { data, type }
}
/** @param {{user:{id:string,isFounder:boolean}|null|undefined,env?:Record<string,string|undefined>,segments:string[],publicRoot?:string,range?:string|null,head?:boolean}} options */
export async function serveNalarPreview({ user, env = process.env, segments, publicRoot = path.join(process.cwd(), "public"), range = null, head = false }) {
  if (!previewAllowed(user, env)) return fail()
  return servePinnedNalar({ env, segments, publicRoot, range, head, manifestVersion: "nalar-2027-01-02-v07-40" })
}

/** @param {{id:string,role?:string,isFounder?:boolean}|null|undefined} user @param {Record<string,string|undefined>} env */
export const teacherAllowed = (user, env = process.env) =>
  env.NALAR_TEACHER_PRACTICE_ENABLED === "true" &&
  (user?.role === "GURU" || user?.isFounder === true) &&
  typeof user.id === "string" && user.id.length > 0 &&
  typeof env.NALAR_TEACHER_ROOT === "string" && path.isAbsolute(env.NALAR_TEACHER_ROOT) &&
  /^[a-f0-9]{64}$/i.test(env.NALAR_TEACHER_MANIFEST_SHA256 || "")

/** @param {{user:{id:string,role?:string,isFounder?:boolean}|null|undefined,env?:Record<string,string|undefined>,segments:string[],publicRoot?:string,range?:string|null,head?:boolean}} options */
export async function serveNalarTeacher({ user, env = process.env, segments, publicRoot = path.join(process.cwd(), "public"), range = null, head = false }) {
  if (!teacherAllowed(user, env)) return fail()
  const mount = { NALAR_PREVIEW_ROOT: env.NALAR_TEACHER_ROOT, NALAR_PREVIEW_MANIFEST_SHA256: env.NALAR_TEACHER_MANIFEST_SHA256 }
  return servePinnedNalar({ env: mount, segments, publicRoot, range, head, manifestVersion: "nalar-2027-01-02-v22-guru" })
}

async function servePinnedNalar({ env, segments, publicRoot, range, head, manifestVersion }) {
  try {
    const asset = await loadPinnedAsset(env, segments, publicRoot, manifestVersion)
    if (!asset) return fail()
    const { data, type } = asset
    const h = new Headers(headers)
    h.set("Content-Type", type)
    if (type === "audio/mpeg") {
      h.set("Accept-Ranges", "bytes")
      const requested = parseSingleRange(range, data.length)
      if (requested === false) {
        h.set("Content-Range", "bytes */" + data.length)
        return new Response(null, { status: 416, headers: h })
      }
      if (requested) {
        const [start, end] = requested
        h.set("Content-Range", `bytes ${start}-${end}/${data.length}`)
        h.set("Content-Length", String(end - start + 1))
        return new Response(head ? null : new Uint8Array(data.subarray(start, end + 1)), { status: 206, headers: h })
      }
    }
    h.set("Content-Length", String(data.length))
    return new Response(head ? null : new Uint8Array(data), { status: 200, headers: h })
  } catch {
    // Missing mount, malformed manifest, symlink, and any filesystem/auth configuration issue fail closed.
    return fail()
  }
}
