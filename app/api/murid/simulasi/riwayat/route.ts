import { NextResponse } from "next/server";
import type { KompetensiType } from "@prisma/client";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { ok, err } from "@/lib/api/response";
import { ERR } from "@/lib/api/errors";

const JENIS = [
  "UKBI", "UKBI_SIMULASI", "UKBI_LATIHAN", "UKBI_SD", "UKBI_SMP", "UKBI_SMA",
  "UKBI_LATIHAN_SD", "UKBI_LATIHAN_SMP", "UKBI_LATIHAN_SMA",
  "UKBI_GURU_SIMULASI", "UKBI_GURU_LATIHAN",
  "TKA_SD", "TKA_SMP", "TKA_SMA", "TKA_UTBK", "TKA_GURU", "TKA_GURU_SIMULASI", "TKA_GURU_LATIHAN",
] as const;

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return err(ERR.UNAUTHORIZED.error, ERR.UNAUTHORIZED.code, ERR.UNAUTHORIZED.status);

    const dbUser = await db.user.findUnique({ where: { supabaseId: user.id } });
    if (!dbUser) return err(ERR.NOT_FOUND.error, ERR.NOT_FOUND.code, ERR.NOT_FOUND.status);

    const rows = await db.progresKompetensi.findMany({
      where: {
        userId: dbUser.id,
        status: "COMPLETED",
        paket: { type: { in: [...JENIS] as KompetensiType[] } },
      },
      orderBy: { finishedAt: "desc" },
      take: 50,
      select: {
        id: true,
        paketId: true,
        attemptNumber: true,
        percentage: true,
        predikat: true,
        totalScore: true,
        maxScore: true,
        finishedAt: true,
        paket: { select: { title: true, type: true } },
      },
    });

    return ok({
      items: rows.map((row) => ({
        id: row.id,
        paketId: row.paketId,
        judul: row.paket.title,
        jenis: row.paket.type,
        percobaan: row.attemptNumber,
        persentase: row.percentage,
        predikat: row.predikat,
        skor: row.totalScore,
        maksimum: row.maxScore,
        selesaiPada: row.finishedAt?.toISOString() ?? null,
      })),
    });
  } catch (error) {
    console.error("GET /api/murid/simulasi/riwayat", error);
    return NextResponse.json({ error: "Gagal memuat riwayat" }, { status: 500 });
  }
}
