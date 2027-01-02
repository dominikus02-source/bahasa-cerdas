import { JuniorPilotCard } from "@/components/admin/JuniorPilotCard";
import { NalarTeacherCard } from "@/components/guru/NalarTeacherCard";
import { teacherAllowed } from "@/lib/nalar/preview-gate.mjs";
import { NalarFounderCard } from "@/components/admin/NalarFounderCard";
import { Suspense } from "react";
import { TeacherClassLinks } from "@/components/guru/TeacherClassLinks";
import GuruBerandaClient from "@/components/guru/GuruBerandaClient";
import { getUser } from "@/lib/supabase/server";

function resolveGreetingName(user: Awaited<ReturnType<typeof getUser>>): string {
  const nickname = user?.nickname?.trim();
  if (nickname) return nickname;

  const fullName = user?.fullName?.trim();
  if (fullName) return fullName.split(/\s+/)[0] || fullName;

  return "Guru";
}

export default async function GuruBerandaPage() {
  const user = await getUser();

  return (
    <>
      {teacherAllowed(user) ? <NalarTeacherCard user={user} /> : <NalarFounderCard user={user} />}
      <JuniorPilotCard user={user} />
      <GuruBerandaClient
        displayName={resolveGreetingName(user)}
        userKey={user?.id ?? null}
        classLinks={user && (user.role === "GURU" || user.isFounder) ? (
          <Suspense fallback={<p role="status" className="text-sm text-bc-text-2">Memuat kelas…</p>}>
            <TeacherClassLinks teacherId={user.id} />
          </Suspense>
        ) : null}
      />
    </>
  );
}
