/**
 * Status absensi JUMPA. Ambang mudah diubah di konstanta bawah.
 * Murni, tanpa DB — dites di scripts/test-jumpa-attendance.ts.
 */

export const ATTENDANCE_LATE_AFTER_MIN = 10;
export const ATTENDANCE_PARTIAL_RATIO = 0.5;

export const ATTENDANCE_STATUSES = ["HADIR", "TERLAMBAT", "SEBAGIAN", "TIDAK_HADIR", "IZIN", "SAKIT"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  HADIR: "Hadir",
  TERLAMBAT: "Terlambat",
  SEBAGIAN: "Sebagian",
  TIDAK_HADIR: "Tidak hadir",
  IZIN: "Izin",
  SAKIT: "Sakit",
};

export function isAttendanceStatus(value: string): value is AttendanceStatus {
  return (ATTENDANCE_STATUSES as readonly string[]).includes(value);
}

export interface AttendanceFacts {
  firstJoinedAt: Date | null;
  lastLeftAt: Date | null;
  totalSeconds: number;
  joinCount: number;
  meetingStart: Date;
  meetingEnd: Date;
  override: AttendanceStatus | null;
}

export interface AttendanceResult {
  status: AttendanceStatus;
  label: string;
  minutesLate: number;
  minutesPresent: number;
  rejoinCount: number;
  manual: boolean;
}

export function computeAttendance(facts: AttendanceFacts): AttendanceResult {
  const durationSec = Math.max(1, Math.round((facts.meetingEnd.getTime() - facts.meetingStart.getTime()) / 1000));
  const minutesPresent = Math.max(0, Math.round(facts.totalSeconds / 60));
  const rejoinCount = Math.max(0, facts.joinCount > 0 ? facts.joinCount - 1 : 0);
  const joined = Boolean(facts.firstJoinedAt) || facts.joinCount > 0 || facts.totalSeconds > 0;

  if (facts.override) {
    return {
      status: facts.override,
      label: ATTENDANCE_LABEL[facts.override],
      minutesLate: lateMinutes(facts),
      minutesPresent,
      rejoinCount,
      manual: true,
    };
  }
  if (!joined || !facts.firstJoinedAt) {
    return { status: "TIDAK_HADIR", label: ATTENDANCE_LABEL.TIDAK_HADIR, minutesLate: 0, minutesPresent: 0, rejoinCount: 0, manual: false };
  }

  const late = lateMinutes(facts);
  const partial = facts.totalSeconds < durationSec * ATTENDANCE_PARTIAL_RATIO;
  const status: AttendanceStatus = partial ? "SEBAGIAN" : late > 0 ? "TERLAMBAT" : "HADIR";
  return {
    status,
    label: status === "TERLAMBAT" ? `Telat ${late} mnt` : ATTENDANCE_LABEL[status],
    minutesLate: late,
    minutesPresent,
    rejoinCount,
    manual: false,
  };
}

function lateMinutes(facts: AttendanceFacts): number {
  if (!facts.firstJoinedAt) return 0;
  const grace = facts.meetingStart.getTime() + ATTENDANCE_LATE_AFTER_MIN * 60_000;
  if (facts.firstJoinedAt.getTime() <= grace) return 0;
  return Math.max(1, Math.round((facts.firstJoinedAt.getTime() - facts.meetingStart.getTime()) / 60_000));
}

export function attendancePercent(rows: Array<{ status: AttendanceStatus }>): number {
  if (rows.length === 0) return 0;
  const present = rows.filter((r) => r.status === "HADIR" || r.status === "TERLAMBAT" || r.status === "SEBAGIAN").length;
  return Math.round((present / rows.length) * 100);
}
