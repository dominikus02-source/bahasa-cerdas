import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/supabase/server";

/**
 * Student submits a Praktik result: file URL + metadata, or link URL.
 * ONE ACTIVE SUBMISSION PER STUDENT PER ASSIGNMENT.
 * Same work retry is read-only. A graded work cannot be replaced by a pupil.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const { url, fileName, fileType, fileSize } = body ?? {};

    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "Berkas praktik belum ada." }, { status: 400 });
    }

    // Validate URL: only http/https (YouTube, Drive, Canva, uploaded file public URL).
    const trimmedUrl = url.trim();
    let parsedUrl: URL | null = null;
    try {
      parsedUrl = new URL(trimmedUrl);
    } catch {
      return NextResponse.json({ error: "Tautan tidak valid. Gunakan tautan https:// yang benar." }, { status: 400 });
    }
    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      return NextResponse.json({ error: "Tautan tidak valid. Gunakan tautan https:// yang benar." }, { status: 400 });
    }

    const penugasan = await db.penugasan.findUnique({
      where: { id },
      include: { group: { include: { members: { where: { userId: user.id }, select: { id: true } } } } },
    });
    if (!penugasan || penugasan.group.members.length === 0) {
      return NextResponse.json({ error: "Tugas tidak ditemukan", code: "TUGAS_NOT_FOUND" }, { status: 404 });
    }

    // URL identity is exact after outer whitespace trim. Do not infer that
    // different links or uploaded-file URLs point to the same bytes.
    const work = {
      praktikUrl: trimmedUrl,
      praktikFileName: fileName || null,
      praktikFileType: fileType || null,
      praktikFileSize: fileSize != null ? Number(fileSize) : null,
    };
    if ((work.praktikFileName !== null && typeof work.praktikFileName !== "string") ||
        (work.praktikFileType !== null && typeof work.praktikFileType !== "string") ||
        (work.praktikFileSize !== null && (!Number.isSafeInteger(work.praktikFileSize) || work.praktikFileSize < 0))) {
      return NextResponse.json({error:"Informasi berkas tidak valid."},{status:400});
    }
    const key = {penugasanId:id,userId:user.id};
    const select = {
      status:true,score:true,praktikUrl:true,praktikFileName:true,praktikFileType:true,praktikFileSize:true,
      praktikDinilai:true,praktikNilai:true,praktikCatatan:true,submittedAt:true,
    } as const;
    const read = ()=>db.penugasanSubmission.findUnique({where:{penugasanId_userId:key},select});
    type Existing = Awaited<ReturnType<typeof read>>;
    const sameWork = (row:Existing)=>Boolean(row && row.praktikUrl===work.praktikUrl &&
      row.praktikFileName===work.praktikFileName && row.praktikFileType===work.praktikFileType &&
      row.praktikFileSize===work.praktikFileSize);
    const unchanged = (row:Existing)=>NextResponse.json({success:true,unchanged:true,data:row});
    const conflict = (row:Existing)=>NextResponse.json({
      success:false,code:row?.praktikDinilai?"PRAKTIK_ALREADY_GRADED":"PRAKTIK_CHANGED",
      error:row?.praktikDinilai?"Hasil praktik ini sudah dinilai. Hubungi guru sebelum mengganti karya.":"Hasil praktik berubah. Muat ulang sebelum mencoba lagi.",
      data:row,
    },{status:409});
    const existing = await read();
    if (sameWork(existing)) return unchanged(existing);
    if (existing?.praktikDinilai) return conflict(existing);

    const now=new Date();
    if (existing) {
      // Check grade and prior work in the write predicate, not just the earlier
      // read. If a teacher grades between read and write, do not reset it.
      const updated=await db.penugasanSubmission.updateMany({
        where:{...key,praktikDinilai:false,praktikUrl:existing.praktikUrl,
          praktikFileName:existing.praktikFileName,praktikFileType:existing.praktikFileType,praktikFileSize:existing.praktikFileSize},
        data:{...work,submittedAt:now,startedAt:now,praktikDinilai:false,praktikNilai:null,praktikCatatan:null},
      });
      if(!updated.count){const latest=await read();return sameWork(latest)?unchanged(latest):conflict(latest);}
    } else {
      // Unique assignment/student key; a concurrent offline teacher grade or
      // first submission must win without an upsert that overwrites it.
      const created=await db.penugasanSubmission.createMany({
        data:[{...key,status:"IN_PROGRESS",...work,submittedAt:now,startedAt:now}],
        skipDuplicates:true,
      });
      if(!created.count){const latest=await read();return sameWork(latest)?unchanged(latest):conflict(latest);}
    }

    // Best-effort: clean up old storage file on resubmission.
    // Only if the old URL was a Supabase Storage upload (not an external link).
    if (existing?.praktikUrl && existing.praktikUrl !== trimmedUrl) {
      try {
        const oldUrl = existing.praktikUrl;
        // Extract storage path from public URL: .../object/public/{bucket}/{path}
        const marker = "/object/public/";
        const idx = oldUrl.indexOf(marker);
        if (idx !== -1) {
          const afterMarker = oldUrl.substring(idx + marker.length);
          const slashIdx = afterMarker.indexOf("/");
          if (slashIdx !== -1) {
            const bucket = afterMarker.substring(0, slashIdx);
            const path = afterMarker.substring(slashIdx + 1);
            // Dynamic import to avoid bundling supabase admin client.
            const { createClient } = await import("@supabase/supabase-js");
            const supabase = createClient(
              process.env.NEXT_PUBLIC_SUPABASE_URL!,
              process.env.SUPABASE_SERVICE_ROLE_KEY!
            );
            await supabase.storage.from(bucket).remove([path]);
          }
        }
      } catch {
        // Cleanup failure is non-fatal — log only.
        console.warn("praktik: old storage cleanup failed (non-fatal)");
      }
    }

    // A different tab can replace ungraded work after our write committed.
    // Do not claim its later work was this request's successful save.
    const latest=await read();
    if(!sameWork(latest))return conflict(latest);
    return NextResponse.json({ success: true, unchanged:false, data:latest });
  } catch (error) {
    console.error("POST /api/murid/penugasan/[id]/praktik error:", error);
    return NextResponse.json({ error: "Praktik belum berhasil dikirim. Silakan coba lagi." }, { status: 500 });
  }
}
