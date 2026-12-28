import { getUser } from "@/lib/supabase/server";
import { cariKodeMediaAsli,edisiPemutar,mediaMember,MEDIA_UUID } from "@/lib/buku/original-media-policy";
import { playbackMedia } from "@/lib/buku/original-media-catalog";
import { privateMediaRoot,originalMediaResponse,mediaPrivateHeaders } from "@/lib/buku/original-media-storage";
export const runtime="nodejs";
export const dynamic="force-dynamic";
type Context={params:Promise<{kode:string}>};
const deny=(status:number)=>new Response(null,{status,headers:mediaPrivateHeaders});
async function respond(req:Request,ctx:Context,head:boolean){
  // Existing getUser validates fresh session identity and student guardian-consent access.
  if(!mediaMember(await getUser()))return deny(401);
  const entry=cariKodeMediaAsli((await ctx.params).kode);
  const args=new URL(req.url).searchParams;
  if(!entry||[...args.keys()].some(k=>!["edisi","versi"].includes(k))||args.getAll("edisi").length!==1||args.getAll("versi").length!==1)return deny(404);
  const edisi=edisiPemutar(entry,args.get("edisi")),version=args.get("versi");
  if(!edisi||!version||!MEDIA_UUID.test(version))return deny(404);
  try{
    const root=await privateMediaRoot();if(!root)return deny(503);
    const row=await playbackMedia(entry.kode,edisi,version);
    if(!row)return deny(404);
    return originalMediaResponse(root,row,req,head);
  }catch{return deny(503)}
}
export function GET(req:Request,ctx:Context){return respond(req,ctx,false)}
export function HEAD(req:Request,ctx:Context){return respond(req,ctx,true)}
