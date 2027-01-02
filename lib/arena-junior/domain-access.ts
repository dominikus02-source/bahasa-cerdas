import { juniorTeacherGroupWhere } from "./teacher-home";
import { db } from "@/lib/db";
import { classifyJuniorClass, currentJuniorSchoolYear, decideJuniorAccess, type JuniorAccess } from "./domain";

// Real students deliberately remain closed for this candidate: the existing
// Group schema has academic year but no verified current semester/current class.
// Only a separate, reviewed release change may enable real learner access.
export async function resolveJuniorDomainAccess(user: { id: string; supabaseId: string; role: string; isFounder: boolean }, mfaRequired: boolean): Promise<JuniorAccess> {
  if (user.isFounder && process.env.ARENA_JUNIOR_FOUNDER_PREVIEW_ENABLED !== "true") return "closed";
  if (!user.isFounder && user.role === "GURU" && process.env.JUNIOR_TEACHER_HOME_ENABLED === "1") {
    const ownClass = await db.group.findFirst({where:juniorTeacherGroupWhere(user.id),select:{id:true}});
    return decideJuniorAccess({role:user.role,founder:false,mfaRequired:false,consent:false,kelas:"unverified",studentsEnabled:false,teachersEnabled:true,hasOwnJuniorClass:Boolean(ownClass)});
  }
  if (user.isFounder || user.role !== "MURID") return decideJuniorAccess({ role: user.role, founder: user.isFounder, mfaRequired, consent: false, kelas: "unverified", studentsEnabled: false });
  const memberships = await db.groupMember.findMany({
    where: { userId: user.id, group: { isActive: true } },
    select: { group: { select: { grade: true, isActive: true, tahunAjaran: true } } },
  });
  const kelas = classifyJuniorClass(memberships.map(m => m.group), currentJuniorSchoolYear());
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user.supabaseId);
  const consent = isUuid ? await db.studentGuardianConsent.findUnique({ where: { studentAuthId: user.supabaseId }, select: { status: true, verifiedUntil: true } }) : null;
  return decideJuniorAccess({
    role: user.role, founder: false, mfaRequired: false, kelas,
    consent: consent?.status === "GRANTED" && consent.verifiedUntil.getTime() > Date.now(),
    studentsEnabled: false,
  });
}
