import sd from "./audio-sd-scripts.json";
import fantasi from "./audio-fantasi-smp7.json";
import { normalisasiKodeBuku } from "./audio";
import { cariKodeBukuSD } from "./indeks-sd";
import { cariKodeBukuMenengah } from "./indeks-menengah";
export type NaskahEdisi = Readonly<Partial<Record<"U"|"K",string>>>;
const data={...sd,"BC-SMP7-FANTASI-MODEL":fantasi} as unknown as Readonly<Record<string,NaskahEdisi>>;
export function cariNaskahBuku(input:unknown):NaskahEdisi|null{
  const kode=normalisasiKodeBuku(input);
  if(!kode||!Object.hasOwn(data,kode))return null;
  const entry=cariKodeBukuSD(kode)??cariKodeBukuMenengah(kode);
  if(!entry||entry.kategori!=="audio")return null;
  const a=data[kode];
  const result:NaskahEdisi={
    ...(entry.edisi!=="K"&&a.U?.trim()?{U:a.U}:{}),
    ...(entry.edisi!=="U"&&a.K?.trim()?{K:a.K}:{}),
  };
  return result.U||result.K?result:null;
}
