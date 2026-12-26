import { withAdmin } from "@/lib/admin/guard";
import { getUser } from "@/lib/supabase/server";
import { rateLimitRoute } from "@/lib/rate-limit";
import {
  cariKodeMediaAsli,daftarKodeMediaAsli,edisiUnggah,mediaAdmin,MAX_MEDIA_BYTES,MEDIA_SHA256,MEDIA_UUID,sameOriginMutation,tipeMedia,ukuranMedia,
} from "@/lib/buku/original-media-policy";
import {
  adminMediaDto,listMediaVersions,markMediaFailed,markMediaPending,mediaStatusSummary,MediaCatalogError,publishMedia,reserveMedia,retireMedia,verifyMedia,mediaAdminRow,type ReviewInput,
} from "@/lib/buku/original-media-catalog";
import {
  checkSpace,mediaJson,MediaStorageError,privateMediaRoot,storeOriginalMedia,
} from "@/lib/buku/original-media-storage";

export const runtime="nodejs";
export const dynamic="force-dynamic";
function rejected(e:unknown){
  if(e instanceof MediaCatalogError||e instanceof MediaStorageError)return mediaJson({error:e.message},e.status);
  return mediaJson({error:"Katalog media privat belum tersedia."},503);
}
export const GET = withAdmin(async(req:Request)=>{
  const actor=await getUser();if(!mediaAdmin(actor))return mediaJson({error:"Akses admin diperlukan."},403);
  const args=new URL(req.url).searchParams;
  if([...args.keys()].some(k=>k!=="kode")||args.getAll("kode").length>1)return mediaJson({error:"Parameter tidak valid."},400);
  const kode=args.get("kode");
  const root=await privateMediaRoot();
  if(kode!==null&&!cariKodeMediaAsli(kode))return mediaJson({error:"Kode media tidak dikenal."},404);
  if(!root)return mediaJson({enabled:false,katalog:daftarKodeMediaAsli(),versions:[],status:{},reason:"Volume penyimpanan media privat belum disiapkan."});
  try{
    if(kode)return mediaJson({enabled:true,versions:(await listMediaVersions(actor,kode)).map(r=>adminMediaDto(r,actor))});
    return mediaJson({enabled:true,katalog:daftarKodeMediaAsli(),status:await mediaStatusSummary(actor),versions:[]});
  }catch(e){return rejected(e)}
});
export const POST = withAdmin(async(req:Request)=>{
  const actor=await getUser();if(!mediaAdmin(actor))return mediaJson({error:"Akses admin diperlukan."},403);
  if(!sameOriginMutation(req))return mediaJson({error:"Permintaan silang situs ditolak."},403);
  if(!["video/mp4","audio/mpeg","audio/mp4","audio/wav"].includes(req.headers.get("content-type")??""))return mediaJson({error:"Format unggahan tidak didukung."},415);
  const declaredSize=req.headers.get("x-media-bytes"),contentLength=req.headers.get("content-length");
  if([declaredSize,contentLength].some(n=>n!==null&&/^\d+$/.test(n)&&Number(n)>MAX_MEDIA_BYTES))return mediaJson({error:"Ukuran media melebihi batas 32 MiB."},413);
  const limited=await rateLimitRoute(req,{identifier:"buku-original-upload",subject:actor.id,maxRequests:5,windowSeconds:60});
  if(limited)return limited;
  const args=new URL(req.url).searchParams;
  if([...args.keys()].some(k=>!["kode","edisi"].includes(k))||args.getAll("kode").length!==1||args.getAll("edisi").length!==1)return mediaJson({error:"Pilih kode dan edisi yang tepat."},400);
  const entry=cariKodeMediaAsli(args.get("kode")),edisi=entry&&edisiUnggah(entry,args.get("edisi"));
  const mime=entry&&tipeMedia(entry.jenis,req.headers.get("content-type"));
  const size=ukuranMedia(req.headers.get("x-media-bytes")),sha256=req.headers.get("x-media-sha256"),cl=req.headers.get("content-length");
  if(!entry||!edisi||!mime||!size||!sha256||!MEDIA_SHA256.test(sha256)||!req.body)return mediaJson({error:"Kode, format, ukuran, atau checksum media tidak valid."},400);
  if(cl!==null&&cl!==String(size))return mediaJson({error:"Ukuran media tidak cocok."},400);
  const root=await privateMediaRoot();
  if(!root)return mediaJson({error:"Penyimpanan media privat belum disiapkan."},503);
  try{
    if(!await checkSpace(root,size))return mediaJson({error:"Ruang penyimpanan belum aman."},507);
    const row=await reserveMedia(actor,{kode:entry.kode,edisi,mime,sizeBytes:size,sha256});
    try{await storeOriginalMedia(root,row,req.body)}
    catch(e){
      // User-data validation errors occur before a final immutable path exists. Unknown I/O failures
      // remain UPLOADING for safe operator reconciliation instead of deleting uncertain bytes.
      if(e instanceof MediaStorageError)await markMediaFailed(actor,row.id).catch(()=>{});
      return rejected(e);
    }
    if(!await markMediaPending(actor,row.id))return mediaJson({error:"Berkas diterima, tetapi catatan belum selesai. Periksa versi sebelum mengulang."},503);
    const pending=await mediaAdminRow(actor,row.id);
    return pending?mediaJson({version:adminMediaDto(pending,actor)},201):mediaJson({error:"Berkas diterima, periksa status versi."},503);
  }catch(e){return rejected(e)}
}, { auditBody:"omit" });
// Metadata is authenticated before reading any bytes. withAdmin still audits
// actor/path/query/status, but never clones an untrusted private media body.
export const PATCH = withAdmin(async(req:Request)=>{
  const actor=await getUser();if(!mediaAdmin(actor))return mediaJson({error:"Akses admin diperlukan."},403);
  if(!sameOriginMutation(req))return mediaJson({error:"Permintaan silang situs ditolak."},403);
  if(req.headers.get("content-type")!=="application/json")return mediaJson({error:"Format metadata tinjauan tidak didukung."},415);
  if(!req.body)return mediaJson({error:"Metadata tinjauan tidak valid."},400);
  const expected=req.headers.get("content-length");
  if(expected!==null&&(!/^[1-9]\d{0,3}$/.test(expected)||Number(expected)>4096))return mediaJson({error:"Metadata tinjauan terlalu besar."},413);
  const reader=req.body.getReader();const chunks:Uint8Array[]=[];let size=0;
  try{
    while(true){
      const next=await reader.read();if(next.done)break;
      size+=next.value.length;if(size>4096)return mediaJson({error:"Metadata tinjauan terlalu besar."},413);
      chunks.push(next.value);
    }
  }catch{return mediaJson({error:"Metadata tinjauan tidak valid."},400)}
  finally{try{await reader.cancel()}catch{}}
  if(!size||(expected!==null&&size!==Number(expected)))return mediaJson({error:"Metadata tinjauan tidak valid."},400);
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
  let body:Record<string,unknown>|null=null;
  try{body=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));}catch{}
  if(!await privateMediaRoot())return mediaJson({error:"Penyimpanan media privat belum disiapkan."},503);
  if(!body||typeof body.id!=="string"||!MEDIA_UUID.test(body.id)||typeof body.sha256!=="string"||!MEDIA_SHA256.test(body.sha256))return mediaJson({error:"Versi atau checksum tidak valid."},400);
  try{
    if(body.action==="verify"){
      if(typeof body.reviewReference!=="string"||body.matchChecked!==true||body.editionChecked!==true||body.rightsChecked!==true||body.privacyChecked!==true||body.playbackChecked!==true)return mediaJson({error:"Lengkapi tinjauan media."},400);
      await verifyMedia(actor,body.id,body.sha256,body as unknown as ReviewInput);
    }else if(body.action==="publish"||body.action==="retire"){
      if(req.headers.get("x-admin-confirm")!=="KONFIRMASI")return mediaJson({error:"Ketik KONFIRMASI."},428);
      if(body.action==="publish"){
        if(body.expectedCurrentId!==null&&(typeof body.expectedCurrentId!=="string"||!MEDIA_UUID.test(body.expectedCurrentId)))return mediaJson({error:"Versi tayang awal tidak valid."},400);
        await publishMedia(actor,body.id,body.sha256,body.expectedCurrentId);
      }
      else await retireMedia(actor,body.id,body.sha256);
    }else return mediaJson({error:"Aksi tidak dikenal."},400);
    const row=await mediaAdminRow(actor,body.id);
    return row?mediaJson({version:adminMediaDto(row,actor)}):mediaJson({error:"Status belum tersedia."},503);
  }catch(e){return rejected(e)}
}, { auditBody:"omit" });
