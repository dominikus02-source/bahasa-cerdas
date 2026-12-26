import { withAdmin } from "@/lib/admin/guard";
import { getUser } from "@/lib/supabase/server";
import { mediaAdmin,MEDIA_UUID } from "@/lib/buku/original-media-policy";
import { mediaAdminRow } from "@/lib/buku/original-media-catalog";
import { privateMediaRoot,originalMediaResponse,mediaPrivateHeaders } from "@/lib/buku/original-media-storage";
export const runtime="nodejs";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
const deny=(status:number)=>new Response(null,{status,headers:mediaPrivateHeaders});
async function preview(req:Request,ctx:Context,head:boolean) {
  const actor=await getUser();if(!mediaAdmin(actor))return deny(403);
  const id=(await ctx.params).id;if(!MEDIA_UUID.test(id))return deny(404);
  if(new URL(req.url).search)return deny(400);
  try{
    const root=await privateMediaRoot();if(!root)return deny(503);
    const row=await mediaAdminRow(actor,id);
    if(!row||!["PENDING","VERIFIED","PUBLISHED"].includes(row.status))return deny(404);
    return originalMediaResponse(root,row,req,head);
  }catch{return deny(503)}
}
export const GET = withAdmin((req:Request,ctx:Context)=>preview(req,ctx,false));
export const HEAD = withAdmin((req:Request,ctx:Context)=>preview(req,ctx,true));
