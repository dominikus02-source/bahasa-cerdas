import { db } from "@/lib/db";
import { resolveIdentity, type IdentitySource } from "@/lib/account/identity";
import { requiresStudentVerification } from "@/lib/auth/student-provisioning";
import type { Prisma } from "@prisma/client";

export type KaryaActor = { id: string; role: string; isFounder?: boolean };
export type KaryaAudience = { ids: string[] | null; groupAllowed: boolean };
const memberRoles = ["member", "ketua"];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const karyaPrivateHeaders = { "Cache-Control": "private, no-store" };

export function canUseKarya(actor: KaryaActor | null): actor is KaryaActor {
  return Boolean(actor && (actor.isFounder || ["ADMIN", "GURU", "MURID"].includes(actor.role)));
}

export function isKaryaStaff(actor: KaryaActor) {
  return actor.isFounder === true || actor.role === "ADMIN";
}

// Classroom membership, not a mutable school-name string or requested URL scope,
// determines who may discover works. A missing group never broadens access.
export async function getKaryaAudience(actor: KaryaActor, groupId?: string | null): Promise<KaryaAudience> {
  if (!canUseKarya(actor)) return { ids: [], groupAllowed: false };
  const staff = isKaryaStaff(actor);
  const groupWhere: Prisma.GroupWhereInput = {
    isActive: true,
    ...(groupId ? { id: groupId } : {}),
    ...(!staff ? actor.role === "GURU"
      ? { teacherId: actor.id }
      : { members: { some: { userId: actor.id, role: { in: memberRoles } } } }
      : {}),
  };
  if (staff && !groupId) return { ids: null, groupAllowed: true };
  const groups = await db.group.findMany({
    where: groupWhere,
    select: { teacherId: true, members: { where: { role: { in: memberRoles } }, select: { user: { select: { id: true, role: true, supabaseId: true } } } } },
  });
  if (groupId && groups.length === 0) return { ids: [], groupAllowed: false };
  const members = groups.flatMap(group => group.members.map(member => member.user));
  const authIds = [...new Set(members.filter(member => requiresStudentVerification(member.role) && uuid.test(member.supabaseId)).map(member => member.supabaseId))];
  const consent = authIds.length ? await db.studentGuardianConsent.findMany({
    where: { studentAuthId: { in: authIds } },
    select: { studentAuthId: true, status: true, verifiedUntil: true },
  }) : [];
  const denied = new Set(consent.filter(row => row.status !== "GRANTED" || row.verifiedUntil.getTime() <= Date.now()).map(row => row.studentAuthId));
  const ids = [...new Set([
    ...(!groupId ? [actor.id] : []),
    ...groups.map(group => group.teacherId),
    ...members.filter(member => !denied.has(member.supabaseId)).map(member => member.id),
  ])];
  return { ids, groupAllowed: true };
}

export function audienceContains(audience: KaryaAudience, userId: string) {
  return audience.groupAllowed && (audience.ids === null || audience.ids.includes(userId));
}

export function audienceWhere(audience: KaryaAudience): Prisma.StudentKaryaWhereInput {
  return audience.ids === null && audience.groupAllowed ? {} : { userId: { in: audience.groupAllowed ? audience.ids ?? [] : [] } };
}

export async function accessibleKarya(actor: KaryaActor, id: string) {
  const audience = await getKaryaAudience(actor);
  const karya = await db.studentKarya.findFirst({
    where: { id, ...audienceWhere(audience) },
    select: { id: true, userId: true, title: true },
  });
  return karya ? { karya, audience } : null;
}

// Explicit response allowlist. Do not spread billing/account fields or student
// identity/profile data into peer responses or React client props.
export function karyaUser<T extends IdentitySource & {
  id: string; fullName: string; nickname?: string | null; avatar?: string | null;
  equippedFrame?: string | null; equippedNameColor?: string | null; equippedBadge?: string | null;
  playerProfile?: { currentRank?: string } | null;
}>(target: T, viewer: KaryaActor) {
  const own = target.id === viewer.id;
  const monitoring = viewer.role === "GURU" || isKaryaStaff(viewer);
  const student = target.role === "MURID";
  const displayName = student && !own && !monitoring
    ? target.nickname?.trim() || "Murid BahasaCerdas"
    : target.fullName;
  return {
    id: target.id, fullName: displayName, displayName,
    avatar: student && !own && !monitoring ? null : target.avatar ?? null,
    equippedFrame: target.equippedFrame, equippedNameColor: target.equippedNameColor,
    equippedBadge: target.equippedBadge, isFounder: target.isFounder,
    playerProfile: target.playerProfile,
    ...resolveIdentity(target),
  };
}

// Existing object URLs must not be redistributed while their storage ACL is reviewed.
// The original attachment records remain intact for owner access and migration.
export function karyaMedia<T extends { userId: string; coverImage?: string | null; photos?: string[] }>(work: T, viewer: KaryaActor) {
  return work.userId === viewer.id || isKaryaStaff(viewer)
    ? work
    : { ...work, coverImage: null, photos: [] };
}
