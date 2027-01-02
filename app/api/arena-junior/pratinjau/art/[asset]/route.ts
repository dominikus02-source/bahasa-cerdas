import { getUser } from "@/lib/supabase/server"
import { readPlaygroundArt } from "@/lib/arena-junior/playground-art"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
}
async function respond(context:{params:Promise<{asset:string}>}, head:boolean) {
  const user = await getUser().catch(()=>null)
  const {asset} = await context.params
  const result = await readPlaygroundArt(user,asset)
  if (!result) return new Response(null,{status:404,headers})
  return new Response(head?null:new Uint8Array(result.bytes),{status:200,headers:{...headers,"Content-Type":result.mime,"Content-Length":String(result.bytes.length)}})
}
export const GET=(_request:Request,context:{params:Promise<{asset:string}>})=>respond(context,false)
export const HEAD=(_request:Request,context:{params:Promise<{asset:string}>})=>respond(context,true)
