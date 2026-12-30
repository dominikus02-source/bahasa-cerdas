/**
 * Fixture QA lokal halaman absensi. Hanya bila BC_QA_FIXTURE=1.
 */
import "@/components/jumpa/jumpa.css";
import { notFound } from "next/navigation";
import AttendanceSheet from "@/components/jumpa/AttendanceSheet";
import type { MeetingAttendance } from "@/lib/jumpa/attendance";
import { QaControls } from "../../QaControls";

export const dynamic = "force-dynamic";

const sheet: MeetingAttendance = {
  code: "abc-defg-hij",
  title: "Bahasa Indonesia",
  place: "Kelas 8B",
  groupId: "g1",
  scheduledAt: "2026-12-28T02:30:00.000Z",
  startedAt: "2026-12-28T02:30:00.000Z",
  endedAt: "2026-12-28T03:15:00.000Z",
  maxDurationMin: 45,
  percent: 87,
  counts: { hadir: 24, terlambat: 2, sebagian: 1, tidakHadir: 4, izin: 1, sakit: 0 },
  rows: [
    { userId: "1", name: "Alya Putri", status: "HADIR", label: "Hadir", minutesLate: 0, minutesPresent: 45, rejoinCount: 0, joinCount: 1, firstJoinedAt: "2026-12-28T02:28:00.000Z", lastLeftAt: "2026-12-28T03:15:00.000Z", note: null, manual: false },
    { userId: "2", name: "Bima Saputra", status: "TERLAMBAT", label: "Telat 11 mnt", minutesLate: 11, minutesPresent: 33, rejoinCount: 1, joinCount: 2, firstJoinedAt: "2026-12-28T02:41:00.000Z", lastLeftAt: "2026-12-28T03:15:00.000Z", note: null, manual: false },
    { userId: "3", name: "Citra Nabila", status: "HADIR", label: "Hadir", minutesLate: 0, minutesPresent: 44, rejoinCount: 0, joinCount: 1, firstJoinedAt: "2026-12-28T02:30:00.000Z", lastLeftAt: "2026-12-28T03:15:00.000Z", note: null, manual: false },
    { userId: "4", name: "Dimas Pratama", status: "TIDAK_HADIR", label: "Tidak hadir", minutesLate: 0, minutesPresent: 0, rejoinCount: 0, joinCount: 0, firstJoinedAt: null, lastLeftAt: null, note: null, manual: false },
    { userId: "5", name: "Eka Wulandari", status: "IZIN", label: "Izin", minutesLate: 0, minutesPresent: 0, rejoinCount: 0, joinCount: 0, firstJoinedAt: null, lastLeftAt: null, note: "Surat izin dari wali", manual: true },
    { userId: "6", name: "Fajar Ramadhan", status: "SEBAGIAN", label: "Sebagian", minutesLate: 1, minutesPresent: 12, rejoinCount: 0, joinCount: 1, firstJoinedAt: "2026-12-28T02:31:00.000Z", lastLeftAt: "2026-12-28T02:43:00.000Z", note: null, manual: false },
    { userId: "7", name: "Gita Anggraini", status: "HADIR", label: "Hadir", minutesLate: 0, minutesPresent: 45, rejoinCount: 0, joinCount: 1, firstJoinedAt: "2026-12-28T02:29:00.000Z", lastLeftAt: "2026-12-28T03:15:00.000Z", note: null, manual: false },
  ],
};

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === "production" || process.env.BC_QA_FIXTURE !== "1") notFound();
  const q = await searchParams;
  const theme = q.theme === "dark" ? "dark" : "light";
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: `document.documentElement.classList.toggle("dark", ${theme === "dark"});` }} />
      <style>{`nextjs-portal{display:none!important}`}</style>
      <QaControls theme={theme} app={false} />
      <div className="jumpa-scope"><AttendanceSheet initial={sheet} backHref="/jumpa/riwayat" backLabel="Riwayat · Kelas 8B" /></div>
    </>
  );
}
