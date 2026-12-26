import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  acceptableReview,cariKodeMediaAsli,conflictingSlot,edisiPemutar,edisiUnggah,mediaAdmin,MEDIA_UUID,MEDIA_SHA256,MAX_MEDIA_BYTES,MAX_MEDIA_TOTAL_BYTES,tipeMedia,
  type ActorMedia,type EdisiOriginal,type EdisiPemutar,type JenisOriginal,type MimeOriginal,type StatusOriginal,
} from "./original-media-policy";
import { privateMediaRoot,originalMediaIntegrity } from "./original-media-storage";

export type MediaRow={id:string; kode:string; edisi:EdisiOriginal; jenis:JenisOriginal; mime:MimeOriginal; sizeBytes:number; sha256:string; status:StatusOriginal;
  uploadedBy:string; createdAt:Date; verifiedBy:string|null;verifiedAt:Date|null;reviewReference:string|null;
  publishedBy:string|null;publishedAt:Date|null;retiredBy:string|null;retiredAt:Date|null;
};
type Query = Prisma.TransactionClient | typeof db;
export type ReserveInput={kode:string; edisi:EdisiOriginal; mime:MimeOriginal;sizeBytes:number;sha256:string};
export type ReviewInput={reviewReference:string;matchChecked:true;editionChecked:true;rightsChecked:true;privacyChecked:true;playbackChecked:true;sharedChecked?:boolean};
export class MediaCatalogError extends Error{constructor(public status:number,message:string){super(message)}}

function verifyRow(row: MediaRow): boolean{
  const entry=cariKodeMediaAsli(row.kode);
  return Boolean(entry&&edisiUnggah(entry,row.edisi)&&entry.jenis===row.jenis&&tipeMedia(entry.jenis,row.mime)&&
    MEDIA_UUID.test(row.id)&&MEDIA_SHA256.test(row.sha256)&&Number.isInteger(row.sizeBytes)&&row.sizeBytes>0&&row.sizeBytes<=MAX_MEDIA_BYTES);
}
async function byId(id:string,q:Query=db):Promise<MediaRow|null>{
  if(!MEDIA_UUID.test(id))return null;
  const rows=await q.$queryRaw<MediaRow[]>`
    SELECT id::text, kode, edisi, media_kind AS jenis, mime, size_bytes AS "sizeBytes", sha256,status,
      uploaded_by AS "uploadedBy", created_at AS "createdAt",verified_by AS "verifiedBy", verified_at AS "verifiedAt", review_reference AS "reviewReference",
      published_by AS "publishedBy",published_at AS "publishedAt", retired_by AS "retiredBy",retired_at AS "retiredAt"
    FROM bc_book_media.asset WHERE id=${id}::uuid
  `;
  return rows[0]&&verifyRow(rows[0])?rows[0]:null;
}
export async function mediaAdminRow(actor:ActorMedia,id:string){
  if(!mediaAdmin(actor))throw new MediaCatalogError(403,"Akses admin diperlukan.");
  return byId(id);
}
export async function listMediaVersions(actor:ActorMedia,kode:string) {
  if(!mediaAdmin(actor))throw new MediaCatalogError(403,"Akses admin diperlukan.");
  if(!cariKodeMediaAsli(kode))throw new MediaCatalogError(400,"Kode media tidak dikenal.");
  const rows=await db.$queryRaw<MediaRow[]>`
    SELECT id::text, kode, edisi, media_kind AS jenis, mime,size_bytes AS "sizeBytes", sha256,status,
      uploaded_by AS "uploadedBy",created_at AS "createdAt",verified_by AS "verifiedBy",verified_at AS "verifiedAt",review_reference AS "reviewReference",
      published_by AS "publishedBy",published_at AS "publishedAt",retired_by AS "retiredBy",retired_at AS "retiredAt"
    FROM bc_book_media.asset WHERE kode=${kode} ORDER BY (status='PUBLISHED') DESC,created_at DESC LIMIT 40
  `;
  return rows.filter(verifyRow);
}
export function adminMediaDto(row:MediaRow,actor:ActorMedia){
  // No private filesystem pathname, upstream credentials, author personal data, or manuscript.
  const {id,kode,edisi,jenis,mime,sizeBytes,sha256,status,createdAt,verifiedAt,publishedAt,retiredAt,reviewReference}=row;
  return {id,kode,edisi,jenis,mime,sizeBytes,sha256,status,createdAt,verifiedAt,publishedAt,retiredAt,reviewReference,
    canVerify:status==="PENDING"&&actor.id!==row.uploadedBy,
    canPublish:status==="VERIFIED"&&actor.isFounder===true,
    canRetire:status==="PUBLISHED"&&actor.isFounder===true,
    canPreview:["PENDING","VERIFIED","PUBLISHED"].includes(status)};
}
export async function mediaStatusSummary(actor:ActorMedia) {
  if(!mediaAdmin(actor))throw new MediaCatalogError(403,"Akses admin diperlukan.");
  const rows=await db.$queryRaw<{kode:string;status:StatusOriginal;n:number}[]>`
    SELECT kode,status,count(*)::integer AS n FROM bc_book_media.asset
    WHERE status IN ('UPLOADING','PENDING','VERIFIED','PUBLISHED') GROUP BY kode,status
  `;
  return Object.fromEntries(rows.filter(r=>cariKodeMediaAsli(r.kode)).reduce((m,row)=>{
    m.set(row.kode,{...m.get(row.kode),[row.status]:row.n});return m;
  },new Map<string,Partial<Record<StatusOriginal,number>>>()));
}
async function lockCode(tx:Prisma.TransactionClient,kode:string){
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"bc-book-original:"+kode}))::text`;
}
export async function reserveMedia(actor:ActorMedia,input:ReserveInput):Promise<MediaRow>{
  if(!mediaAdmin(actor))throw new MediaCatalogError(403,"Akses admin diperlukan.");
  const entry=cariKodeMediaAsli(input.kode);
  if(!entry||!edisiUnggah(entry,input.edisi)||!tipeMedia(entry.jenis,input.mime)||!MEDIA_SHA256.test(input.sha256)||
     !Number.isInteger(input.sizeBytes)||input.sizeBytes<=0||input.sizeBytes>MAX_MEDIA_BYTES)throw new MediaCatalogError(400,"Data media tidak valid.");
  const id=randomUUID();
  const row=await db.$transaction(async tx=>{
    // Reserve before reading upload; immutable files and uncertain UPLOADING reservations count toward quota.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('bc-book-original-quota'))::text`;
    const total=await tx.$queryRaw<{size:bigint}[]>`SELECT COALESCE(sum(size_bytes),0)::bigint AS size FROM bc_book_media.asset WHERE status<>'FAILED'`;
    if(BigInt(total[0]?.size??BigInt(0))+BigInt(input.sizeBytes)>BigInt(MAX_MEDIA_TOTAL_BYTES))throw new MediaCatalogError(507,"Kuota media privat belum tersedia.");
    await tx.$executeRaw`INSERT INTO bc_book_media.asset
      (id,kode,edisi,media_kind,mime,size_bytes,sha256,uploaded_by)
      VALUES(${id}::uuid,${entry.kode},${input.edisi},${entry.jenis},${input.mime},${input.sizeBytes},${input.sha256},${actor.id})`;
    return byId(id,tx);
  });
  if(!row)throw new MediaCatalogError(503,"Reservasi belum berhasil.");
  return row;
}
export async function markMediaPending(actor:ActorMedia,id:string){
  if(!mediaAdmin(actor))return false;
  const n=await db.$executeRaw`UPDATE bc_book_media.asset SET status='PENDING' WHERE id=${id}::uuid
    AND uploaded_by=${actor.id} AND status='UPLOADING'`;
  return n===1;
}
export async function markMediaFailed(actor:ActorMedia,id:string){
  if(!mediaAdmin(actor))return false;
  const n=await db.$executeRaw`UPDATE bc_book_media.asset SET status='FAILED' WHERE id=${id}::uuid
    AND uploaded_by=${actor.id} AND status='UPLOADING'`;
  return n===1;
}
export async function verifyMedia(actor:ActorMedia,id:string,sha256:string,input:ReviewInput){
  const row=await mediaAdminRow(actor,id);
  if(!row||row.sha256!==sha256||!acceptableReview(row,actor,input))throw new MediaCatalogError(409,"Versi tidak siap ditinjau atau peninjau harus berbeda.");
  const root=await privateMediaRoot();
  if(!root||!await originalMediaIntegrity(root,row))throw new MediaCatalogError(503,"Berkas atau integritas media belum tersedia.");
  const n=await db.$executeRaw`UPDATE bc_book_media.asset SET status='VERIFIED',verified_by=${actor.id},verified_at=now(),review_reference=${input.reviewReference}
    WHERE id=${id}::uuid AND sha256=${sha256} AND status='PENDING' AND uploaded_by<>${actor.id}`;
  if(n!==1)throw new MediaCatalogError(409,"Versi telah berubah.");
}
export async function publishMedia(actor:ActorMedia,id:string,sha256:string,expectedCurrentId:string|null){
  if(!mediaAdmin(actor)||actor.isFounder!==true)throw new MediaCatalogError(403,"Publikasi hanya oleh founder.");
  const row=await byId(id);
  if(!row||row.sha256!==sha256||row.status!=="VERIFIED")throw new MediaCatalogError(409,"Versi belum diverifikasi.");
  const root=await privateMediaRoot();
  if(!root||!await originalMediaIntegrity(root,row))throw new MediaCatalogError(503,"Berkas atau integritas media belum tersedia.");
  await db.$transaction(async tx=>{
    await lockCode(tx,row.kode);
    const target=await byId(id,tx);
    if(!target||target.status!=="VERIFIED"||target.sha256!==sha256)throw new MediaCatalogError(409,"Versi telah berubah.");
    const current=await tx.$queryRaw<{id:string;edisi:EdisiOriginal}[]>`SELECT id::text,edisi FROM bc_book_media.asset WHERE kode=${target.kode} AND status='PUBLISHED'`;
    if(current.some(r=>conflictingSlot(r.edisi,target.edisi)))throw new MediaCatalogError(409,"Hentikan publikasi slot bersama/terpisah terlebih dahulu; tidak ditimpa otomatis.");
    const active=current.find(r=>r.edisi===target.edisi)?.id??null;
    if(active!==expectedCurrentId)throw new MediaCatalogError(409,"Versi tayang berubah sejak dibuka. Muat ulang dan tinjau lagi.");
    // Replace only this exact edition slot atomically; previous published version still available until commit.
    await tx.$executeRaw`UPDATE bc_book_media.asset SET status='RETIRED',retired_at=now(),retired_by=${actor.id}
      WHERE kode=${target.kode} AND edisi=${target.edisi} AND status='PUBLISHED'`;
    const n=await tx.$executeRaw`UPDATE bc_book_media.asset SET status='PUBLISHED',published_at=now(),published_by=${actor.id}
      WHERE id=${id}::uuid AND status='VERIFIED' AND sha256=${sha256}`;
    if(n!==1)throw new MediaCatalogError(409,"Versi telah berubah.");
  });
}
export async function retireMedia(actor:ActorMedia,id:string,sha256:string){
  if(!mediaAdmin(actor)||actor.isFounder!==true)throw new MediaCatalogError(403,"Publikasi hanya oleh founder.");
  const row=await byId(id);
  if(!row||row.sha256!==sha256||row.status!=="PUBLISHED")throw new MediaCatalogError(409,"Versi tidak sedang tayang.");
  await db.$transaction(async tx=>{
    await lockCode(tx,row.kode);
    const n=await tx.$executeRaw`UPDATE bc_book_media.asset SET status='RETIRED',retired_at=now(),retired_by=${actor.id}
      WHERE id=${id}::uuid AND status='PUBLISHED' AND sha256=${sha256}`;
    if(n!==1)throw new MediaCatalogError(409,"Versi telah berubah.");
  });
}
export async function playbackMedia(kode:string,edisi:EdisiPemutar,id:string){
  const code=cariKodeMediaAsli(kode);
  if(!code||!edisiPemutar(code,edisi))return null;
  const row=await byId(id);
  return row&&row.kode===kode&&row.status==="PUBLISHED"&&(row.edisi===edisi||row.edisi==="UK")?row:null;
}
export type PublishedMedia = { edisi:EdisiPemutar; jenis:JenisOriginal; href:string; mime:MimeOriginal };
export async function publishedOriginalMedia(kode:unknown):Promise<PublishedMedia[]>{
  const entry=cariKodeMediaAsli(kode);
  if(!entry)return [];
  const root=await privateMediaRoot();if(!root)return [];
  try{
    const rows=await db.$queryRaw<{id:string;edisi:EdisiOriginal;mime:MimeOriginal;sizeBytes:number;sha256:string}[]>`
      SELECT id::text,edisi,mime,size_bytes AS "sizeBytes",sha256 FROM bc_book_media.asset WHERE kode=${entry.kode} AND status='PUBLISHED'`;
    // Verify promoted bytes, not just a database label, before replacing the fallback notice.
    const confirmed=await Promise.all(rows.map(async row=>await originalMediaIntegrity(root,row)?row:null));
    return (["U","K"] as const).flatMap(edisi=>{
      if(!edisiPemutar(entry,edisi))return [];
      const matches=confirmed.filter((r):r is NonNullable<typeof r>=>r!==null).filter(r=>(r.edisi===edisi||r.edisi==="UK")&&edisiUnggah(entry,r.edisi)&&MEDIA_UUID.test(r.id)&&tipeMedia(entry.jenis,r.mime));
      // Unexpected ambiguity fails closed, never route to a different edition.
      if(matches.length!==1)return [];
      const r=matches[0];
      return [{edisi,jenis:entry.jenis,href:`/api/buku/original-media/${entry.kode}?edisi=${edisi}&versi=${r.id}`,mime:r.mime}];
    });
  }catch{return [];} // Unprovisioned migration or storage: existing companion remains.
}
