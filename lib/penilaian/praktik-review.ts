export type PraktikRekap = "synced" | "pending" | "conflict" | "unavailable";
export function rekapMessage(status: PraktikRekap | null | undefined) {
  switch(status) {
    case "synced": return "Nilai praktik tersimpan dan rekap terverifikasi.";
    case "conflict": return "Nilai tersimpan. Rekap memiliki data bertentangan; periksa bersama admin, jangan isi ulang.";
    case "unavailable": return "Nilai tersimpan. Rekap belum dapat diperiksa.";
    default: return "Nilai tersimpan. Sinkronisasi rekap masih tertunda.";
  }
}
export function parsePraktikSave(body: unknown, userId: string) {
  if(!body || typeof body!=="object") return null;
  const b=body as { success?:unknown; status?:unknown; data?:{ userId?:unknown; nilai?:unknown; catatan?:unknown; dinilai?:unknown; rekap?:unknown }};
  const d=b.data;
  if(b.success!==true || !d || d.userId!==userId || d.dinilai!==true ||
      typeof d.nilai!=="number" || !Number.isFinite(d.nilai) || !Number.isInteger(d.nilai) || d.nilai<0 || d.nilai>100 ||
      !(d.catatan===null || typeof d.catatan==="string") ||
      !(d.rekap==="synced" || d.rekap==="pending" || d.rekap==="conflict" || d.rekap==="unavailable")) return null;
  if(b.status!==(d.rekap==="synced"?"saved_synced":"saved_sync_pending")) return null;
  return { nilai:d.nilai, catatan:d.catatan, rekap:d.rekap as PraktikRekap };
}

// Gradebook's old unit progress may match unrelated assignments of the same unit.
// Practice-only column is assignment-specific and does not convert missing grades to zero.
export function practiceGradebookCell(
  progress: {penugasanId?:string;score?:number|null;praktikStatus?:string}[] | undefined,
  assignmentId:string,
): {value:number|string;graded:boolean} {
  const row=progress?.find(item=>item.penugasanId===assignmentId);
  if(row?.praktikStatus==="DINILAI" && typeof row.score==="number" && Number.isFinite(row.score) && row.score>=0 && row.score<=100)
    return {value:row.score,graded:true};
  return {value:row?.praktikStatus==="MENUNGGU_NILAI"?"Menunggu penilaian":"Belum mengumpulkan",graded:false};
}

export const PRAKTIK_SUPERSEDED_MESSAGE="Nilai berubah karena penyuntingan lain; tinjau nilai terbaru.";
export function praktikSaveSuperseded(body:unknown,userId:string,expected:{nilai:number;catatan:string|null}) {
  if(!body || typeof body!=="object")return false;
  const b=body as {success?:unknown;status?:unknown;data?:{userId?:unknown}};
  if(b.success===false && b.status==="superseded" && b.data?.userId===userId)return true;
  // Defensive check for a stale tab: even an otherwise valid success must
  // correspond to the submitted score and normalized note (or repair snapshot).
  const saved=parsePraktikSave(body,userId);
  return Boolean(saved&&(saved.nilai!==expected.nilai||(saved.catatan?.trim()||null)!==(expected.catatan?.trim()||null)));
}

// Preserve the existing server Math.round contract for the decimal-capable review form.
export function normalizePraktikInput(input:string){
  if(!input.trim())return null;
  const raw=Number(input);
  return Number.isFinite(raw)&&raw>=0&&raw<=100 ? {raw,rounded:Math.round(raw)} : null;
}
