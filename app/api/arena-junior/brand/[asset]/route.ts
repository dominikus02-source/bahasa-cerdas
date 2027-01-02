import { juniorHost, juniorDomainEnabled } from "@/lib/arena-junior/domain"
import { readJuniorBrandArt } from "@/lib/arena-junior/playground-art"
export const runtime="nodejs"
export const dynamic="force-dynamic"
const headers={"Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}
async function respond(request:Request,context:{params:Promise<{asset:string}>},head:boolean){
 if(!juniorHost(request.headers.get("host"))||!juniorDomainEnabled())return new Response(null,{status:404,headers})
 const {asset}=await context.params
 const result=await readJuniorBrandArt(asset)
 if(!result)return new Response(null,{status:404,headers})
 return new Response(head?null:new Uint8Array(result.bytes),{status:200,headers:{...headers,"Content-Type":result.mime,"Content-Length":String(result.bytes.length)}})
}
export const GET=(request:Request,context:{params:Promise<{asset:string}>})=>respond(request,context,false)
export const HEAD=(request:Request,context:{params:Promise<{asset:string}>})=>respond(request,context,true)
