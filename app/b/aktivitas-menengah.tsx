"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type Ref } from "react";
import { CheckCircle2, Lightbulb, ArrowRight, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { AktivitasMenengah, PertanyaanBuku, RondeSusun, KartuPilah } from "@/lib/buku/aktivitas-menengah";
import { benarUrutan, kartuAwal } from "@/lib/buku/aktivitas-logic";
import { BukuIcon, BukuProgress } from "./buku-ui";

// SSR can paint buttons before React attaches their handlers on a slow client.
// Match the server snapshot during hydration; enable only after the client commit.
const subscribeReady = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

function Feedback({benar, penjelasan, feedbackRef}:{benar:boolean;penjelasan:string;feedbackRef?:Ref<HTMLDivElement>}) {
  const Icon = benar ? CheckCircle2 : Lightbulb;
  return <div role="status" ref={feedbackRef} tabIndex={-1} data-correct={benar} className="bb-feedback focus-visible:outline-2">
    <Icon size={23} aria-hidden="true"/>
    <div className="min-w-0 space-y-1">
      <p className="font-bold">{benar ? "Tepat!" : "Belum tepat. Pelajari pembahasannya."}</p>
      <p className="text-sm">{penjelasan}</p>
    </div>
  </div>;
}
function Selesai({jumlah,total,ulang,headingRef}:{jumlah:number;total:number;ulang:()=>void;headingRef?:Ref<HTMLHeadingElement>}) {
  return <section className="bb-score">
    <h3 ref={headingRef} tabIndex={-1} className="text-lg font-bold focus-visible:outline-2">Latihan selesai</h3>
    <p className="bb-score-number" aria-hidden="true">{jumlah} / {total}</p>
    <BukuProgress value={jumlah} total={total} label="Jawaban tepat"/>
    <p>{jumlah} dari {total} jawaban tepat pada percobaan pertama.</p>
    <p className="text-sm text-bc-text-2">Hasil hanya untuk belajar mandiri, tidak disimpan atau dikirim sebagai nilai.</p>
    <Button type="button" variant="primary" size="lg" className="w-fit max-w-full" onClick={ulang}><RotateCcw size={16} aria-hidden="true"/> Ulangi latihan</Button>
  </section>;
}
function Kuis({questions}:{questions:readonly PertanyaanBuku[]}) {
  const [index,setIndex]=useState(0);
  const [choice,setChoice]=useState<number|null>(null);
  const [jumlah,setJumlah]=useState(0);
  const interacted=useRef(false);
  const qHeading=useRef<HTMLHeadingElement>(null), feedback=useRef<HTMLDivElement>(null), result=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    if(!interacted.current)return;
    if(index===questions.length)result.current?.focus();
    else if(choice!==null)feedback.current?.focus();
    else qHeading.current?.focus();
  },[index,choice,questions.length]);
  if(index===questions.length) return <Selesai jumlah={jumlah} total={questions.length} headingRef={result} ulang={()=>{setIndex(0);setChoice(null);setJumlah(0)}}/>;
  const q=questions[index];
  return <div className="space-y-4">
    <div className="space-y-2"><p className="bb-progress-head">Soal {index+1} dari {questions.length}</p><BukuProgress value={index+(choice===null?0:1)} total={questions.length} label="Soal diselesaikan"/></div>
    {q.stimulus && <div className="bb-stimulus"><span className="bb-mini-label">Bacaan</span><p>{q.stimulus}</p></div>}
    <h3 ref={qHeading} tabIndex={-1} className="whitespace-pre-line text-bc-h3 font-bold focus-visible:outline-2">{q.soal}</h3>
    <div className="grid gap-2">
      {q.pilihan.map((p,i)=><button key={i} type="button" aria-pressed={choice===i} disabled={choice!==null} className="bb-choice"
        onClick={()=>{interacted.current=true;setChoice(i);if(i===q.jawaban)setJumlah(s=>s+1)}}>{p}{choice===i&&<CheckCircle2 className="ml-auto shrink-0" size={18} aria-hidden="true"/>}</button>)}
    </div>
    {choice!==null&&<><Feedback benar={choice===q.jawaban} penjelasan={q.penjelasan} feedbackRef={feedback}/><Button type="button" variant="primary" size="lg" onClick={()=>{setIndex(i=>i+1);setChoice(null)}}>{index+1===questions.length?"Lihat hasil":"Soal berikutnya"} <ArrowRight size={16} aria-hidden="true"/></Button></>}
  </div>;
}
type FokusSusun = { jenis:"pilih"|"sisa"; n:number } | { jenis:"soal"|"umpan"|"hasil" };
function Susun({rounds}:{rounds:readonly RondeSusun[]}) {
  const [index,setIndex]=useState(0);
  const [pilih,setPilih]=useState<number[]>([]);
  const [checked,setChecked]=useState(false);
  const [jumlah,setJumlah]=useState(0);
  const pending=useRef<FokusSusun|null>(null), selected=useRef<Record<number,HTMLButtonElement|null>>({}), available=useRef<Record<number,HTMLButtonElement|null>>({});
  const qHeading=useRef<HTMLHeadingElement>(null), feedback=useRef<HTMLDivElement>(null), result=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    const target=pending.current;
    if(!target)return;
    pending.current=null;
    if(target.jenis==="pilih")selected.current[target.n]?.focus();
    else if(target.jenis==="sisa")available.current[target.n]?.focus();
    else if(target.jenis==="umpan")feedback.current?.focus();
    else if(target.jenis==="hasil")result.current?.focus();
    else qHeading.current?.focus();
  },[pilih,checked,index]);
  if(index===rounds.length) return <Selesai jumlah={jumlah} total={rounds.length} headingRef={result} ulang={()=>{pending.current={jenis:"soal"};setIndex(0);setPilih([]);setChecked(false);setJumlah(0)}}/>;
  const r=rounds[index], benar=benarUrutan(pilih,r.urutan);
  return <div className="space-y-3">
    <div className="space-y-2"><p className="bb-progress-head">Ronde {index+1} dari {rounds.length}</p><BukuProgress value={index+(checked?1:0)} total={rounds.length} label="Ronde diselesaikan"/></div>
    <h3 ref={qHeading} tabIndex={-1} className="text-bc-h3 font-bold focus-visible:outline-2">{r.soal}</h3>
    <p className="text-sm text-bc-text-2">Ketuk kartu sesuai urutan yang benar. Ketuk kartu yang sudah dipilih untuk membatalkan.</p>
    <ol aria-label="Urutan pilihan" className="bb-susun-tray">
      {!pilih.length&&<li className="text-sm text-bc-text-2">Belum ada kartu terpilih.</li>}
      {pilih.map((n,i)=><li key={n}><button ref={el=>{selected.current[n]=el}} type="button" disabled={checked} data-chosen="true" onClick={()=>{pending.current={jenis:"sisa",n};setPilih(p=>p.filter(x=>x!==n))}} className="bb-choice">{i+1}. {r.kartu[n]}</button></li>)}
    </ol>
    <p className="text-xs font-semibold text-bc-text-2">{pilih.length} dari {r.kartu.length} kartu dipilih</p>
    <div className="grid gap-2">{kartuAwal(r.urutan).filter(n=>!pilih.includes(n)).map(n=><button ref={el=>{available.current[n]=el}} type="button" className="bb-choice" key={n} onClick={()=>{pending.current={jenis:"pilih",n};setPilih(p=>p.includes(n)?p:[...p,n])}}>{r.kartu[n]}</button>)}</div>
    {!checked?<Button type="button" variant="primary" size="lg" disabled={pilih.length!==r.kartu.length} onClick={()=>{pending.current={jenis:"umpan"};setChecked(true);if(benar)setJumlah(n=>n+1)}}>Periksa susunan</Button>:<>
      <Feedback benar={benar} penjelasan={r.penjelasan} feedbackRef={feedback}/>
      {!benar&&<ol className="list-decimal space-y-1 pl-5 text-sm">{r.urutan.map(n=><li key={n}>{r.kartu[n]}</li>)}</ol>}
      <Button type="button" variant="primary" size="lg" onClick={()=>{pending.current={jenis:index+1===rounds.length?"hasil":"soal"};setIndex(i=>i+1);setPilih([]);setChecked(false)}}>{index+1===rounds.length?"Lihat hasil":"Ronde berikutnya"} <ArrowRight size={16} aria-hidden="true"/></Button>
    </>}
  </div>;
}
function Pilah({kategori,kartu}:{kategori:readonly string[];kartu:readonly KartuPilah[]}) {
  const [index,setIndex]=useState(0),[choice,setChoice]=useState<number|null>(null),[jumlah,setJumlah]=useState(0);
  const interacted=useRef(false), heading=useRef<HTMLHeadingElement>(null), feedback=useRef<HTMLDivElement>(null), result=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    if(!interacted.current)return;
    if(index===kartu.length)result.current?.focus();
    else if(choice!==null)feedback.current?.focus();
    else heading.current?.focus();
  },[index,choice,kartu.length]);
  if(index===kartu.length)return <Selesai jumlah={jumlah} total={kartu.length} headingRef={result} ulang={()=>{setIndex(0);setChoice(null);setJumlah(0)}}/>;
  const k=kartu[index];
  return <div className="space-y-3">
    <div className="space-y-2"><p className="bb-progress-head">Kartu {index+1} dari {kartu.length}</p><BukuProgress value={index+(choice===null?0:1)} total={kartu.length} label="Kartu diselesaikan"/></div>
    <h3 ref={heading} tabIndex={-1} className="text-bc-h3 font-bold focus-visible:outline-2">Pilih kategori yang sesuai</h3>
    <p className="bb-card-spotlight">{k.teks}</p>
    <div className="grid gap-2 sm:grid-cols-2">{kategori.map((t,i)=><button type="button" aria-pressed={choice===i} disabled={choice!==null} key={i} className="bb-choice" onClick={()=>{interacted.current=true;setChoice(i);if(i===k.kategori)setJumlah(n=>n+1)}}>{t}{choice===i&&<CheckCircle2 className="ml-auto shrink-0" size={18} aria-hidden="true"/>}</button>)}</div>
    {choice!==null&&<><Feedback benar={choice===k.kategori} penjelasan={k.penjelasan} feedbackRef={feedback}/><Button variant="primary" size="lg" type="button" onClick={()=>{setIndex(i=>i+1);setChoice(null)}}>{index+1===kartu.length?"Lihat hasil":"Kartu berikutnya"} <ArrowRight size={16} aria-hidden="true"/></Button></>}
  </div>;
}
function CatatanMandiri({prompts,contoh}:{prompts:readonly string[];contoh?:string|readonly string[]}) {
  // Deliberately no input capture or storage: writing happens in the student's own book.
  const [done,setDone]=useState<number[]>([]);
  return <div className="space-y-3">
    <p className="text-sm text-bc-text-2">Kerjakan pada buku catatanmu. Tandai langkah yang sudah dilakukan.</p>
    {prompts.map((p,i)=><label key={i} className="bb-choice cursor-pointer">
      <input type="checkbox" checked={done.includes(i)} onChange={e=>setDone(d=>e.target.checked?[...d,i]:d.filter(n=>n!==i))}/><span className="whitespace-pre-line">{p}</span>
    </label>)}
    {contoh&&<details className="bb-disclosure"><summary>Contoh atau petunjuk</summary><p className="whitespace-pre-line text-sm">{Array.isArray(contoh)?contoh.join("\n"):contoh}</p></details>}
    <div className="space-y-2"><p role="status" className="bb-progress-head">{done.length} dari {prompts.length} langkah selesai.</p><BukuProgress value={done.length} total={prompts.length} label="Langkah selesai"/></div>
    <Button type="button" variant="secondary" onClick={()=>setDone([])}><RotateCcw size={16} aria-hidden="true"/> Atur ulang</Button>
  </div>;
}
export function AktivitasBukuMenengah({aktivitas:a}:{aktivitas:AktivitasMenengah}) {
  const siap=useSyncExternalStore(subscribeReady,clientReady,serverReady);
  if(a.jenis==="panduan")return null;
  return <Card as="section" variant="surface" aria-label="Aktivitas mandiri" aria-busy={!siap} className="bb-panel">
    <header className="bb-panel-head">
      <BukuIcon kategori={a.jenis==="susun"||a.jenis==="pilah"?"gim":a.jenis==="kamus"?"panduan":a.jenis==="refleksi"?"karya":"latihan"}/>
      <div><p className="bb-mini-label">Latihan mandiri · tanpa nilai guru</p><h2>{a.judul}</h2><p>{a.deskripsi}</p></div>
    </header>
    {!siap&&<p className="text-sm text-bc-text-2">Menyiapkan latihan…</p>}
    <fieldset data-aktivitas-ready={siap?"true":"false"} disabled={!siap} className="min-w-0 w-full border-0 p-0">
      {a.jenis==="kuis"?<Kuis questions={a.questions}/>:a.jenis==="susun"?<Susun rounds={a.rounds}/>:a.jenis==="pilah"?<Pilah kategori={a.kategori} kartu={a.kartu}/>:a.jenis==="latihan"?<CatatanMandiri prompts={[a.prompt]} contoh={a.contoh}/>:a.jenis==="refleksi"?<CatatanMandiri prompts={a.pertanyaan}/>:a.jenis==="kamus"?<ul className="space-y-2">{a.lema.map(l=><li key={l.kata}><details className="bb-disclosure"><summary>{l.kata}</summary><p>{l.makna}</p><p className="text-sm text-bc-text-2">Contoh: {l.contoh}</p></details></li>)}</ul>:null}
    </fieldset>
    {a.catatan&&<p className="text-sm text-bc-text-2">{a.catatan}</p>}
  </Card>;
}

