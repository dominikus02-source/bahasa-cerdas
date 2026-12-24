import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
type PraktikDb = Pick<Prisma.TransactionClient, "nilai"|"nilaiKategori"|"penugasanSubmission">;
import { upsertNilaiOtomatis } from "@/lib/penilaian/upsert-nilai";

export type PraktikRekapStatus = "synced" | "pending" | "conflict" | "unavailable";
type Context = { id: string; groupId: string; judul: string };
type Canonical = { praktikNilai: number | null; praktikCatatan: string | null; praktikDinilai: boolean };
export function validCanonicalPraktik(grade:Canonical|null|undefined): grade is Canonical & {praktikNilai:number;praktikDinilai:true} {
  return grade?.praktikDinilai===true && typeof grade.praktikNilai==="number" && Number.isFinite(grade.praktikNilai) &&
    Number.isInteger(grade.praktikNilai) && grade.praktikNilai>=0 && grade.praktikNilai<=100;
}
type Projection = { userId: string; groupId: string; skor: number; keterangan: string | null; kategori: { groupId: string; nama: string } };

export function inspectPraktikRows(rows: Projection[], groupId: string, skor: number, judul: string): PraktikRekapStatus {
  if (rows.length > 1 || rows.some(row=>row.groupId!==groupId || row.kategori.groupId!==groupId || row.kategori.nama!=="Praktik")) return "conflict";
  if (rows.length===1 && rows[0].skor===skor && rows[0].keterangan===`Praktik — ${judul}`) return "synced";
  return "pending";
}

export async function readPraktikRows(id: string, userIds: string[], client: PraktikDb = db): Promise<Projection[] | null> {
  if (!userIds.length) return [];
  try {
    // SourceId is assignment-specific; detect inconsistent rows across
    // category/group instead of silently updating the first arbitrary match.
    return await client.nilai.findMany({
      where: { userId: { in: userIds }, sumberType: "PENUGASAN", sumberId: `${id}:praktik` },
      select: { userId: true, groupId: true, skor: true, keterangan: true, kategori: { select: { groupId: true, nama: true } } },
    });
  } catch { return null; }
}

export function statusPraktikRekap(rows: Projection[] | null, context: Context, userId: string, grade: Canonical | undefined): PraktikRekapStatus | null {
  if (!validCanonicalPraktik(grade)) return null;
  if (!rows) return "unavailable";
  return inspectPraktikRows(rows.filter(row=>row.userId===userId), context.groupId, grade.praktikNilai, context.judul);
}

export async function canonicalPraktik(id: string, userId: string, client: PraktikDb = db) {
  return client.penugasanSubmission.findUnique({
    where: { penugasanId_userId: { penugasanId: id, userId } },
    select: { praktikNilai: true, praktikCatatan: true, praktikDinilai: true },
  });
}

export function samePraktik(a: Canonical | null, b: Canonical | null): boolean {
  return Boolean(validCanonicalPraktik(a) && validCanonicalPraktik(b) && a.praktikNilai===b.praktikNilai && (a.praktikCatatan??null)===(b.praktikCatatan??null));
}

export async function syncPraktikRekap(context: Context, userId: string, grade: Canonical): Promise<PraktikRekapStatus> {
  if (!validCanonicalPraktik(grade)) return "pending";
  try {
    // The canonical submission already exists and is committed. Lock it before
    // reading/upserting the projection. Concurrent writes to that same row by
    // this endpoint must wait; an older delayed request sees the newer grade
    // and exits without writing its stale score.
    return await db.$transaction<PraktikRekapStatus>(async tx => {
      const locked = await tx.$queryRaw<{ praktikNilai: number | null; praktikCatatan: string | null; praktikDinilai: boolean }[]>`
        SELECT "praktikNilai", "praktikCatatan", "praktikDinilai"
        FROM "PenugasanSubmission"
        WHERE "penugasanId" = ${context.id} AND "userId" = ${userId}
        FOR UPDATE
      `;
      if (!samePraktik(locked[0] ?? null,grade)) return "pending";
      const before = statusPraktikRekap(await readPraktikRows(context.id,[userId],tx),context,userId,grade);
      if (before === "conflict" || before === "unavailable") return before;
      if (before!=="synced") {
        const result = await upsertNilaiOtomatis({
          userId, groupId: context.groupId, kategoriNama: "Praktik", skor: grade.praktikNilai!,
          sumberType: "PENUGASAN", sumberId: `${context.id}:praktik`, keterangan: `Praktik — ${context.judul}`,
        },tx);
        if (result.status==="error") return "pending";
      }
      const verified = statusPraktikRekap(await readPraktikRows(context.id,[userId],tx),context,userId,grade);
      return verified ?? "pending";
    }, { maxWait: 5000, timeout: 10000 });
  } catch { return "pending"; }
}
// This endpoint serializes its projection writes via canonical row lock.
// Other writers that do not take the same lock and a lack of source-row
// uniqueness still preclude global exactly-once guarantees. Duplicate/conflict
// readback is reported, never automatically deduplicated.
