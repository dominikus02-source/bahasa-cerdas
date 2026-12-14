/**
 * Akses tinjauan jawaban: guru hanya melihat murid di kelasnya.
 * Tanpa basis data. Juga mengunci bahwa route tidak memberi jalan pintas founder.
 */
import * as fs from "fs";
import * as path from "path";
import { teacherOwnsStudent } from "../lib/simulation/teacher-review-access";

let failed = 0;
function ok(cond: boolean, message: string) {
  if (cond) console.log(`  ok  ${message}`);
  else {
    failed++;
    console.log(`  GAGAL  ${message}`);
  }
}

const classIds = ["murid-a", "murid-b"];
ok(teacherOwnsStudent("murid-a", classIds), "murid di kelas boleh ditinjau");
ok(!teacherOwnsStudent("murid-luar", classIds), "murid di luar kelas ditolak");
ok(!teacherOwnsStudent("murid-a", []), "kelas kosong menolak semua");
ok(!teacherOwnsStudent("", classIds), "id kosong ditolak");
ok(!teacherOwnsStudent("founder-bukan-murid", classIds), "founder yang bukan anggota kelas tidak lolos fungsi ini");

const route = fs.readFileSync(
  path.join(process.cwd(), "app/api/guru/simulasi/tinjauan/route.ts"),
  "utf8",
);
ok(route.includes("getTeacherStudentIds"), "route mengambil murid dari kelas guru");
ok(route.includes("teacherOwnsStudent"), "route memakai penjaga kepemilikan");
ok(route.includes("status: 403"), "penolakan memakai 403");
ok(!route.includes("isFounder"), "route tidak membuka semua murid untuk founder");
ok(route.includes("sectionScores"), "respons memuat skor per bagian");
ok(route.includes("buildAnswerReview"), "respons memuat tinjauan butir");

console.log(failed ? `\n${failed} gagal` : "\nsemua lulus");
if (failed) process.exit(1);
process.exit(0);
