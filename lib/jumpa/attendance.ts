/**
 * Absensi JUMPA: roster kelas, status otomatis, koreksi guru, rekap kelas.
 */
import { db } from "@/lib/db";
import { hasStudentConsentAccess } from "@/lib/auth/student-consent-access";
import { isValidRoomCode } from "./code";
import {
  ATTENDANCE_LABEL,
  attendancePercent,
  computeAttendance,
  isAttendanceStatus,
  type AttendanceStatus,
} from "./attendance-status";
import type { JumpaUserLike } from "./service";

export interface AttendanceRow {
  userId: string;
  name: string;
  status: AttendanceStatus;
  label: string;
  minutesLate: number;
  minutesPresent: number;
  rejoinCount: number;
  joinCount: number;
  firstJoinedAt: string | null;
  lastLeftAt: string | null;
  note: string | null;
  manual: boolean;
}

export interface MeetingAttendance {
  code: string;
  title: string;
  place: string | null;
  groupId: string | null;
  scheduledAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  maxDurationMin: number;
  percent: number;
  counts: { hadir: number; terlambat: number; sebagian: number; tidakHadir: number; izin: number; sakit: number };
  rows: AttendanceRow[];
}

type Fail = { ok: false; status: number; code: string; message: string };

async function canSeeAttendance(user: JumpaUserLike, room: { id: string; createdById: string; groupId: string | null }): Promise<boolean> {
  if (user.role === "ADMIN" || user.isFounder) return true;
  if (room.createdById === user.id) return true;
  if (room.groupId) {
    const group = await db.group.findUnique({ where: { id: room.groupId }, select: { teacherId: true } });
    if (group?.teacherId === user.id) return true;
  }
  const me = await db.jumpaParticipant.findUnique({
    where: { roomId_userId: { roomId: room.id, userId: user.id } },
    select: { roomRole: true, removedAt: true },
  });
  return Boolean(me && !me.removedAt && (me.roomRole === "HOST" || me.roomRole === "COHOST"));
}

function meetingWindow(room: { scheduledAt: Date | null; startedAt: Date | null; endedAt: Date | null; createdAt: Date; maxDurationMin: number }, now: Date) {
  const start = room.scheduledAt ?? room.startedAt ?? room.createdAt;
  const plannedEnd = new Date(start.getTime() + Math.max(1, room.maxDurationMin) * 60_000);
  const end = room.endedAt ?? (now.getTime() > start.getTime() && now.getTime() < plannedEnd.getTime() ? plannedEnd : now);
  return { start, end: end.getTime() > start.getTime() ? end : new Date(start.getTime() + 60_000) };
}

function presentSeconds(p: { lastJoinedAt: Date | null; lastLeftAt: Date | null; totalSeconds: number }, now: Date): number {
  const open = p.lastJoinedAt && (!p.lastLeftAt || p.lastLeftAt < p.lastJoinedAt)
    ? Math.max(0, Math.round((now.getTime() - p.lastJoinedAt.getTime()) / 1000))
    : 0;
  return p.totalSeconds + open;
}

export async function loadMeetingAttendance(user: JumpaUserLike, code: string, now = new Date()): Promise<MeetingAttendance | Fail> {
  if (!isValidRoomCode(code)) return { ok: false, status: 404, code: "NOT_FOUND", message: "Ruang tidak ditemukan." };
  const room = await db.jumpaRoom.findUnique({
    where: { code },
    select: {
      id: true, code: true, title: true, kind: true, groupId: true, createdById: true,
      scheduledAt: true, startedAt: true, endedAt: true, createdAt: true, maxDurationMin: true,
      participants: { select: { userId: true, firstJoinedAt: true, lastJoinedAt: true, lastLeftAt: true, totalSeconds: true, joinCount: true } },
      attendanceOverrides: { select: { userId: true, status: true, note: true } },
    },
  });
  if (!room) return { ok: false, status: 404, code: "NOT_FOUND", message: "Ruang tidak ditemukan." };
  if (!(await canSeeAttendance(user, room))) return { ok: false, status: 403, code: "FORBIDDEN", message: "Absensi hanya untuk pemandu, wakil pemandu, dan admin." };

  const memberIds = room.kind === "KELAS" && room.groupId
    ? (await db.groupMember.findMany({ where: { groupId: room.groupId }, select: { userId: true }, take: 200 })).map((m) => m.userId)
    : [];
  const ids = [...new Set([...memberIds, ...room.participants.filter((p) => p.joinCount > 0 || p.totalSeconds > 0).map((p) => p.userId)])];
  const people = ids.length
    ? await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true, nickname: true, role: true, supabaseId: true } })
    : [];
  const allowed = new Set<string>();
  for (const person of people) {
    if (person.role === "MURID" && person.supabaseId && !(await hasStudentConsentAccess(person.role, person.supabaseId))) continue;
    allowed.add(person.id);
  }

  const byParticipant = new Map(room.participants.map((p) => [p.userId, p]));
  const overrides = new Map(room.attendanceOverrides.filter((o) => isAttendanceStatus(o.status)).map((o) => [o.userId, o]));
  const { start, end } = meetingWindow(room, now);
  const names = new Map(people.map((p) => [p.id, (p.nickname || p.fullName || "Peserta").slice(0, 60)]));

  const rows: AttendanceRow[] = [...allowed].map((userId) => {
    const p = byParticipant.get(userId);
    const joined = Boolean(p && (p.joinCount > 0 || p.totalSeconds > 0));
    const override = overrides.get(userId);
    const computed = computeAttendance({
      firstJoinedAt: joined ? (p?.firstJoinedAt ?? p?.lastJoinedAt ?? null) : null,
      lastLeftAt: p?.lastLeftAt ?? null,
      totalSeconds: p ? presentSeconds(p, now) : 0,
      joinCount: p?.joinCount ?? 0,
      meetingStart: start,
      meetingEnd: end,
      override: override && isAttendanceStatus(override.status) ? override.status : null,
    });
    return {
      userId,
      name: names.get(userId) ?? "Peserta",
      status: computed.status,
      label: computed.label,
      minutesLate: computed.minutesLate,
      minutesPresent: computed.minutesPresent,
      rejoinCount: computed.rejoinCount,
      joinCount: joined ? Math.max(1, p?.joinCount ?? 1) : 0,
      firstJoinedAt: joined ? (p?.firstJoinedAt ?? p?.lastJoinedAt)?.toISOString() ?? null : null,
      lastLeftAt: joined ? p?.lastLeftAt?.toISOString() ?? null : null,
      note: override?.note ?? null,
      manual: computed.manual,
    };
  }).sort((a, b) => a.name.localeCompare(b.name, "id"));

  const group = room.groupId ? await db.group.findUnique({ where: { id: room.groupId }, select: { name: true } }) : null;
  const counts = {
    hadir: rows.filter((r) => r.status === "HADIR").length,
    terlambat: rows.filter((r) => r.status === "TERLAMBAT").length,
    sebagian: rows.filter((r) => r.status === "SEBAGIAN").length,
    tidakHadir: rows.filter((r) => r.status === "TIDAK_HADIR").length,
    izin: rows.filter((r) => r.status === "IZIN").length,
    sakit: rows.filter((r) => r.status === "SAKIT").length,
  };
  return {
    code: room.code,
    title: room.title,
    place: group?.name ?? null,
    groupId: room.groupId,
    scheduledAt: room.scheduledAt?.toISOString() ?? null,
    startedAt: room.startedAt?.toISOString() ?? null,
    endedAt: room.endedAt?.toISOString() ?? null,
    maxDurationMin: room.maxDurationMin,
    percent: attendancePercent(rows),
    counts,
    rows,
  };
}

export async function correctAttendance(user: JumpaUserLike, code: string, userId: string, status: string, note?: string | null): Promise<{ ok: true } | Fail> {
  if (!isAttendanceStatus(status)) return { ok: false, status: 400, code: "BAD_REQUEST", message: "Status absensi tidak dikenali." };
  const current = await loadMeetingAttendance(user, code);
  if ("ok" in current) return current;
  const row = current.rows.find((r) => r.userId === userId);
  if (!row) return { ok: false, status: 404, code: "NOT_FOUND", message: "Peserta tidak ada di daftar absensi." };
  const room = await db.jumpaRoom.findUnique({ where: { code }, select: { id: true } });
  if (!room) return { ok: false, status: 404, code: "NOT_FOUND", message: "Ruang tidak ditemukan." };
  await db.$transaction([
    db.jumpaAttendanceOverride.upsert({
      where: { roomId_userId: { roomId: room.id, userId } },
      create: { roomId: room.id, userId, status, note: note?.slice(0, 200) || null, changedById: user.id },
      update: { status, note: note?.slice(0, 200) || null, changedById: user.id, changedAt: new Date() },
    }),
    db.jumpaAttendanceAudit.create({
      data: { roomId: room.id, userId, fromStatus: row.status, toStatus: status, changedById: user.id },
    }),
  ]);
  return { ok: true };
}

export interface ClassRecap {
  groupId: string;
  groupName: string;
  range: "minggu" | "bulan";
  meetings: number;
  percent: number;
  students: Array<{ userId: string; name: string; meetings: number; present: number; percent: number }>;
}

export async function loadClassRecap(user: JumpaUserLike, groupId: string, range: "minggu" | "bulan", now = new Date()): Promise<ClassRecap | Fail> {
  const group = await db.group.findUnique({ where: { id: groupId }, select: { id: true, name: true, teacherId: true } });
  if (!group) return { ok: false, status: 404, code: "NOT_FOUND", message: "Kelas tidak ditemukan." };
  const admin = user.role === "ADMIN" || user.isFounder;
  if (!admin && group.teacherId !== user.id) {
    const cohost = await db.jumpaParticipant.findFirst({
      where: { userId: user.id, roomRole: { in: ["HOST", "COHOST"] }, removedAt: null, room: { groupId } },
      select: { id: true },
    });
    if (!cohost) return { ok: false, status: 403, code: "FORBIDDEN", message: "Rekap absensi hanya untuk guru kelas, wakil pemandu, dan admin." };
  }
  const since = new Date(now.getTime() - (range === "bulan" ? 30 : 7) * 86_400_000);
  const rooms = await db.jumpaRoom.findMany({
    where: { groupId, kind: "KELAS", status: "ENDED", endedAt: { gte: since } },
    select: { code: true },
    orderBy: { endedAt: "desc" },
    take: 40,
  });
  const tallies = new Map<string, { name: string; meetings: number; present: number }>();
  let percentSum = 0;
  let counted = 0;
  for (const room of rooms) {
    const sheet = await loadMeetingAttendance(user, room.code, now);
    if ("ok" in sheet) continue;
    counted++;
    percentSum += sheet.percent;
    for (const row of sheet.rows) {
      const cur = tallies.get(row.userId) ?? { name: row.name, meetings: 0, present: 0 };
      cur.meetings++;
      if (row.status === "HADIR" || row.status === "TERLAMBAT" || row.status === "SEBAGIAN") cur.present++;
      tallies.set(row.userId, cur);
    }
  }
  return {
    groupId: group.id,
    groupName: group.name,
    range,
    meetings: counted,
    percent: counted ? Math.round(percentSum / counted) : 0,
    students: [...tallies.entries()].map(([userId, s]) => ({
      userId,
      name: s.name,
      meetings: s.meetings,
      present: s.present,
      percent: s.meetings ? Math.round((s.present / s.meetings) * 100) : 0,
    })).sort((a, b) => a.name.localeCompare(b.name, "id")),
  };
}

export function attendanceCsv(sheet: MeetingAttendance): string {
  const header = ["Nama", "Status", "Menit hadir", "Telat (menit)", "Masuk ulang", "Masuk pertama", "Keluar terakhir"];
  const lines = [header.join(",")];
  for (const row of sheet.rows) {
    const cells = [row.name, ATTENDANCE_LABEL[row.status], String(row.minutesPresent), String(row.minutesLate), String(row.rejoinCount), row.firstJoinedAt ?? "", row.lastLeftAt ?? ""];
    lines.push(cells.map(csvCell).join(","));
  }
  return `\uFEFF${lines.join("\n")}\n`;
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}
