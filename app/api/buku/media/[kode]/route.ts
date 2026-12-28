import { readFile,stat } from "node:fs/promises";
import path from "node:path";
import { getUser } from "@/lib/supabase/server";
import { cariVideoBuku } from "@/lib/buku/video-menengah";
import { rentangMedia } from "@/lib/buku/media-range";

export const runtime="nodejs";
export const dynamic="force-dynamic";

async function respond(request:Request,params:Promise<{kode:string}>,head:boolean){
  const common={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
  if(!await getUser())return new Response(null,{status:401,headers:common});
  const {kode}=await params;
  const video=cariVideoBuku(kode);
  if(!video)return new Response(null,{status:404,headers:common});
  const file=path.join(process.cwd(),"assets","buku-video",video.kode+".mp4");
  try{
    const s=await stat(file);
    if(!s.isFile()||s.size!==video.bytes)return new Response(null,{status:503,headers:common});
    const range=rentangMedia(request.headers.get("range"),s.size);
    if(!range)return new Response(null,{status:416,headers:{...common,"Content-Range":`bytes */${s.size}`,"Accept-Ranges":"bytes"}});
    const headers:Record<string,string>={...common,"Content-Type":"video/mp4","Accept-Ranges":"bytes","Content-Length":String(range.end-range.start+1)};
    if(range.partial)headers["Content-Range"]=`bytes ${range.start}-${range.end}/${s.size}`;
    if(head)return new Response(null,{status:range.partial?206:200,headers});
    // The allowlisted companion clips are small; no user-controlled filename or streaming path.
    const bytes=await readFile(file);
    if(bytes.length!==s.size)return new Response(null,{status:503,headers:common});
    const body=new Uint8Array(bytes.subarray(range.start,range.end+1));
    return new Response(body,{status:range.partial?206:200,headers});
  }catch{return new Response(null,{status:503,headers:common})}
}
export function GET(request:Request,{params}:{params:Promise<{kode:string}>}){return respond(request,params,false)}
export function HEAD(request:Request,{params}:{params:Promise<{kode:string}>}){return respond(request,params,true)}
