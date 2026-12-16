/**
 * JUMPA Fase 1+2 — uji matriks izin & batas (murni, tanpa DB/jaringan).
 * Fase 2 lanjutan: test-jumpa-room-types.ts, test-jumpa-host-actions.ts,
 * test-jumpa-chat-moderation.ts.
 * Jalankan: npm run test:jumpa-permissions
 */
import { readFileSync } from "fs"
import { join as pathJoin } from "path"
import {
  canCreateRoom,
  canModerate,
  effectiveRole,
  evaluateJoin,
  publishSourcesFor,
  PHASE1_CREATABLE_KINDS,
  type JoinInput,
  type JoinRelation,
  type JumpaActor,
} from "../lib/jumpa/permissions"
import { JUMPA_CAPS, capsFor, isPastDuration } from "../lib/jumpa/caps"
import { generateRoomCode, isValidRoomCode, generateLivekitRoomName } from "../lib/jumpa/code"
import { livekitCspOrigins } from "../lib/jumpa/config"
import { parseMediaPrefs, DEFAULT_MEDIA_PREFS } from "../components/jumpa/media-prefs"
import { avatarTone, fitGrid, gridColumns, initials, parseParticipantMeta } from "../components/jumpa/format"

let passed = 0
let failed = 0
function check(label: string, cond: boolean) {
  if (cond) { passed++; console.log(`  ✅ ${label}`) }
  else { failed++; console.log(`  ❌ ${label}`) }
}

const guru: JumpaActor = { role: "GURU", isFounder: false, isJunior: false }
const murid: JumpaActor = { role: "MURID", isFounder: false, isJunior: false }
const junior: JumpaActor = { role: "MURID", isFounder: false, isJunior: true }
const founder: JumpaActor = { role: "MURID", isFounder: true, isJunior: false }
const admin: JumpaActor = { role: "ADMIN", isFounder: false, isJunior: false }

const NOW = new Date("2026-10-18T03:00:00Z")
const noRel: JoinRelation = { isCreator: false, isGroupOwner: false, isGroupMember: false, groupActive: true, isExistingParticipant: false, isRemoved: false }
const room = { kind: "KELAS" as const, status: "LIVE" as const, isLocked: false, startedAt: new Date(NOW.getTime() - 10 * 60_000), maxDurationMin: 120, maxParticipants: 50 }
const join = (over: Partial<JoinInput> & { relation?: Partial<JoinRelation> }) =>
  evaluateJoin({ actor: guru, room, activeOthers: 0, now: NOW, ...over, relation: { ...noRel, ...over.relation } })

console.log("\n=== JUMPA — PERMISSIONS & CAPS ===\n")

console.log("1. Peran efektif")
check("GURU → GURU", effectiveRole(guru) === "GURU")
check("MURID → MURID", effectiveRole(murid) === "MURID")
check("Founder → GURU", effectiveRole(founder) === "GURU")
check("ADMIN non-founder → ditolak (null)", effectiveRole(admin) === null)

console.log("\n2. Buat ruang (Fase 1 + Fase 2)")
const ownGroup = { ownedByActor: true, isActive: true }
check("Fase 1 hanya KELAS", PHASE1_CREATABLE_KINDS.length === 1 && PHASE1_CREATABLE_KINDS[0] === "KELAS")
check("Guru pemilik kelas boleh buat KELAS", canCreateRoom({ actor: guru, kind: "KELAS", group: ownGroup }).ok)
check("Founder boleh buat KELAS", canCreateRoom({ actor: founder, kind: "KELAS", group: ownGroup }).ok)
const notOwner = canCreateRoom({ actor: guru, kind: "KELAS", group: { ownedByActor: false, isActive: true } })
check("Guru BUKAN pemilik kelas ditolak (NOT_GROUP_OWNER)", !notOwner.ok && notOwner.code === "NOT_GROUP_OWNER")
const inactive = canCreateRoom({ actor: guru, kind: "KELAS", group: { ownedByActor: true, isActive: false } })
check("Kelas nonaktif ditolak", !inactive.ok && inactive.code === "GROUP_INACTIVE")
check("Tanpa kelas ditolak", !canCreateRoom({ actor: guru, kind: "KELAS", group: null }).ok)
const muridCreate = canCreateRoom({ actor: murid, kind: "KELAS", group: ownGroup })
check("Murid tidak bisa buat KELAS", !muridCreate.ok && muridCreate.code === "ROLE_NOT_ALLOWED")
const guruKindP1 = canCreateRoom({ actor: guru, kind: "GURU", group: null, allowedKinds: PHASE1_CREATABLE_KINDS })
check("Mode Fase 1 (allowedKinds) tetap menolak GURU", !guruKindP1.ok && guruKindP1.code === "KIND_NOT_AVAILABLE")
const muridKindP1 = canCreateRoom({ actor: murid, kind: "MURID", group: { ownedByActor: false, isActive: true, actorIsMember: true }, allowedKinds: PHASE1_CREATABLE_KINDS })
check("Mode Fase 1 (allowedKinds) tetap menolak MURID", !muridKindP1.ok && muridKindP1.code === "KIND_NOT_AVAILABLE")
check("Fase 2 default: guru boleh buat ruang GURU", canCreateRoom({ actor: guru, kind: "GURU", group: null }).ok)
check("Admin tidak bisa buat ruang", !canCreateRoom({ actor: admin, kind: "KELAS", group: ownGroup }).ok)
// Matriks Fase 2 (sudah ditegakkan bila kind dibuka)
const all = ["KELAS", "GURU", "MURID"] as const
const classmateGroup = { ownedByActor: false, isActive: true, actorIsMember: true }
check("[Fase 2] Murid anggota kelas boleh buat MURID", canCreateRoom({ actor: murid, kind: "MURID", group: classmateGroup, allowedKinds: all }).ok)
check("[Fase 2] Murid tanpa kelas tidak boleh buat MURID", !canCreateRoom({ actor: murid, kind: "MURID", group: null, allowedKinds: all }).ok)
check("[Fase 2] Junior tidak boleh buat MURID", !canCreateRoom({ actor: junior, kind: "MURID", group: null, allowedKinds: all }).ok)
check("[Fase 2] Guru tidak boleh buat MURID", !canCreateRoom({ actor: guru, kind: "MURID", group: null, allowedKinds: all }).ok)
check("Murid non-Junior boleh buat rapat", canCreateRoom({ actor: murid, kind: "GURU", group: null, allowedKinds: all }).ok)

console.log("\n3. Masuk ruang KELAS")
const creator = join({ relation: { isCreator: true } })
check("Pembuat (guru) = HOST", creator.ok && creator.roomRole === "HOST" && creator.accessVia === "CREATOR")
const owner = join({ relation: { isGroupOwner: true } })
check("Guru pemilik kelas = HOST", owner.ok && owner.roomRole === "HOST")
const member = join({ actor: murid, relation: { isGroupMember: true } })
check("Murid anggota kelas = MEMBER", member.ok && member.roomRole === "MEMBER" && member.effective === "MURID")
const juniorMember = join({ actor: junior, relation: { isGroupMember: true } })
check("Murid Junior anggota kelas boleh masuk ruang KELAS", juniorMember.ok)
const outsider = join({ actor: murid })
check("Murid luar kelas ditolak (NOT_INVITED)", !outsider.ok && outsider.code === "NOT_INVITED")
const otherGuru = join({ actor: guru })
check("Guru lain (bukan pemilik) ditolak", !otherGuru.ok && otherGuru.code === "NOT_INVITED")
check("Guru yang kebetulan anggota kelas tidak jadi peserta murid", !join({ actor: guru, relation: { isGroupMember: true } }).ok)
const inactiveMember = join({ actor: murid, relation: { isGroupMember: true, groupActive: false } })
check("Kelas nonaktif → murid ditolak", !inactiveMember.ok)
const adminJoin = join({ actor: admin, relation: { isGroupOwner: true } })
check("Admin ditolak", !adminJoin.ok && adminJoin.code === "ROLE_NOT_ALLOWED")

console.log("\n4. Status, kunci, kapasitas, durasi")
const ended = join({ room: { ...room, status: "ENDED" }, relation: { isCreator: true } })
check("Ruang ENDED ditolak bahkan untuk host", !ended.ok && ended.code === "ROOM_ENDED")
const expired = join({ room: { ...room, startedAt: new Date(NOW.getTime() - 121 * 60_000) }, relation: { isCreator: true } })
check("Lewat durasi → ROOM_EXPIRED", !expired.ok && expired.code === "ROOM_EXPIRED")
check("Belum mulai tidak dianggap lewat durasi", join({ room: { ...room, startedAt: null }, relation: { isCreator: true } }).ok)
const locked = join({ actor: murid, room: { ...room, isLocked: true }, relation: { isGroupMember: true } })
check("Terkunci → murid baru ditolak (ROOM_LOCKED)", !locked.ok && locked.code === "ROOM_LOCKED")
check("Terkunci → peserta lama boleh masuk lagi", join({ actor: murid, room: { ...room, isLocked: true }, relation: { isGroupMember: true, isExistingParticipant: true } }).ok)
check("Terkunci → host tetap boleh", join({ room: { ...room, isLocked: true }, relation: { isCreator: true } }).ok)
const full = join({ actor: murid, activeOthers: 50, relation: { isGroupMember: true } })
check("Penuh → murid ditolak (ROOM_FULL)", !full.ok && full.code === "ROOM_FULL")
check("Penuh → host tetap boleh", join({ activeOthers: 50, relation: { isCreator: true } }).ok)
check("49 orang lain → masih boleh", join({ actor: murid, activeOthers: 49, relation: { isGroupMember: true } }).ok)
const removed = join({ actor: murid, relation: { isGroupMember: true, isRemoved: true } })
check("Pernah dikeluarkan → REMOVED", !removed.ok && removed.code === "REMOVED")
check("Semua pesan tolak berbahasa Indonesia", [outsider, locked, full, ended, expired, removed].every((d) => !d.ok && /[a-z]/.test(d.message) && !/forbidden|denied/i.test(d.message)))

console.log("\n5. Ruang MURID/GURU (aturan Fase 2, sudah ditegakkan)")
const mroom = { ...room, kind: "MURID" as const, maxParticipants: 8, maxDurationMin: 60 }
check("Murid sekelas boleh masuk ruang MURID", join({ actor: murid, room: mroom, relation: { isGroupMember: true } }).ok)
check("Guru tidak masuk ruang MURID", !join({ actor: guru, room: mroom, relation: { isGroupMember: true } }).ok)
check("Junior tidak masuk ruang MURID", !join({ actor: junior, room: mroom, relation: { isGroupMember: true } }).ok)
check("Murid bukan sekelas ditolak", !join({ actor: murid, room: mroom }).ok)
const groom = { ...room, kind: "GURU" as const }
check("Murid tidak masuk ruang GURU", !join({ actor: murid, room: groom, relation: { isGroupMember: true } }).ok)

console.log("\n6. Sumber publish & caps")
check("Tanpa konteks (pemanggil Fase 1) publish = kamera + mikrofon saja", JSON.stringify(publishSourcesFor("MEMBER", "MURID")) === '["camera","microphone"]')
check("Tanpa konteks, host pun tanpa screen share", !publishSourcesFor("HOST", "GURU").includes("screen_share" as never))
check("Caps MURID 30 org / 45 mnt", JUMPA_CAPS.MURID.maxParticipants === 30 && JUMPA_CAPS.MURID.maxDurationMin === 45)
check("Caps KELAS 30 org / 45 mnt", capsFor("KELAS").maxParticipants === 30 && capsFor("KELAS").maxDurationMin === 45)
check("isPastDuration tepat di batas = belum lewat", !isPastDuration(new Date(NOW.getTime() - 60 * 60_000), 60, NOW))

console.log("\n7. Kode ruang")
const codes = new Set(Array.from({ length: 500 }, () => generateRoomCode()))
check("500 kode unik", codes.size === 500)
check("Semua kode valid xxx-xxxx-xxx", [...codes].every(isValidRoomCode))
check("Tanpa karakter ambigu (0 o 1 l i)", [...codes].every((c) => !/[01loi]/.test(c)))
check("Kode tidak valid ditolak", !isValidRoomCode("../etc") && !isValidRoomCode("ABC-DEFG-HIJ") && !isValidRoomCode(""))
check("Nama ruang LiveKit acak (bc-uuid)", /^bc-[0-9a-f-]{36}$/.test(generateLivekitRoomName()))

console.log("\n8. CSP & preferensi media")
check("CSP origin default jumpa.bahasacerdas.com", JSON.stringify(livekitCspOrigins("wss://jumpa.bahasacerdas.com")) === '["wss://jumpa.bahasacerdas.com","https://jumpa.bahasacerdas.com"]')
check("CSP origin ikut URL VPS lain", livekitCspOrigins("wss://media.contoh.id/").includes("wss://media.contoh.id"))
check("CSP abaikan URL non-ws", livekitCspOrigins("https://x.y").length === 0 && livekitCspOrigins("bukan url").length === 0)
check("Default media: kamera MATI, mik MATI", !DEFAULT_MEDIA_PREFS.camera && !DEFAULT_MEDIA_PREFS.mic)
// Fase 3: prefs punya field tambahan (kualitas, perangkat, dll.) → bandingkan kamera/mik saja.
const camMic = (p: { camera: boolean; mic: boolean }) => JSON.stringify({ camera: p.camera, mic: p.mic })
check("Prefs kosong → default", camMic(parseMediaPrefs(null)) === JSON.stringify({ camera: false, mic: false }))
check("Prefs tersimpan dibaca", camMic(parseMediaPrefs('{"camera":false,"mic":true}')) === JSON.stringify({ camera: false, mic: true }))
check("Prefs rusak → default", parseMediaPrefs("{rusak").camera === false)
check("Prefs tipe salah → default per field", camMic(parseMediaPrefs('{"camera":"no","mic":false}')) === JSON.stringify({ camera: false, mic: false }))

console.log("\n9. Helper UI")
check("initials", initials("Siti Nur Aisyah") === "SA" && initials("budi") === "B" && initials("  ") === "?")
check("Metadata palsu diabaikan", parseParticipantMeta('{"bcRole":"ADMIN","roomRole":"OWNER"}').bcRole === null)
check("Metadata valid terbaca", parseParticipantMeta('{"bcRole":"GURU","roomRole":"HOST"}').roomRole === "HOST")
check("Grid mobile maks 2 kolom", gridColumns(12, false) === 2 && gridColumns(2, false) === 1)
check("Grid desktop 3x3 untuk 9", gridColumns(9, true) === 3 && gridColumns(1, true) === 1)
const g6 = fitGrid(6, 1376, 720, 16, 16 / 9)
check("fitGrid desktop 6 peserta → 3 kolom, rasio 16:9", !!g6 && g6.cols === 3 && Math.abs(g6.tileW / g6.tileH - 16 / 9) < 0.02)
check("fitGrid: total grid muat di area", !!g6 && g6.cols * g6.tileW + 2 * 16 <= 1376 && Math.ceil(6 / g6.cols) * g6.tileH + 16 <= 720)
for (const w of [360, 390, 430]) {
  const m = fitGrid(6, w - 24, 600, 8, 4 / 5, 2)
  check(`fitGrid mobile ${w}px: maks 2 kolom, muat lebar`, !!m && m.cols <= 2 && m.cols * m.tileW + (m.cols - 1) * 8 <= w - 24)
}
check("fitGrid area kosong → null (fallback kolom)", fitGrid(4, 0, 0, 8, 1) === null && fitGrid(0, 100, 100, 8, 1) === null)
check("avatarTone stabil & 0–3", avatarTone("u-ani") === avatarTone("u-ani") && [..."abcdefgh"].every((c) => avatarTone(c) >= 0 && avatarTone(c) <= 3))

console.log("\n9b. Panggung webinar");
const hostActor = { userId: "guru-host", roomRole: "HOST" as const, effective: "GURU" as const };
const cohostActor = { userId: "guru-cohost", roomRole: "COHOST" as const, effective: "GURU" as const };
const memberTarget = { userId: "murid-1", roomRole: "MEMBER" as const, effective: "MURID" as const };
check("Alur panggung lama dinonaktifkan", !canModerate({ actor: hostActor, action: "ALLOW_STAGE", roomKind: "GURU", target: memberTarget }).ok);
check("Pemandu tidak mencabut izin media lewat alur panggung lama", !canModerate({ actor: hostActor, action: "REMOVE_STAGE", roomKind: "GURU", target: memberTarget }).ok);
check("Wakil pemandu tidak dapat mengatur panggung", !canModerate({ actor: cohostActor, action: "ALLOW_STAGE", roomKind: "GURU", target: memberTarget }).ok);
check("Pemandu tidak dapat mengatur panggung di rapat biasa", !canModerate({ actor: hostActor, action: "ALLOW_STAGE", roomKind: "KELAS", target: memberTarget }).ok);
check("Peserta biasa tidak dapat memberi izin panggung", !canModerate({ actor: { ...memberTarget, userId: "murid-2" }, action: "ALLOW_STAGE", roomKind: "GURU", target: { ...memberTarget, userId: "murid-3" } }).ok);

console.log("\n10. Struktur & guard")
const ROOT = pathJoin(import.meta.dirname, "..")
const read = (p: string) => readFileSync(pathJoin(ROOT, p), "utf-8")
const nextConfig = read("next.config.ts")
check("Permissions-Policy izinkan kamera untuk origin sendiri", nextConfig.includes("camera=(self)") && !nextConfig.includes('"camera=()'))
check("CSP connect-src memakai livekitCspOrigins", read("middleware.ts").includes("...livekitCspOrigins()"))
check("/jumpa/ self-auth (redirect ?next=)", read("lib/supabase/proxy.ts").includes('"/jumpa/"'))
check("Flag NEXT_PUBLIC_JUMPA_ENABLED default mati", read("lib/features.ts").includes('process.env.NEXT_PUBLIC_JUMPA_ENABLED === "true"'))
check("Layout JUMPA notFound bila flag mati", read("app/jumpa/layout.tsx").includes("if (!JUMPA_ENABLED) notFound()"))
for (const r of ["app/api/jumpa/rooms/route.ts", "app/api/jumpa/rooms/[code]/route.ts", "app/api/jumpa/rooms/[code]/token/route.ts"]) {
  const src = read(r)
  check(`${r}: flag guard + auth`, src.includes("jumpaDisabledResponse()") && src.includes("getUser()"))
}
check("Tombol KelasKu tersembunyi saat flag mati", read("components/jumpa/StartJumpaButton.tsx").includes("if (!JUMPA_ENABLED) return null"))
check("KelasKu memasang StartJumpaButton (lewat panel JUMPA kelas)", read("app/(dashboard)/guru/kelasku/page.tsx").includes("<KelasJumpaPanel groupId={activeGroup.id}") && read("components/jumpa/KelasJumpaPanel.tsx").includes("<StartJumpaButton groupId={groupId}"))
const migration = read("prisma/migrations/20261018000000_jumpa_phase1/migration.sql")
check("Migration: 3 tabel + RLS enable", ["JumpaRoom", "JumpaParticipant", "JumpaEvent"].every((t) => migration.includes(`CREATE TABLE "${t}"`) && migration.includes(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY`)))
check("Migration add-only (tanpa DROP/ALTER COLUMN tabel lama)", !/^\s*DROP\s/im.test(migration) && !/ALTER TABLE "(?!Jumpa)/.test(migration))
const css = read("components/jumpa/jumpa.css")
const roomView = read("components/jumpa/JumpaRoomView.tsx")
const dockStart = roomView.indexOf('aria-label="Kontrol ruang"')
check("Kontrol layar tersedia di bilah utama desktop jika diizinkan", roomView.slice(dockStart).includes("{wide && canScreen && ("))
check("Kontrol layar tersedia di menu HP jika diizinkan", roomView.slice(roomView.indexOf('aria-label="Menu lainnya"'), dockStart).includes("{!wide && canScreen && ("))
check("Hemat Data dapat diakses langsung dengan status tombol", /aria-pressed=\{prefs\.quality === "hemat"\}\s+aria-label="Hemat data"/.test(roomView.slice(dockStart)))
// Fase 3: header & dock pindah ke jumpa.css → hitung di TSX + CSS.
check("Bar kontrol & area video memakai safe-area kiri/kanan", ((roomView + css).match(/env\(safe-area-inset-left\)/g) ?? []).length >= 3)
check("Area video min-w-0 (tidak melebar keluar layar)", roomView.includes('min-h-0 min-w-0 flex-1" aria-label="Video peserta"'))
check("Tombol bulat menyusut di layar sempit (clamp)", /width: clamp\(46px, 12\.8vw, 5\dpx\)/.test(css))
check("Tile sempit: nama depan + badge 1 huruf (container query)", css.includes("@container jumpa-tile (max-width: 230px)") && read("components/jumpa/ParticipantTile.tsx").includes("jumpa-badge-mini"))
check("Indikator pembicara: tile data-speaking bercincin aksen", /\.jumpa-tile\[data-speaking="true"\] \{[^}]*var\(--jp-accent\)/.test(css))
check("Reduced motion: indikator pembicara tanpa animasi tapi tetap terlihat", /prefers-reduced-motion[\s\S]*data-speaking="true"\]::after \{ animation: none/.test(css))
check("jumpa.css tanpa hex hardcode (THEME RULE)", !/#[0-9a-fA-F]{3,8}\b/.test(css))
const ui = ["components/jumpa/JumpaLobby.tsx", "components/jumpa/JumpaRoomView.tsx", "components/jumpa/ParticipantTile.tsx", "components/jumpa/JumpaApp.tsx"].map(read).join("\n")
check("UI JUMPA tanpa bg-white/text-slate-900/hex", !/bg-white|text-slate-900|bg-\[#/.test(ui))
check("Label kontrol Bahasa Indonesia", ["Mikrofon", "Kamera", "Lainnya", "Keluar", "Gabung"].every((l) => ui.includes(l)))
const compose = read("ops/vps/docker-compose.yml")
check("Compose: livekit profile jumpa, 2 CPU / 1.5 GB", compose.includes('profiles: ["jumpa"]') && compose.replace(/\r\n/g, "\n").includes("cpus: 2.0\n    mem_limit: 1536m"))
check("Compose: 7880 hanya localhost", compose.includes('"127.0.0.1:7880:7880"'))
check("Caddy situs JUMPA opsional via import glob", read("ops/vps/Caddyfile").includes("import /etc/caddy/conf.d/*.caddy") && read("ops/vps/caddy/jumpa.caddy").includes("jumpa.bahasacerdas.com"))

console.log(`\n${passed} lulus, ${failed} gagal\n`)
if (failed > 0) process.exit(1)
