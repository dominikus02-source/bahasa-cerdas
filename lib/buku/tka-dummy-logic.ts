import type { TkaSoal } from "./tka-dummy";
export function lengkap(q:TkaSoal,jawaban:readonly number[]|undefined){
 if(!jawaban?.length)return false;
 if(q.tipe==="KATEGORI")return jawaban.length===q.pilihan.length&&jawaban.every(n=>n===0||n===1);
 if(q.tipe==="PG")return jawaban.length===1&&Number.isInteger(jawaban[0])&&jawaban[0]>=0&&jawaban[0]<q.pilihan.length;
 return new Set(jawaban).size===jawaban.length&&jawaban.every(n=>Number.isInteger(n)&&n>=0&&n<q.pilihan.length);
}
export function tepat(q:TkaSoal,jawaban:readonly number[]|undefined){
 if(!lengkap(q,jawaban)||!jawaban)return false;
 if(q.tipe==="KATEGORI")return q.jawaban.every((n,i)=>jawaban[i]===n);
 const a=[...jawaban].sort((a,b)=>a-b),b=[...q.jawaban].sort((a,b)=>a-b);
 return a.length===b.length&&a.every((n,i)=>n===b[i]);
}
export function sisaDetik(deadline:number,now:number){return Math.max(0,Math.ceil((deadline-now)/1000))}
export function waktuLabel(d:number){return String(Math.floor(d/60)).padStart(2,"0")+":"+String(d%60).padStart(2,"0")}
