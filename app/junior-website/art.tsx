import type { PlaygroundArt } from "@/lib/arena-junior/playground-art"
// Direct route, not a public image optimizer. The only source is the server-derived
// selected brand/preview root and a compile-time illustration key.
export function LandingArt({root,name,alt="",className,priority=false}:{root:string,name:PlaygroundArt,alt?:string,className?:string,priority?:boolean}){
 // eslint-disable-next-line @next/next/no-img-element
 return <img src={root+name} alt={alt} className={className} width={480} height={480} loading={priority?"eager":"lazy"} decoding="async"/>
}
