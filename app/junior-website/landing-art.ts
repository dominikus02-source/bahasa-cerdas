import { juniorDomainAccess, getUser } from "@/lib/supabase/server"
import { juniorBrandArtReady, playgroundArtReady, readPlaygroundArt } from "@/lib/arena-junior/playground-art"

export async function landingArtwork(){
  if(await juniorBrandArtReady()) return {root:"/api/arena-junior/brand/",registration:true}
  // Public landing must remain reachable without invoking an auth redirect.
  if(await juniorDomainAccess()!=="founder")return null
  const user=await getUser()
  if(!await playgroundArtReady(user))return null
  const registration=Boolean(await readPlaygroundArt(user,"register-guru")&&await readPlaygroundArt(user,"register-murid"))
  return {root:"/api/arena-junior/pratinjau/art/",registration}
}
