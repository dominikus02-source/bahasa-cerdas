"use client";
import { useEffect,useState,useRef,useSyncExternalStore } from "react";
import { Clock3, ArrowLeft, ArrowRight, Flag, CheckCircle2, ClipboardList, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BukuIcon,BukuProgress } from "./buku-ui";
import { useTkaExitGuard } from "./tka-exit";
import type { TkaPaket,TkaSoal } from "@/lib/buku/tka-dummy";
import { lengkap,tepat,sisaDetik,waktuLabel } from "@/lib/buku/tka-dummy-logic";

const subscribeReady=()=>()=>{};
const clientReady=()=>true;
const serverReady=()=>false;

function IsiSoal({q,jawaban,setJawaban}:{q:TkaSoal;jawaban:readonly number[];setJawaban:(v:number[])=>void}){
 return <div className="bb-tka-question">
   <div className="bb-stimulus"><span className="bb-eyebrow"><BookOpen size={15} aria-hidden="true"/> Bacaan</span><p>{q.stimulus}</p></div>
   <h3 className="whitespace-pre-line text-bc-h3 font-bold">{q.soal}</h3>
   {q.tipe==="PG"||q.tipe==="PGK"?<>
     <p className="text-sm text-bc-text-2">{q.tipe==="PG"?"Pilih satu jawaban.":"Pilih semua jawaban yang tepat."}</p>
     <fieldset className="bb-tka-answer" aria-label="Pilihan jawaban">{q.pilihan.map((v,i)=><label key={i} className="bb-choice cursor-pointer">
       <input type={q.tipe==="PG"?"radio":"checkbox"} name={q.id} checked={jawaban.includes(i)} onChange={e=>q.tipe==="PG"?setJawaban([i]):setJawaban(e.target.checked?[...jawaban,i]:jawaban.filter(x=>x!==i))}/>
       <span>{String.fromCharCode(65+i)}. {v}</span>
     </label>)}</fieldset>
   </>:<>
     <p className="text-sm text-bc-text-2">Tentukan benar atau salah untuk setiap pernyataan.</p>
     <div className="bb-tka-category">{q.pilihan.map((v,i)=><fieldset key={i}>
       <legend className="px-1">{i+1}. {v}</legend>
       <div className="flex flex-wrap gap-2">{["Benar","Salah"].map((label,j)=><label key={j} className="bb-choice cursor-pointer">
         <input type="radio" name={q.id+"-"+i} checked={jawaban[i]===j} onChange={()=>setJawaban(q.pilihan.map((_,idx)=>idx===i?j:(jawaban[idx]??-1)))}/>{label}
       </label>)}</div>
     </fieldset>)}</div>
   </>}
 </div>;
}
export function TkaDummy({paket}:{paket:TkaPaket}){
 const siap=useSyncExternalStore(subscribeReady,clientReady,serverReady);
 const [deadline,setDeadline]=useState<number|null>(null);
 const [remaining,setRemaining]=useState(paket.durasiMenit*60);
 const [answers,setAnswers]=useState<Record<string,number[]>>({});
 const [doubt,setDoubt]=useState<string[]>([]);
 const [index,setIndex]=useState(0);
 const [status,setStatus]=useState<"awal"|"jalan"|"konfirmasi"|"selesai">("awal");
 const [habis,setHabis]=useState(false);
 useTkaExitGuard(status==="jalan"||status==="konfirmasi"?deadline:null);
 const heading=useRef<HTMLHeadingElement>(null);
 const resultHeading=useRef<HTMLHeadingElement>(null), confirm=useRef<HTMLElement>(null);
 useEffect(()=>{
  if(!deadline||status==="selesai"||status==="awal")return;
  const tick=()=>{const left=sisaDetik(deadline,Date.now());setRemaining(left);if(left===0){setHabis(true);setStatus("selesai")}};
  tick();const timer=window.setInterval(tick,500);return()=>window.clearInterval(timer);
 },[deadline,status]);
 useEffect(()=>{
  if(status==="jalan")heading.current?.focus();
  else if(status==="selesai")resultHeading.current?.focus();
  else if(status==="konfirmasi")confirm.current?.focus();
 },[index,status]);
 const q=paket.questions[index];
 const done=paket.questions.filter(x=>lengkap(x,answers[x.id])).length;
 const go=(i:number)=>{setIndex(i);setStatus("jalan")};
 const begin=()=>{if(!siap)return;setAnswers({});setDoubt([]);setIndex(0);setHabis(false);setRemaining(paket.durasiMenit*60);setDeadline(Date.now()+paket.durasiMenit*60_000);setStatus("jalan")};
 if(status==="awal")return <Card as="section" variant="surface" className="bb-panel bb-tka" aria-label="Latihan TKA pendamping">
    <div className="bb-tka-banner">
      <span className="bb-eyebrow"><ClipboardList size={16} aria-hidden="true"/> Latihan baru BCI · bukan TKA resmi</span>
      <h2>{paket.judul}</h2>
      <p className="text-sm text-bc-text-2">{paket.deskripsi}</p>
      <div className="bb-tka-overview"><p className="bb-tka-metric"><Clock3 size={17} aria-hidden="true"/>{paket.questions.length} soal · {paket.durasiMenit} menit</p></div>
    </div>
    <p className="text-sm text-bc-text-2">Waktu dimulai saat kamu memilih Mulai. Kamu dapat menandai soal ragu-ragu dan berpindah soal. Ini bukan nilai guru. Jawaban dan hasil latihan ini tidak dikirim atau disimpan. Jika halaman dimuat ulang, latihan ini akan terhapus.</p>
    <Button type="button" variant="primary" size="lg" disabled={!siap} className="w-fit max-w-full" onClick={begin}>Mulai latihan <ArrowRight size={16} aria-hidden="true"/></Button>
 </Card>;
 if(status==="selesai"){
  const benar=paket.questions.filter(x=>tepat(x,answers[x.id])).length;
  return <Card as="section" variant="surface" className="bb-panel bb-tka" aria-label="Hasil latihan TKA">
    <div className="bb-score">
      <div className="bb-panel-head"><BukuIcon kategori="tka"/><div><span className="bb-mini-label">Hasil mandiri</span><h2 ref={resultHeading} tabIndex={-1}>{habis?"Waktu habis":"Latihan selesai"}</h2></div></div>
      <p className="bb-score-number">{benar} / {paket.questions.length} soal tepat</p>
      <BukuProgress value={benar} total={paket.questions.length} label="Soal tepat"/>
      <p className="text-sm text-bc-text-2">{done} soal dijawab lengkap. Hasil ini hanya pemeriksaan mandiri, bukan nilai atau laporan TKA resmi.</p>
    </div>
    <ol className="space-y-2">{paket.questions.map((x,i)=><li key={x.id}><details className="bb-disclosure">
      <summary>Soal {i+1} · {tepat(x,answers[x.id])?"Tepat":lengkap(x,answers[x.id])?"Belum tepat":"Belum dijawab lengkap"}</summary>
      <div className="bb-stimulus"><span className="bb-mini-label">Bacaan</span><p>{x.stimulus}</p></div><p className="mt-2 font-semibold">{x.soal}</p>
      <p className="mt-2 text-sm">Jawaban benar: {x.tipe==="KATEGORI"?x.pilihan.map((t,j)=>t+" — "+(x.jawaban[j]===0?"Benar":"Salah")).join("; "):x.jawaban.map(j=>x.pilihan[j]).join("; ")}</p>
      <p className="mt-1 text-sm text-bc-text-2">{x.penjelasan}</p>
    </details></li>)}</ol>
    <Button type="button" variant="primary" size="lg" className="w-fit max-w-full" onClick={()=>{setDeadline(null);setStatus("awal")}}>Kembali ke awal latihan</Button>
  </Card>;
 }
 return <Card as="section" variant="surface" className="bb-panel bb-tka" aria-label="Latihan TKA pendamping">
   <header className="bb-tka-bar">
     <div><span className="bb-mini-label">Latihan mandiri</span><h2>{paket.judul}</h2></div><span role="timer" aria-label="Sisa waktu" className="bb-tka-timer" data-urgent={remaining<=300}><Clock3 size={17} aria-hidden="true"/>{waktuLabel(remaining)}</span>
   </header>
   <div className="space-y-2"><p className="bb-progress-head">{done} dari {paket.questions.length} dijawab lengkap · latihan mandiri</p><BukuProgress value={done} total={paket.questions.length} label="Soal dijawab lengkap"/></div>
   <div className="bb-tka-workspace">
     <div className="bb-tka-main">
       <h3 ref={heading} tabIndex={-1} className="bb-tka-question-label">Soal {index+1} dari {paket.questions.length}</h3>
       <IsiSoal key={q.id} q={q} jawaban={answers[q.id]??[]} setJawaban={v=>setAnswers(a=>({...a,[q.id]:v}))}/>
       <label className="bb-tka-doubt"><input type="checkbox" checked={doubt.includes(q.id)} onChange={e=>setDoubt(d=>e.target.checked?[...d,q.id]:d.filter(x=>x!==q.id))}/><Flag size={16} aria-hidden="true"/>Ragu-ragu</label>
       <nav aria-label="Navigasi soal" className="bb-tka-nav">
         <Button type="button" variant="secondary" block disabled={index===0} onClick={()=>go(index-1)}><ArrowLeft size={15} aria-hidden="true"/> Sebelumnya</Button>
         <Button type="button" variant="primary" block disabled={index===paket.questions.length-1} onClick={()=>go(index+1)}>Berikutnya <ArrowRight size={15} aria-hidden="true"/></Button>
       </nav>
     </div>
     <aside className="bb-tka-side">
       <details className="bb-disclosure"><summary>Daftar nomor soal</summary>
         <div className="bb-number-legend" aria-hidden="true"><span data-legend="current"><i/> Saat ini</span><span data-legend="complete"><i/> Dijawab</span><span><i/> Belum lengkap</span><span data-legend="doubt"><i/> Ragu-ragu</span></div>
         <div className="bb-number-grid">{paket.questions.map((x,i)=><button key={x.id} type="button" aria-current={index===i?"step":undefined} aria-label={`Soal ${i+1}, ${lengkap(x,answers[x.id])?"dijawab":"belum lengkap"}${doubt.includes(x.id)?", ragu-ragu":""}`} data-state={lengkap(x,answers[x.id])?"complete":"pending"} data-doubt={doubt.includes(x.id)} onClick={()=>go(i)}>{i+1}{doubt.includes(x.id)?"?":""}</button>)}</div>
       </details>
       {status==="konfirmasi"?<section ref={confirm} role="alert" tabIndex={-1} className="space-y-3 rounded-bc-ctl border border-bc-line bg-bc-surface-2 p-3"><p>{paket.questions.length-done} soal belum dijawab lengkap. Akhiri latihan dan lihat pembahasan?</p><div className="flex flex-wrap gap-2"><Button type="button" variant="primary" onClick={()=>setStatus("selesai")}>Ya, akhiri</Button><Button type="button" variant="secondary" onClick={()=>setStatus("jalan")}>Lanjutkan latihan</Button></div></section>:<Button type="button" variant="secondary" block onClick={()=>setStatus("konfirmasi")}><CheckCircle2 size={16} aria-hidden="true"/> Akhiri latihan</Button>}
     </aside>
   </div>
 </Card>;
}

