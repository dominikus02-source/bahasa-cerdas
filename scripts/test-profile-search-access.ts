/**
 * PP TUNAS KK06 — pencarian GET /api/user/profile hanya untuk relasi sah.
 * Tanpa basis data. Mengunci aturan akses, penyamaran nama murid, dan rute.
 */
import { readFileSync } from "fs";
import { join } from "path";
import {
  normalizeProfileSearchQuery,
  presentProfileSearchHit,
  resolveProfileSearchScope,
  searchVisibleUsers,
  type ProfileSearchActor,
  type ProfileSearchDb,
  type ProfileSearchHit,
} from "../lib/user/profile-search";

let fail = 0;
const ok = (label: string, cond: boolean) => {
  if (!cond) fail++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}`);
};

const sid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const own: ProfileSearchActor = { id: "own", role: "MURID", supabaseId: sid(1) };
const peerHit: ProfileSearchHit = {
  id: "peer",
  fullName: "Nama Lengkap Teman",
  nickname: "TemanKelas",
  avatar: "https://invalid.example/peer.png",
  role: "MURID",
};
const teacherHit: ProfileSearchHit = {
  id: "teacher",
  fullName: "Bu Guru",
  nickname: null,
  avatar: "https://invalid.example/guru.png",
  role: "GURU",
};

ok("kueri kosong ditolak", normalizeProfileSearchQuery("") === null);
ok("kueri satu huruf ditolak", normalizeProfileSearchQuery("a") === null);
ok("kueri spasi saja ditolak", normalizeProfileSearchQuery("   ") === null);
ok("kueri dua huruf diterima", normalizeProfileSearchQuery("  Bu ") === "Bu");
ok("kueri dipotong 80 karakter", (normalizeProfileSearchQuery("x".repeat(90)) ?? "").length === 80);

ok("admin adalah staf", isStaff({ id: "a", role: "ADMIN" }));
ok("founder adalah staf meski peran GURU", isStaff({ id: "f", role: "GURU", isFounder: true }));
ok("murid bukan staf", !isStaff(own));
ok("umum bukan staf", !isStaff({ id: "u", role: "UMUM" }));

const peerView = presentProfileSearchHit(peerHit, own);
ok("murid melihat nama panggilan teman, bukan nama lengkap", peerView.fullName === "TemanKelas");
ok("murid tidak melihat avatar teman", peerView.avatar === null);
ok("hasil pencarian tidak memuat xp/level/streak/league",
  !("xp" in peerView) && !("level" in peerView) && !("streak" in peerView) && !("league" in peerView));

const nameless = presentProfileSearchHit({ ...peerHit, nickname: "  " }, own);
ok("tanpa nama panggilan, murid melihat label publik", nameless.fullName === "Murid BahasaCerdas");

const selfView = presentProfileSearchHit({ ...peerHit, id: "own" }, own);
ok("murid tetap melihat nama lengkap sendiri", selfView.fullName === "Nama Lengkap Teman");

const guruView = presentProfileSearchHit(peerHit, { id: "teacher", role: "GURU" });
ok("guru melihat nama lengkap murid kelasnya", guruView.fullName === "Nama Lengkap Teman");
ok("guru melihat avatar murid kelasnya", guruView.avatar === peerHit.avatar);

const teacherToStudent = presentProfileSearchHit(teacherHit, own);
ok("murid melihat nama guru", teacherToStudent.fullName === "Bu Guru");

function isStaff(actor: ProfileSearchActor) {
  return actor.isFounder === true || actor.role === "ADMIN";
}

type GroupRow = {
  id: string;
  isActive: boolean;
  teacherId: string;
  members: Array<{ role: string; user: { id: string; role: string; supabaseId: string } }>;
};

function fakeDb(opts: {
  groups: GroupRow[];
  consents?: Array<{ studentAuthId: string; guardianAuthId?: string; status: string; verifiedUntil: Date }>;
  users?: Array<ProfileSearchHit & { supabaseId?: string }>;
}): ProfileSearchDb {
  const users = opts.users ?? [];
  return {
    group: {
      findMany: async ({ where }) => {
        const teacherId = typeof where?.teacherId === "string" ? where.teacherId : undefined;
        const memberUserId = where?.members && "some" in where.members
          ? (where.members.some as { userId?: string | { in?: string[] } }).userId
          : undefined;
        return opts.groups.filter((group) => {
          if (where?.isActive === true && !group.isActive) return false;
          if (teacherId && group.teacherId !== teacherId) return false;
          if (typeof memberUserId === "string") {
            return group.members.some((member) => member.user.id === memberUserId && ["member", "ketua"].includes(member.role));
          }
          if (memberUserId && typeof memberUserId === "object" && memberUserId.in) {
            return group.members.some((member) => memberUserId.in!.includes(member.user.id));
          }
          return true;
        }).map((group) => ({ teacherId: group.teacherId, members: group.members }));
      },
    },
    studentGuardianConsent: {
      findMany: async ({ where }) => {
        const rows = opts.consents ?? [];
        return rows.filter((row) => {
          if (where?.guardianAuthId && row.guardianAuthId !== where.guardianAuthId) return false;
          if (where?.status && row.status !== where.status) return false;
          if (where?.verifiedUntil && typeof where.verifiedUntil === "object" && "gt" in where.verifiedUntil) {
            if (!(row.verifiedUntil.getTime() > (where.verifiedUntil.gt as Date).getTime())) return false;
          }
          const studentFilter = where?.studentAuthId;
          if (studentFilter && typeof studentFilter === "object" && "in" in studentFilter) {
            return (studentFilter.in as string[]).includes(row.studentAuthId);
          }
          return true;
        });
      },
    },
    user: {
      findMany: async ({ where, take }) => {
        const idIn = where?.id && typeof where.id === "object" && "in" in where.id ? (where.id.in as string[]) : null;
        const supabaseIn = where?.supabaseId && typeof where.supabaseId === "object" && "in" in where.supabaseId
          ? (where.supabaseId.in as string[])
          : null;
        const role = typeof where?.role === "string" ? where.role : undefined;
        const or = Array.isArray(where?.OR) ? where.OR : null;
        const matched = users.filter((user) => {
          if (idIn && !idIn.includes(user.id)) return false;
          if (supabaseIn && !supabaseIn.includes(user.supabaseId ?? "")) return false;
          if (role && user.role !== role) return false;
          if (where?.fullName && typeof where.fullName === "object" && "not" in where.fullName && user.fullName === where.fullName.not) {
            return false;
          }
          if (!or) return true;
          return or.some((clause) => {
            const full = clause && typeof clause === "object" && "fullName" in clause ? clause.fullName : null;
            const nick = clause && typeof clause === "object" && "nickname" in clause ? clause.nickname : null;
            const contains = (value: string | null | undefined, filter: unknown) => {
              if (!filter || typeof filter !== "object" || !("contains" in filter)) return false;
              return (value ?? "").toLowerCase().includes(String((filter as { contains: string }).contains).toLowerCase());
            };
            return contains(user.fullName, full) || contains(user.nickname, nick);
          });
        });
        return matched.slice(0, take ?? matched.length);
      },
    },
  };
}

const groups: GroupRow[] = [
  {
    id: "active",
    isActive: true,
    teacherId: "teacher",
    members: [
      { role: "member", user: { id: "own", role: "MURID", supabaseId: sid(1) } },
      { role: "ketua", user: { id: "peer", role: "MURID", supabaseId: sid(2) } },
      { role: "member", user: { id: "revoked", role: "MURID", supabaseId: sid(4) } },
    ],
  },
  {
    id: "other",
    isActive: true,
    teacherId: "outsider",
    members: [{ role: "member", user: { id: "stranger", role: "MURID", supabaseId: sid(3) } }],
  },
  {
    id: "closed",
    isActive: false,
    teacherId: "teacher",
    members: [{ role: "member", user: { id: "alumni", role: "MURID", supabaseId: sid(5) } }],
  },
];

const directory: Array<ProfileSearchHit & { supabaseId?: string }> = [
  { id: "own", fullName: "Murid Sendiri", nickname: "Saya", avatar: null, role: "MURID", supabaseId: sid(1) },
  { id: "peer", fullName: "Nama Lengkap Teman", nickname: "TemanKelas", avatar: "https://invalid.example/peer.png", role: "MURID", supabaseId: sid(2) },
  { id: "stranger", fullName: "Murid Kelas Lain", nickname: "Asing", avatar: null, role: "MURID", supabaseId: sid(3) },
  { id: "revoked", fullName: "Murid Dicabut", nickname: "Cabut", avatar: null, role: "MURID", supabaseId: sid(4) },
  { id: "alumni", fullName: "Murid Kelas Tutup", nickname: "Alumni", avatar: null, role: "MURID", supabaseId: sid(5) },
  { id: "teacher", fullName: "Bu Guru", nickname: null, avatar: null, role: "GURU", supabaseId: sid(6) },
  { id: "outsider", fullName: "Pak Luar", nickname: null, avatar: null, role: "GURU", supabaseId: sid(7) },
  { id: "child", fullName: "Anak Wali", nickname: "Anak", avatar: null, role: "MURID", supabaseId: sid(8) },
  { id: "child-teacher", fullName: "Guru Anak", nickname: null, avatar: null, role: "GURU", supabaseId: sid(9) },
];

async function main() {
  const previous = process.env.BC_REQUIRE_STUDENT_VERIFICATION;
  process.env.BC_REQUIRE_STUDENT_VERIFICATION = "1";
  try {
    const db = fakeDb({
      groups: [
        ...groups,
        {
          id: "child-class",
          isActive: true,
          teacherId: "child-teacher",
          members: [{ role: "member", user: { id: "child", role: "MURID", supabaseId: sid(8) } }],
        },
      ],
      consents: [
        { studentAuthId: sid(4), status: "REVOKED", verifiedUntil: new Date(Date.now() + 60_000) },
        { studentAuthId: sid(8), guardianAuthId: sid(10), status: "GRANTED", verifiedUntil: new Date(Date.now() + 60_000) },
        { studentAuthId: sid(3), guardianAuthId: sid(10), status: "REVOKED", verifiedUntil: new Date(Date.now() + 60_000) },
      ],
      users: directory,
    });

    const staffScope = await resolveProfileSearchScope({ id: "admin", role: "ADMIN" }, db);
    ok("admin mencari tanpa batas id", staffScope === null);

    const guruScope = await resolveProfileSearchScope({ id: "teacher", role: "GURU", supabaseId: sid(6) }, db);
    ok("guru menemukan murid kelas aktifnya", Boolean(guruScope?.includes("peer") && guruScope.includes("own")));
    ok("guru tidak menemukan murid kelas lain", !guruScope?.includes("stranger"));
    ok("guru tidak menemukan murid kelas nonaktif", !guruScope?.includes("alumni"));
    ok("guru tidak menemukan murid dengan persetujuan dicabut", !guruScope?.includes("revoked"));

    const muridScope = await resolveProfileSearchScope(own, db);
    ok("murid menemukan teman sekelas dan gurunya", Boolean(muridScope?.includes("peer") && muridScope.includes("teacher")));
    ok("murid tidak menemukan murid kelas lain", !muridScope?.includes("stranger"));
    ok("murid tidak menemukan guru kelas lain", !muridScope?.includes("outsider"));

    const umumScope = await resolveProfileSearchScope({ id: "wali", role: "UMUM", supabaseId: sid(10) }, db);
    ok("wali hanya menemukan anak tertaut dan gurunya",
      Boolean(umumScope?.includes("child") && umumScope.includes("child-teacher") && !umumScope.includes("stranger") && !umumScope.includes("peer")));

    const umumKosong = await resolveProfileSearchScope({ id: "tamu", role: "UMUM", supabaseId: sid(11) }, db);
    ok("umum tanpa tautan wali hanya melihat dirinya", umumKosong?.length === 1 && umumKosong[0] === "tamu");

    const muridHits = await searchVisibleUsers(own, "Teman", db);
    ok("pencarian murid tidak membocorkan nama lengkap teman", muridHits.length === 1 && muridHits[0]?.fullName === "TemanKelas");
    ok("pencarian murid tidak mengembalikan murid luar", muridHits.every((hit) => hit.id !== "stranger"));

    const strangerHits = await searchVisibleUsers(own, "Lain", db);
    ok("murid tidak bisa mencari murid kelas lain lewat nama", strangerHits.length === 0);

    const guruHits = await searchVisibleUsers({ id: "teacher", role: "GURU", supabaseId: sid(6) }, "Lengkap", db);
    ok("guru menemukan murid kelasnya dengan nama lengkap", guruHits.some((hit) => hit.id === "peer" && hit.fullName === "Nama Lengkap Teman"));
  } finally {
    if (previous === undefined) delete process.env.BC_REQUIRE_STUDENT_VERIFICATION;
    else process.env.BC_REQUIRE_STUDENT_VERIFICATION = previous;
  }

  const route = readFileSync(join(process.cwd(), "app/api/user/profile/route.ts"), "utf8");
  const helper = readFileSync(join(process.cwd(), "lib/user/profile-search.ts"), "utf8");
  ok("GET menolak kueri pendek", /Ketik minimal 2 huruf untuk mencari/.test(route));
  ok("GET memakai searchVisibleUsers", /searchVisibleUsers\(user, query\)/.test(route));
  ok("GET tidak lagi mengambil 20 pengguna tanpa filter", !/where: query \? \{ fullName: \{ contains: query/.test(route));
  ok("GET tidak mengembalikan xp, level, streak, league",
    !/xp: true/.test(route) && !/level: true/.test(route) && !/streak: true/.test(route) && !/league: true/.test(route));
  ok("PATCH profil tetap ada", /export async function PATCH/.test(route) && /AVATAR_LOCKED/.test(route));
  ok("helper membatasi hasil pada id relasi", /id: \{ in: scope \}/.test(helper));
  ok("helper menyamarkan murid bagi teman sekelas", /Murid BahasaCerdas/.test(helper));

  console.log(fail === 0 ? "\nSEMUA LULUS" : `\n${fail} GAGAL`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
