/**
 * Status absensi JUMPA. Jalankan: npm run test:jumpa-attendance
 */
import { readFileSync } from "fs";
import { join } from "path";
import { ATTENDANCE_LATE_AFTER_MIN, ATTENDANCE_PARTIAL_RATIO, attendancePercent, computeAttendance } from "../lib/jumpa/attendance-status";

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean) {
  if (cond) { passed++; console.log(`  ✅ ${label}`); }
  else { failed++; console.log(`  ❌ ${label}`); }
}

const start = new Date("2026-12-28T02:30:00.000Z");
const end = new Date("2026-12-28T03:15:00.000Z");
const base = { lastLeftAt: end, meetingStart: start, meetingEnd: end, override: null };

console.log("\n=== ABSENSI JUMPA ===\n");
check("Ambang telat 10 menit", ATTENDANCE_LATE_AFTER_MIN === 10);
check("Ambang sebagian setengah pertemuan", ATTENDANCE_PARTIAL_RATIO === 0.5);

const hadir = computeAttendance({ ...base, firstJoinedAt: new Date("2026-12-28T02:32:00.000Z"), totalSeconds: 40 * 60, joinCount: 1 });
check("Masuk dalam 10 menit dan cukup lama → Hadir", hadir.status === "HADIR");

const telat = computeAttendance({ ...base, firstJoinedAt: new Date("2026-12-28T02:41:00.000Z"), totalSeconds: 30 * 60, joinCount: 2 });
check("Masuk setelah 10 menit → Terlambat", telat.status === "TERLAMBAT" && telat.minutesLate === 11);
check("Label telat menyebut menit", telat.label === "Telat 11 mnt");
check("Masuk ulang dihitung", telat.rejoinCount === 1);

const sebagian = computeAttendance({ ...base, firstJoinedAt: new Date("2026-12-28T02:31:00.000Z"), totalSeconds: 10 * 60, joinCount: 1 });
check("Hadir kurang dari setengah durasi → Sebagian", sebagian.status === "SEBAGIAN");

const absen = computeAttendance({ ...base, firstJoinedAt: null, totalSeconds: 0, joinCount: 0 });
check("Tidak pernah masuk → Tidak hadir", absen.status === "TIDAK_HADIR");

const izin = computeAttendance({ ...base, firstJoinedAt: null, totalSeconds: 0, joinCount: 0, override: "IZIN" });
check("Koreksi guru Izin menang", izin.status === "IZIN" && izin.manual);

check("Persen kehadiran menghitung hadir, telat, dan sebagian", attendancePercent([{ status: "HADIR" }, { status: "TERLAMBAT" }, { status: "TIDAK_HADIR" }, { status: "IZIN" }]) === 50);

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
check("API absensi memakai getUser", read("app/api/jumpa/absensi/[code]/route.ts").includes("getUser()"));
check("Ekspor menyediakan csv, xlsx, pdf", read("app/api/jumpa/absensi/[code]/ekspor/route.ts").includes("xlsx") && read("app/api/jumpa/absensi/[code]/ekspor/route.ts").includes("pdf"));
check("Bisukan semua dan turunkan tangan ada di moderasi", read("app/api/jumpa/rooms/[code]/moderation/route.ts").includes("MUTE_ALL") && read("lib/jumpa/room-actions.ts").includes("LOWER_HANDS"));
check("Kontrol HP memuat Layar, Tangan, Reaksi", read("components/jumpa/JumpaRoomView.tsx").includes("jumpa-ctl-label\">Layar") && read("components/jumpa/JumpaRoomView.tsx").includes(">Reaksi<"));
check("Antrean tangan HP punya Beri giliran", read("components/jumpa/JumpaRoomView.tsx").includes("Beri giliran"));
check("Jam masuk pertama dicatat saat peserta benar-benar masuk", read("lib/jumpa/background.ts").includes("firstJoinedAt: at"));
check("Absensi memakai durasi ruang dan detik yang masih berjalan", read("lib/jumpa/attendance.ts").includes("maxDurationMin") && read("lib/jumpa/attendance.ts").includes("presentSeconds"));
check("Logo resmi di ruang dan absensi", read("components/jumpa/JumpaRoomView.tsx").includes("JumpaLogo") && read("components/jumpa/AttendanceSheet.tsx").includes("JumpaLogo"));

console.log(`\n${failed === 0 ? "LULUS" : "GAGAL"} ${passed} lulus, ${failed} gagal\n`);
if (failed) process.exit(1);
