export function suaraIndonesiaLokal<T extends {localService:boolean;lang:string}>(voices:readonly T[]) {
  return voices.find(v=>v.localService===true&&/^id(?:-|$)/i.test(v.lang.replace("_","-")))??null;
}
export function pecahNaskahPerangkat(naskah:string) {
  const kata=naskah.trim().split(/\s+/).filter(Boolean);
  const chunks:string[]=[];let bagian="";
  for(const k of kata){
    if(bagian.length+k.length>180&&bagian){chunks.push(bagian);bagian=k}else bagian+=(bagian?" ":"")+k;
  }
  if(bagian)chunks.push(bagian);
  return chunks;
}
