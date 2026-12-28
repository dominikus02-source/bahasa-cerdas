import "server-only";
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { open, realpath, stat, statfs, link, unlink, readFile, type FileHandle } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { mediaFormatMatches } from "./original-media-format";
import { MEDIA_UUID, MEDIA_SHA256, MAX_MEDIA_BYTES, type MimeOriginal } from "./original-media-policy";
import { rentangMedia } from "./media-range";

export const mediaPrivateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};
export const mediaJson = (body:unknown,status=200) => Response.json(body,{status,headers:mediaPrivateHeaders});
export class MediaStorageError extends Error {
  constructor(public status:number, message:string){super(message);}
}
export function privateMediaFlag(){
  return process.env.BC_BUKU_ORIGINAL_MEDIA === "1";
}
export async function privateMediaRoot() {
  if(!privateMediaFlag())return null;
  const p=process.env.BC_BUKU_ORIGINAL_MEDIA_ROOT;
  if(!p||!path.isAbsolute(p)||path.resolve(p)!==p||p==="/"||p.includes("\0"))return null;
  // A new dedicated persistent bind mount, never a code tree or another private library.
  if(process.env.NODE_ENV==="production"&&p!=="/run/bc-buku-original")return null;
  const denied=[process.cwd(),"/run/bc-buku-view","/run/bc-ppt-preview",process.env.REKAN_STORAGE_ROOT].filter((x):x is string=>Boolean(x));
  if(denied.some(x=>p===x||p.startsWith(x+"/")||x.startsWith(p+"/")))return null;
  try{
    if(await realpath(p)!==p)return null;
    const s=await stat(p);
    return s.isDirectory()&&(s.mode&0o077)===0?p:null;
  }catch{return null;}
}
export async function checkSpace(root:string,bytes:number) {
  const s=await statfs(root);
  const minimum=process.env.NODE_ENV==="production"?12_000_000_000:0;
  return BigInt(s.bavail)*BigInt(s.bsize)>=BigInt(minimum+bytes);
}
export type MediaAssetFile = { id:string; sizeBytes:number; sha256:string; mime:MimeOriginal };
function validAsset(a:MediaAssetFile){
  return MEDIA_UUID.test(a.id)&&MEDIA_SHA256.test(a.sha256)&&Number.isInteger(a.sizeBytes)&&a.sizeBytes>0&&a.sizeBytes<=MAX_MEDIA_BYTES;
}
function filePath(root:string,id:string) {
  if(!MEDIA_UUID.test(id))throw new MediaStorageError(400,"Identitas versi tidak valid.");
  return path.join(root,id+".media");
}
async function writeChunk(fd:FileHandle,bytes:Uint8Array){
  let off=0;
  while(off<bytes.length){
    const {bytesWritten}=await fd.write(bytes,off,bytes.length-off,null);
    if(bytesWritten<=0)throw new MediaStorageError(503,"Penyimpanan media gagal.");
    off+=bytesWritten;
  }
}
export async function storeOriginalMedia(root:string,asset:MediaAssetFile,body:ReadableStream<Uint8Array>|null) {
  if(!validAsset(asset)||!body)throw new MediaStorageError(400,"Data media tidak lengkap.");
  if(!await checkSpace(root,asset.sizeBytes))throw new MediaStorageError(507,"Ruang penyimpanan belum aman.");
  const filename=filePath(root,asset.id),temporary=filename+".part";
  let fd:FileHandle|undefined,created=false;
  const hash=createHash("sha256");let n=0;
  const reader=body.getReader();
  try{
    fd=await open(temporary,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);created=true;
    while(true){
      const next=await reader.read();if(next.done)break;
      n+=next.value.length;
      if(n>asset.sizeBytes)throw new MediaStorageError(413,"Ukuran media melebihi deklarasi.");
      hash.update(next.value);await writeChunk(fd,next.value);
    }
    if(n!==asset.sizeBytes||hash.digest("hex")!==asset.sha256)throw new MediaStorageError(422,"Checksum atau ukuran media tidak cocok.");
    await fd.sync();await fd.close();fd=undefined;
    const bytes=await readFile(temporary);
    if(bytes.length!==n||!mediaFormatMatches(bytes,asset.mime))throw new MediaStorageError(415,"Isi media tidak sesuai format yang dipilih.");
    // Same filesystem hard link: exclusive publication; never overwrites a completed version.
    await link(temporary,filename);
    // Keep the named immutable file durable before returning catalog PENDING.
    const dir=await open(root,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
    try{await dir.sync()}finally{await dir.close()}
    await unlink(temporary);
  }finally{
    try{await reader.cancel()}catch{}
    try{await fd?.close()}catch{}
    if(created)try{await unlink(temporary)}catch{}
    // If a final immutable name was created but later persistence was uncertain,
    // do not unlink it; operator can reconcile this UPLOADING reservation safely.
    // Final path is never removed here; uncertain completion is reconciled explicitly.
  }
}
type Fingerprint={ key:string; sha:string };
const checked=new Map<string,Fingerprint>(); // content verification cache by immutable fd identity, bounded
function sameStat(a:{ino:bigint;dev:bigint;size:bigint;mtimeNs:bigint;ctimeNs:bigint},b:{ino:bigint;dev:bigint;size:bigint;mtimeNs:bigint;ctimeNs:bigint}){
  return a.ino===b.ino&&a.dev===b.dev&&a.size===b.size&&a.mtimeNs===b.mtimeNs&&a.ctimeNs===b.ctimeNs;
}
function fingerprint(s:{ino:bigint;dev:bigint;size:bigint;mtimeNs:bigint;ctimeNs:bigint}){return [s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].join(":")}
async function verifiedFd(root:string,asset:MediaAssetFile):Promise<FileHandle|null>{
  if(!validAsset(asset))return null;
  const file=filePath(root,asset.id);
  let fd:FileHandle|undefined;
  try{
    if(await realpath(file)!==file)return null;
    fd=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
    const s=await fd.stat({bigint:true});
    if(!s.isFile()||s.size!==BigInt(asset.sizeBytes)||(s.mode&BigInt(0o077))!==BigInt(0))throw new Error("Unexpected file");
    const key=fingerprint(s),prior=checked.get(file);
    if(!prior||prior.key!==key||prior.sha!==asset.sha256){
      const digest=createHash("sha256");
      const buf=Buffer.alloc(64*1024);let off=0;
      while(off<asset.sizeBytes){
        const count=Math.min(buf.length,asset.sizeBytes-off),r=await fd.read(buf,0,count,off);
        if(!r.bytesRead)throw new Error("Truncated");
        digest.update(buf.subarray(0,r.bytesRead));off+=r.bytesRead;
      }
      const end=await fd.stat({bigint:true});
      if(!sameStat(s,end)||digest.digest("hex")!==asset.sha256)throw new Error("Checksum mismatch");
      if(checked.size>=128)checked.delete(checked.keys().next().value!);
      checked.set(file,{key,sha:asset.sha256});
    }
    return fd;
  }catch{
    try{await fd?.close()}catch{}
    return null;
  }
}
export async function originalMediaIntegrity(root:string,asset:MediaAssetFile){
  const fd=await verifiedFd(root,asset);
  if(!fd)return false;
  await fd.close();return true;
}
export async function originalMediaResponse(root:string,asset:MediaAssetFile,request:Request,head:boolean){
  const fd=await verifiedFd(root,asset);
  if(!fd)return new Response(null,{status:503,headers:mediaPrivateHeaders});
  const range=rentangMedia(request.headers.get("range"),asset.sizeBytes);
  if(!range){
    await fd.close();return new Response(null,{status:416,headers:{...mediaPrivateHeaders,"Content-Range":`bytes */${asset.sizeBytes}`,"Accept-Ranges":"bytes"}});
  }
  const headers:Record<string,string>={...mediaPrivateHeaders,"Content-Type":asset.mime,"Accept-Ranges":"bytes","Content-Length":String(range.end-range.start+1)};
  if(range.partial)headers["Content-Range"]=`bytes ${range.start}-${range.end}/${asset.sizeBytes}`;
  if(head){await fd.close();return new Response(null,{status:range.partial?206:200,headers})}
  try{
    const bytes=fd.createReadStream({start:range.start,end:range.end,autoClose:true});
    return new Response(Readable.toWeb(bytes) as ReadableStream<Uint8Array>,{status:range.partial?206:200,headers});
  }catch{
    await fd.close().catch(()=>{});return new Response(null,{status:503,headers:mediaPrivateHeaders});
  }
}
