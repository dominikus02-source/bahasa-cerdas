import manifest from "./video-menengah.json";
import { normalisasiKodeBuku } from "./audio";
import { cariKodeBukuMenengah } from "./indeks-menengah";
import { cariKodeBukuSD } from "./indeks-sd";

export type SceneBuku={judul:string;teks:string;diagram:string;durasi:number};
export type VideoBuku={kode:string;judul:string;keterbatasan:string;scenes:readonly SceneBuku[];bytes:number;duration:number;sha256:string};
const videos=manifest as unknown as Readonly<Record<string,VideoBuku>>;
export function cariVideoBuku(input:unknown){
  const kode=normalisasiKodeBuku(input);
  if(!kode||!Object.hasOwn(videos,kode)||(cariKodeBukuMenengah(kode)??cariKodeBukuSD(kode))?.kategori!=="video")return null;
  return videos[kode];
}
