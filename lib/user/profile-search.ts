import { db } from "@/lib/db";
import { requiresStudentVerification } from "@/lib/auth/student-provisioning";
import type { Prisma } from "@prisma/client";

export const PROFILE_SEARCH_MIN_CHARS = 2;
export const PROFILE_SEARCH_MAX_CHARS = 80;
export const PROFILE_SEARCH_TAKE = 20;

const memberRoles = ["member", "ketua"];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const deletedName = "Akun dihapus";

export type ProfileSearchActor = {
  id: string;
  role: string;
  isFounder?: boolean;
  supabaseId?: string | null;
};

export type ProfileSearchHit = {
  id: string;
  fullName: string;
  nickname?: string | null;
  avatar?: string | null;
  role: string;
};

export type ProfileSearchDb = {
  group: { findMany: (args: Prisma.GroupFindManyArgs) => Promise<Array<{
    teacherId: string;
    members?: Array<{ user: { id: string; role: string; supabaseId: string } }>;
  }>> };
  studentGuardianConsent: { findMany: (args: Prisma.StudentGuardianConsentFindManyArgs) => Promise<Array<{
    studentAuthId: string;
    status: string;
    verifiedUntil: Date;
  }>> };
  user: { findMany: (args: Prisma.UserFindManyArgs) => Promise<ProfileSearchHit[]> };
};

export const profileSearchHeaders = { "Cache-Control": "private, no-store" };

export function isProfileSearchStaff(actor: ProfileSearchActor): boolean {
  return actor.isFounder === true || actor.role === "ADMIN";
}

export function normalizeProfileSearchQuery(raw: string | null | undefined): string | null {
  const query = (raw ?? "").trim().slice(0, PROFILE_SEARCH_MAX_CHARS);
  if (query.length < PROFILE_SEARCH_MIN_CHARS) return null;
  return query;
}

export function presentProfileSearchHit(target: ProfileSearchHit, viewer: ProfileSearchActor) {
  const own = target.id === viewer.id;
  const monitoring = viewer.role === "GURU" || isProfileSearchStaff(viewer);
  const hidePeerStudent = target.role === "MURID" && !own && !monitoring;
  const displayName = hidePeerStudent
    ? target.nickname?.trim() || "Murid BahasaCerdas"
    : target.fullName;
  return {
    id: target.id,
    fullName: displayName,
    avatar: hidePeerStudent ? null : target.avatar ?? null,
    role: target.role,
  };
}

function consentDenied(status: string, verifiedUntil: Date, now: number): boolean {
  return status !== "GRANTED" || verifiedUntil.getTime() <= now;
}

async function deniedStudentAuthIds(client: ProfileSearchDb, authIds: string[]): Promise<Set<string>> {
  if (!requiresStudentVerification("MURID") || authIds.length === 0) return new Set();
  const consent = await client.studentGuardianConsent.findMany({
    where: { studentAuthId: { in: authIds } },
    select: { studentAuthId: true, status: true, verifiedUntil: true },
  });
  const now = Date.now();
  return new Set(
    consent.filter((row) => consentDenied(row.status, row.verifiedUntil, now)).map((row) => row.studentAuthId),
  );
}

async function linkedChildIds(client: ProfileSearchDb, actor: ProfileSearchActor): Promise<string[]> {
  const guardianAuthId = actor.supabaseId?.trim() ?? "";
  if (!uuid.test(guardianAuthId)) return [];
  const links = await client.studentGuardianConsent.findMany({
    where: {
      guardianAuthId,
      status: "GRANTED",
      verifiedUntil: { gt: new Date() },
    },
    select: { studentAuthId: true },
  });
  const studentAuthIds = links.map((row) => row.studentAuthId).filter((id) => uuid.test(id) && id !== guardianAuthId);
  if (studentAuthIds.length === 0) return [];
  const children = await client.user.findMany({
    where: { supabaseId: { in: studentAuthIds }, role: "MURID" },
    select: { id: true },
  });
  return children.map((child) => child.id);
}

async function teacherIdsForStudents(client: ProfileSearchDb, studentIds: string[]): Promise<string[]> {
  if (studentIds.length === 0) return [];
  const groups = await client.group.findMany({
    where: {
      isActive: true,
      members: { some: { userId: { in: studentIds }, role: { in: memberRoles } } },
    },
    select: { teacherId: true },
  });
  return [...new Set(groups.map((group) => group.teacherId))];
}

async function classroomPeerIds(client: ProfileSearchDb, actor: ProfileSearchActor): Promise<string[]> {
  const groupWhere: Prisma.GroupWhereInput = {
    isActive: true,
    ...(actor.role === "GURU"
      ? { teacherId: actor.id }
      : { members: { some: { userId: actor.id, role: { in: memberRoles } } } }),
  };
  const groups = await client.group.findMany({
    where: groupWhere,
    select: {
      teacherId: true,
      members: {
        where: { role: { in: memberRoles } },
        select: { user: { select: { id: true, role: true, supabaseId: true } } },
      },
    },
  });
  const members = groups.flatMap((group) => (group.members ?? []).map((member) => member.user));
  const authIds = [
    ...new Set(
      members
        .filter((member) => member.role === "MURID" && uuid.test(member.supabaseId))
        .map((member) => member.supabaseId),
    ),
  ];
  const denied = await deniedStudentAuthIds(client, authIds);
  return [
    ...groups.map((group) => group.teacherId),
    ...members.filter((member) => !denied.has(member.supabaseId)).map((member) => member.id),
  ];
}

/** Staff: null (semua pengguna). Selain itu: id yang punya relasi sah. */
export async function resolveProfileSearchScope(
  actor: ProfileSearchActor,
  client: ProfileSearchDb = db as unknown as ProfileSearchDb,
): Promise<string[] | null> {
  if (isProfileSearchStaff(actor)) return null;

  const ids = new Set<string>([actor.id]);
  if (actor.role === "GURU" || actor.role === "MURID") {
    for (const id of await classroomPeerIds(client, actor)) ids.add(id);
  }

  const children = await linkedChildIds(client, actor);
  for (const id of children) ids.add(id);
  for (const id of await teacherIdsForStudents(client, children)) ids.add(id);
  return [...ids];
}

export async function searchVisibleUsers(
  actor: ProfileSearchActor,
  query: string,
  client: ProfileSearchDb = db as unknown as ProfileSearchDb,
) {
  const scope = await resolveProfileSearchScope(actor, client);
  if (scope && scope.length === 0) return [];

  const rows = await client.user.findMany({
    where: {
      ...(scope ? { id: { in: scope } } : {}),
      fullName: { not: deletedName },
      OR: [
        { fullName: { contains: query, mode: "insensitive" } },
        { nickname: { contains: query, mode: "insensitive" } },
      ],
    },
    select: { id: true, fullName: true, nickname: true, avatar: true, role: true },
    take: PROFILE_SEARCH_TAKE,
    orderBy: { fullName: "asc" },
  });

  return rows.map((row) => presentProfileSearchHit(row, actor));
}
