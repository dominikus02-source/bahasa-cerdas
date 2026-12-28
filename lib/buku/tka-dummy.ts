import data from "./tka-dummy-packages.json";
import { normalisasiKodeBuku } from "./audio";
import { cariKodeBukuMenengah } from "./indeks-menengah";

export type TkaTipe="PG"|"PGK"|"KATEGORI";
export interface TkaSoal{
 id:string; stimulus:string; soal:string; tipe:TkaTipe;
 pilihan:readonly string[]; jawaban:readonly number[];
 kategori?:readonly string[]; penjelasan:string;
}
export interface TkaPaket{
 kode:string; kelas:number; judul:string; deskripsi:string;
 durasiMenit:number; questions:readonly TkaSoal[];
}
const paket=data as unknown as Readonly<Record<string,TkaPaket>>;
export function cariTkaDummy(input:unknown){
 const kode=normalisasiKodeBuku(input);
 if(!kode||!Object.hasOwn(paket,kode)||cariKodeBukuMenengah(kode)?.kategori!=="tka")return null;
 return paket[kode];
}
