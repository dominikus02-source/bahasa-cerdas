import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { isValidRoomCode } from "@/lib/jumpa/code";
import { loadMeetingAttendance } from "@/lib/jumpa/attendance";
import AttendanceSheet from "@/components/jumpa/AttendanceSheet";

export const dynamic = "force-dynamic";

export default async function JumpaAbsensiPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!isValidRoomCode(code)) notFound();
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/jumpa/riwayat/${code}/absensi`)}`);
  const sheet = await loadMeetingAttendance(user, code);
  if ("ok" in sheet) notFound();
  return <AttendanceSheet initial={sheet} backHref={`/jumpa/riwayat/${code}`} backLabel={sheet.place ? `Riwayat · ${sheet.place}` : "Riwayat"} />;
}
