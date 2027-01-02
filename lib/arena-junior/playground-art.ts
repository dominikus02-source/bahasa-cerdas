import { juniorPilotAllowed } from "./pilot"
import { ambilMedia, bukaMediaStore } from "./media-store"

type Env = Record<string, string | undefined>
type ArtUser = { id: string; isFounder: boolean } | null
// Deliberately separate art pack, no item-bank IDs or arbitrary file names.
const ids = {
  cerdas: "d03c0000000000000000000000000001",
  kata: "d03c0000000000000000000000000002",
  baca: "d03c0000000000000000000000000003",
  tulis: "d03c0000000000000000000000000004",
  "dengar-scene": "d03d0000000000000000000000000001",
  "bicara-scene": "d03d0000000000000000000000000002",
  "baca-scene": "d03d0000000000000000000000000003",
  "tulis-scene": "d03d0000000000000000000000000004",
  "grade-momo": "d03e0000000000000000000000000001",
  "grade-suku": "d03e0000000000000000000000000002",
  "grade-rara": "d03e0000000000000000000000000003",
  "grade-rima": "d03e0000000000000000000000000004",
  "grade-loka": "d03e0000000000000000000000000005",
  "grade-pijar": "d03e0000000000000000000000000006",
  "grade-aksa": "d03e0000000000000000000000000007",
  "hero-play": "d03e0000000000000000000000000008",
  "register-guru": "d03f0000000000000000000000000001",
  "register-murid": "d03f0000000000000000000000000002",
} as const
export type PlaygroundArt = keyof typeof ids

function artEnv(env: Env): Env {
  return {
    ARENA_JUNIOR_MEDIA_ROOT: env.ARENA_JUNIOR_PLAYGROUND_ART_ROOT,
    ARENA_JUNIOR_MEDIA_MANIFEST_SHA256: env.ARENA_JUNIOR_PLAYGROUND_ART_MANIFEST_SHA256,
    ARENA_JUNIOR_MEDIA_REQUIRE_MANIFEST_PIN: "true",
  }
}
export async function readPlaygroundArt(user: ArtUser, name: string, env: Env = process.env) {
  if (!juniorPilotAllowed(user, env) || env.ARENA_JUNIOR_PLAYGROUND_ART_ENABLED !== "true") return null
  if (!Object.prototype.hasOwnProperty.call(ids, name)) return null
  const store = await bukaMediaStore(artEnv(env))
  if (!store) return null
  const data = await ambilMedia(store, {id: ids[name as PlaygroundArt], kind:"frame"})
  return data?.mime === "image/webp" ? data : null
}
export async function playgroundArtReady(user: ArtUser, env: Env = process.env) {
  const all = await Promise.all(Object.keys(ids).filter(id=>!id.startsWith("register-")).map(id => readPlaygroundArt(user,id,env)))
  return all.every(Boolean)
}

// Marketing images only. This independent store never contains exercise media,
// student work or credentials; a deployment opt-in and exact manifest pin are required.
// Use distinct variables so enabling private founder previews cannot publish images.
function brandEnv(env:Env):Env {
  return { ARENA_JUNIOR_MEDIA_ROOT:env.ARENA_JUNIOR_BRAND_ART_ROOT,
    ARENA_JUNIOR_MEDIA_MANIFEST_SHA256:env.ARENA_JUNIOR_BRAND_ART_MANIFEST_SHA256,
    ARENA_JUNIOR_MEDIA_REQUIRE_MANIFEST_PIN:"true" }
}
export async function readJuniorBrandArt(name:string,env:Env=process.env) {
  if (env.ARENA_JUNIOR_BRAND_ART_ENABLED!=="true" || !Object.prototype.hasOwnProperty.call(ids,name)) return null
  const store=await bukaMediaStore(brandEnv(env))
  if(!store) return null
  // Reject a store containing unapproved identifiers, even if file checks pass.
  const approved=new Set<string>(Object.values(ids))
  if(Object.keys(store.manifest.assets).some(id=>!approved.has(id)))return null
  const result=await ambilMedia(store,{id:ids[name as PlaygroundArt],kind:"frame"})
  return result?.mime==="image/webp"?result:null
}
export async function juniorBrandArtReady(env:Env=process.env) {
  const all=await Promise.all(Object.keys(ids).map(id=>readJuniorBrandArt(id,env)))
  return all.every(Boolean)
}
