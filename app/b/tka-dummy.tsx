"use client";
import { useEffect,useState,useRef } from "react";
import type { TkaPaket,TkaSoal } from "@/lib/buku/tka-dummy";
import { lengkap,tepat,sisaDetik,waktuLabel } from "@/lib/buku/tka-dummy-logic";

const primary="min-h-12 rounded-xl bg-bc-accent px-4 py-3 font-semibold text-white focus-visible:outline-2 disabled:opacity-50";
const secondary="min-h-12 rounded-xl border border-bc-line bg-bc-field px-4 py-3 font-semibold focus-visible:outline-2 disabled:opacity-50";
const choiceClass="flex min-h-12 items-start gap-3 rounded-xl border border-bc-line bg-bc-field p-3";

function IsiSoal({q,jawaban,setJawaban}:{q:TkaSoal;jawaban:readonly number[];setJawaban:(v:number[])=>void}){
 return <div className="space-y-3">
   <p className="whitespace-pre-line rounded-xl border border-bc-line bg-bc-surface-2 p-4 text-sm leading-relaxed">{q.stimulus}</p>
   <h3 className="whitespace-pre-line font-semibold">{q.soal}</h3>
   {q.tipe==="PG"||q.tipe==="PGK"?<>
     <p className="text-sm text-bc-text-2">{q.tipe==="PG"?"Pilih satu jawaban.":"Pilih semua jawaban yang tepat."}</p>
     <fieldset className="space-y-2" aria-label="Pilihan jawaban">{q.pilihan.map((v,i)=><label key={i} className={choiceClass}>
       <input className="mt-1 h-5 w-5 shrink-0 accent-bc-accent focus-visible:outline-2" type={q.tipe==="PG"?"radio":"checkbox"} name={q.id} checked={jawaban.includes(i)} onChange={e=>q.tipe==="PG"?setJawaban([i]):setJawaban(e.target.checked?[...jawaban,i]:jawaban.filter(x=>x!==i))}/>
       <span className="break-words">{String.fromCharCode(65+i)}. {v}</span>
     </label>)}</fieldset>
   </>:<>
     <p className="text-sm text-bc-text-2">Tentukan benar atau salah untuk setiap pernyataan.</p>
     <div className="space-y-3">{q.pilihan.map((v,i)=><fieldset key={i} className="space-y-2 rounded-xl border border-bc-line p-3">
       <legend className="px-1 font-semibold">{i+1}. {v}</legend>
       <div className="flex flex-wrap gap-2">{["Benar","Salah"].map((label,j)=><label key={j} className={choiceClass}>
         <input type="radio" name={q.id+"-"+i} checked={jawaban[i]===j} onChange={()=>setJawaban(q.pilihan.map((_,idx)=>idx===i?j:(jawaban[idx]??-1)))} className="mt-1 h-5 w-5 shrink-0 accent-bc-accent focus-visible:outline-2"/>{label}
       </label>)}</div>
     </fieldset>)}</div>
   </>}
 </div>;
}
export function TkaDummy({paket}:{paket:TkaPaket}){
 const [deadline,setDeadline]=useState<number|null>(null);
 const [remaining,setRemaining]=useState(paket.durasiMenit*60);
 const [answers,setAnswers]=useState<Record<string,number[]>>({});
 const [doubt,setDoubt]=useState<string[]>([]);
 const [index,setIndex]=useState(0);
 const [status,setStatus]=useState<"awal"|"jalan"|"konfirmasi"|"selesai">("awal");
 const [habis,setHabis]=useState(false);
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{
  if(!deadline||status==="selesai"||status==="awal")return;
  const tick=()=>{const left=sisaDetik(deadline,Date.now());setRemaining(left);if(left===0){setHabis(true);setStatus("selesai")}};
  tick();const timer=window.setInterval(tick,500);return()=>window.clearInterval(timer);
 },[deadline,status]);
 useEffect(()=>{if(status==="jalan")heading.current?.focus()},[index,status]);
 const q=paket.questions[index];
 const done=paket.questions.filter(x=>lengkap(x,answers[x.id])).length;
 const go=(i:number)=>{setIndex(i);setStatus("jalan")};
 const begin=()=>{setAnswers({});setDoubt([]);setIndex(0);setHabis(false);setRemaining(paket.durasiMenit*60);setDeadline(Date.now()+paket.durasiMenit*60_000);setStatus("jalan")};
 if(status==="awal")return <section className="space-y-3 rounded-xl border border-bc-line p-4" aria-label="Latihan TKA pendamping">
    <p className="text-sm text-bc-text-2">Latihan baru BCI · bukan TKA resmi</p>
    <h2 className="text-bc-h2 font-bold">{paket.judul}</h2>
    <p>{paket.deskripsi}</p>
    <p className="font-semibold">{paket.questions.length} soal · {paket.durasiMenit} menit</p>
    <p className="text-sm">Waktu dimulai saat kamu memilih Mulai. Kamu dapat menandai soal ragu-ragu dan berpindah soal. Tidak ada nilai guru, tidak ada data yang dikirim, dan memuat ulang halaman akan menghapus latihan ini.</p>
    <button className={primary} type="button" onClick={begin}>Mulai latihan</button>
 </section>;
 if(status==="selesai")return <section className="space-y-4 rounded-xl border border-bc-line p-4" aria-label="Hasil latihan TKA">
    <h2 className="text-bc-h2 font-bold">{habis?"Waktu habis":"Latihan selesai"}</h2>
    <p className="text-xl font-bold">{paket.questions.filter(x=>tepat(x,answers[x.id])).length} / {paket.questions.length} soal tepat</p>
    <p className="text-sm text-bc-text-2">{done} soal dijawab lengkap. Hasil ini hanya pemeriksaan mandiri, bukan nilai atau laporan TKA resmi.</p>
    <ol className="space-y-2">{paket.questions.map((x,i)=><li key={x.id}><details className="rounded-xl border border-bc-line p-3">
      <summary className="min-h-11 cursor-pointer font-semibold">Soal {i+1} · {tepat(x,answers[x.id])?"Tepat":lengkap(x,answers[x.id])?"Belum tepat":"Belum dijawab lengkap"}</summary>
      <p className="whitespace-pre-line text-sm">{x.stimulus}</p><p className="mt-2 font-semibold">{x.soal}</p>
      <p className="mt-2 text-sm">Jawaban benar: {x.tipe==="KATEGORI"?x.pilihan.map((t,j)=>t+" — "+(x.jawaban[j]===0?"Benar":"Salah")).join("; "):x.jawaban.map(j=>x.pilihan[j]).join("; ")}</p>
      <p className="mt-1 text-sm">{x.penjelasan}</p>
    </details></li>)}</ol>
    <button type="button" className={primary} onClick={()=>{setDeadline(null);setStatus("awal")}}>Kembali ke awal latihan</button>
 </section>;
 return <section aria-label="Latihan TKA pendamping" className="space-y-4 rounded-xl border border-bc-line p-3 sm:p-4">
   <header className="flex flex-wrap items-center justify-between gap-2">
     <h2 className="font-bold">{paket.judul}</h2><span role="timer" aria-label="Sisa waktu" className="rounded-lg bg-bc-surface-2 px-3 py-2 font-mono font-bold">{waktuLabel(remaining)}</span>
   </header>
   <p className="text-sm text-bc-text-2">{done} dari {paket.questions.length} dijawab lengkap · latihan mandiri</p>
   <h3 ref={heading} tabIndex={-1} className="font-bold focus-visible:outline-2">Soal {index+1} dari {paket.questions.length}</h3>
   <IsiSoal key={q.id} q={q} jawaban={answers[q.id]??[]} setJawaban={v=>setAnswers(a=>({...a,[q.id]:v}))}/>
   <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-bc-accent" checked={doubt.includes(q.id)} onChange={e=>setDoubt(d=>e.target.checked?[...d,q.id]:d.filter(x=>x!==q.id))}/>Ragu-ragu</label>
   <nav aria-label="Navigasi soal" className="flex flex-wrap gap-2">
     <button type="button" className={secondary} disabled={index===0} onClick={()=>go(index-1)}>Sebelumnya</button>
     <button type="button" className={primary} disabled={index===paket.questions.length-1} onClick={()=>go(index+1)}>Berikutnya</button>
   </nav>
   <details className="rounded-xl border border-bc-line p-3"><summary className="min-h-11 cursor-pointer font-semibold">Daftar nomor soal</summary>
     <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">{paket.questions.map((x,i)=><button key={x.id} type="button" aria-current={index===i?"step":undefined} aria-label={`Soal ${i+1}, ${lengkap(x,answers[x.id])?"dijawab":"belum lengkap"}${doubt.includes(x.id)?", ragu-ragu":""}`} className={"min-h-11 rounded-lg border text-center font-semibold "+(index===i?"border-bc-accent ring-2 ring-bc-accent":lengkap(x,answers[x.id])?"border-bc-line bg-bc-surface-2":"border-bc-line bg-bc-field")} onClick={()=>go(i)}>{i+1}{doubt.includes(x.id)?"?":""}</button>)}</div>
   </details>
   {status==="konfirmasi"?<section role="alert" className="space-y-2 rounded-xl border border-bc-line bg-bc-surface-2 p-3"><p>{paket.questions.length-done} soal belum dijawab lengkap. Akhiri latihan dan lihat pembahasan?</p><div className="flex flex-wrap gap-2"><button type="button" className={primary} onClick={()=>setStatus("selesai")}>Ya, akhiri</button><button type="button" className={secondary} onClick={()=>setStatus("jalan")}>Lanjutkan latihan</button></div></section>:<button type="button" className={secondary} onClick={()=>setStatus("konfirmasi")}>Akhiri latihan</button>}
 </section>;
}
