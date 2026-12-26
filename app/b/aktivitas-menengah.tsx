"use client";

import { useState, useSyncExternalStore } from "react";
import type { AktivitasMenengah, PertanyaanBuku, RondeSusun, KartuPilah } from "@/lib/buku/aktivitas-menengah";
import { benarUrutan, kartuAwal } from "@/lib/buku/aktivitas-logic";

// SSR can paint buttons before React attaches their handlers on a slow client.
// Match the server snapshot during hydration; enable only after the client commit.
const subscribeReady = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

const btn = "min-h-12 rounded-xl border border-bc-line px-4 py-3 text-left font-semibold break-words focus-visible:outline-2 focus-visible:outline-offset-2";
const action = "min-h-12 rounded-xl bg-bc-accent px-4 py-3 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50";
const neutral = "min-h-12 rounded-xl border border-bc-line bg-bc-surface-2 px-4 py-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50";

function Feedback({benar, penjelasan}:{benar:boolean;penjelasan:string}) {
  return <div role="status" className="space-y-1 rounded-xl border border-bc-line bg-bc-surface-2 p-4">
    <p className="font-bold">{benar ? "Tepat!" : "Belum tepat. Pelajari pembahasannya."}</p>
    <p className="text-sm text-bc-text-2">{penjelasan}</p>
  </div>;
}
function Selesai({jumlah,total,ulang}:{jumlah:number;total:number;ulang:()=>void}) {
  return <section className="space-y-3 rounded-xl border border-bc-line bg-bc-surface-2 p-4">
    <h3 className="text-lg font-bold">Latihan selesai</h3>
    <p>{jumlah} dari {total} jawaban tepat pada percobaan pertama.</p>
    <p className="text-sm text-bc-text-2">Hasil hanya untuk belajar mandiri, tidak disimpan atau dikirim sebagai nilai.</p>
    <button type="button" className={action} onClick={ulang}>Ulangi latihan</button>
  </section>;
}
function Kuis({questions}:{questions:readonly PertanyaanBuku[]}) {
  const [index,setIndex]=useState(0);
  const [choice,setChoice]=useState<number|null>(null);
  const [jumlah,setJumlah]=useState(0);
  if(index===questions.length) return <Selesai jumlah={jumlah} total={questions.length} ulang={()=>{setIndex(0);setChoice(null);setJumlah(0)}}/>;
  const q=questions[index];
  return <div className="space-y-4">
    <p className="text-sm text-bc-text-2">Soal {index+1} dari {questions.length}</p>
    {q.stimulus && <p className="whitespace-pre-line rounded-xl border border-bc-line bg-bc-surface-2 p-4 text-sm">{q.stimulus}</p>}
    <h3 className="whitespace-pre-line font-bold">{q.soal}</h3>
    <div className="grid gap-2">
      {q.pilihan.map((p,i)=><button key={i} type="button" aria-pressed={choice===i} disabled={choice!==null} className={btn+" "+(choice===i?"bg-bc-surface-2 ring-2 ring-bc-accent":"bg-bc-field")} onClick={()=>{setChoice(i);if(i===q.jawaban)setJumlah(s=>s+1)}}>{p}</button>)}
    </div>
    {choice!==null&&<><Feedback benar={choice===q.jawaban} penjelasan={q.penjelasan}/><button type="button" className={action} onClick={()=>{setIndex(i=>i+1);setChoice(null)}}>{index+1===questions.length?"Lihat hasil":"Soal berikutnya"}</button></>}
  </div>;
}
function Susun({rounds}:{rounds:readonly RondeSusun[]}) {
  const [index,setIndex]=useState(0);
  const [pilih,setPilih]=useState<number[]>([]);
  const [checked,setChecked]=useState(false);
  const [jumlah,setJumlah]=useState(0);
  if(index===rounds.length) return <Selesai jumlah={jumlah} total={rounds.length} ulang={()=>{setIndex(0);setPilih([]);setChecked(false);setJumlah(0)}}/>;
  const r=rounds[index], benar=benarUrutan(pilih,r.urutan);
  return <div className="space-y-3">
    <p className="text-sm text-bc-text-2">Ronde {index+1} dari {rounds.length}</p>
    <h3 className="font-bold">{r.soal}</h3>
    <p className="text-sm">Ketuk kartu sesuai urutan yang benar. Ketuk kartu yang sudah dipilih untuk membatalkan.</p>
    <ol aria-label="Urutan pilihan" className="min-h-16 space-y-2 rounded-xl border border-dashed border-bc-line p-3">
      {!pilih.length&&<li className="text-sm text-bc-text-2">Belum ada kartu terpilih.</li>}
      {pilih.map((n,i)=><li key={n}><button type="button" disabled={checked} onClick={()=>setPilih(p=>p.filter(x=>x!==n))} className={btn+" w-full bg-bc-surface-2"}>{i+1}. {r.kartu[n]}</button></li>)}
    </ol>
    <div className="grid gap-2">{kartuAwal(r.urutan).filter(n=>!pilih.includes(n)).map(n=><button type="button" className={btn+" bg-bc-field"} key={n} onClick={()=>setPilih(p=>p.includes(n)?p:[...p,n])}>{r.kartu[n]}</button>)}</div>
    {!checked?<button type="button" className={action} disabled={pilih.length!==r.kartu.length} onClick={()=>{setChecked(true);if(benar)setJumlah(n=>n+1)}}>Periksa susunan</button>:<>
      <Feedback benar={benar} penjelasan={r.penjelasan}/>
      {!benar&&<ol className="list-decimal space-y-1 pl-5 text-sm">{r.urutan.map(n=><li key={n}>{r.kartu[n]}</li>)}</ol>}
      <button type="button" className={action} onClick={()=>{setIndex(i=>i+1);setPilih([]);setChecked(false)}}>{index+1===rounds.length?"Lihat hasil":"Ronde berikutnya"}</button>
    </>}
  </div>;
}
function Pilah({kategori,kartu}:{kategori:readonly string[];kartu:readonly KartuPilah[]}) {
  const [index,setIndex]=useState(0),[choice,setChoice]=useState<number|null>(null),[jumlah,setJumlah]=useState(0);
  if(index===kartu.length)return <Selesai jumlah={jumlah} total={kartu.length} ulang={()=>{setIndex(0);setChoice(null);setJumlah(0)}}/>;
  const k=kartu[index];
  return <div className="space-y-3">
    <p className="text-sm text-bc-text-2">Kartu {index+1} dari {kartu.length}</p>
    <h3 className="font-bold">Pilih kategori yang sesuai</h3>
    <p className="rounded-xl border border-bc-line bg-bc-surface-2 p-4 text-lg font-semibold">{k.teks}</p>
    <div className="grid gap-2 sm:grid-cols-2">{kategori.map((t,i)=><button type="button" aria-pressed={choice===i} disabled={choice!==null} key={i} className={btn+" "+(choice===i?"bg-bc-surface-2 ring-2 ring-bc-accent":"bg-bc-field")} onClick={()=>{setChoice(i);if(i===k.kategori)setJumlah(n=>n+1)}}>{t}</button>)}</div>
    {choice!==null&&<><Feedback benar={choice===k.kategori} penjelasan={k.penjelasan}/><button className={action} type="button" onClick={()=>{setIndex(i=>i+1);setChoice(null)}}>{index+1===kartu.length?"Lihat hasil":"Kartu berikutnya"}</button></>}
  </div>;
}
function CatatanMandiri({prompts,contoh}:{prompts:readonly string[];contoh?:string|readonly string[]}) {
  // Deliberately no input capture or storage: writing happens in the student's own book.
  const [done,setDone]=useState<number[]>([]);
  return <div className="space-y-3">
    <p className="text-sm text-bc-text-2">Kerjakan pada buku catatanmu. Tandai langkah yang sudah dilakukan.</p>
    {prompts.map((p,i)=><label key={i} className="flex items-start gap-3 rounded-xl border border-bc-line bg-bc-surface-2 p-3">
      <input type="checkbox" checked={done.includes(i)} onChange={e=>setDone(d=>e.target.checked?[...d,i]:d.filter(n=>n!==i))} className="mt-1 h-5 w-5 shrink-0 accent-bc-accent focus-visible:outline-2"/><span className="whitespace-pre-line">{p}</span>
    </label>)}
    {contoh&&<details className="rounded-xl border border-bc-line p-3"><summary className="min-h-11 cursor-pointer font-semibold">Contoh atau petunjuk</summary><p className="whitespace-pre-line text-sm">{Array.isArray(contoh)?contoh.join("\n"):contoh}</p></details>}
    <p role="status" className="text-sm">{done.length} dari {prompts.length} langkah selesai.</p>
    <button type="button" className={neutral} onClick={()=>setDone([])}>Atur ulang</button>
  </div>;
}
export function AktivitasBukuMenengah({aktivitas:a}:{aktivitas:AktivitasMenengah}) {
  const siap=useSyncExternalStore(subscribeReady,clientReady,serverReady);
  if(a.jenis==="panduan")return null;
  return <section aria-label="Aktivitas mandiri" aria-busy={!siap} className="space-y-4 rounded-2xl border border-bc-line p-4">
    <p className="text-xs font-bold uppercase tracking-wider text-bc-accent-strong">Latihan mandiri · tanpa nilai guru</p>
    <h2 className="text-bc-h2 font-bold">{a.judul}</h2>
    <p className="text-sm text-bc-text-2">{a.deskripsi}</p>
    {!siap&&<p className="text-sm text-bc-text-2">Menyiapkan latihan…</p>}
    <fieldset data-aktivitas-ready={siap?"true":"false"} disabled={!siap} className="min-w-0 w-full border-0 p-0">
    {a.jenis==="kuis"?<Kuis questions={a.questions}/>:a.jenis==="susun"?<Susun rounds={a.rounds}/>:a.jenis==="pilah"?<Pilah kategori={a.kategori} kartu={a.kartu}/>:a.jenis==="latihan"?<CatatanMandiri prompts={[a.prompt]} contoh={a.contoh}/>:a.jenis==="refleksi"?<CatatanMandiri prompts={a.pertanyaan}/>:a.jenis==="kamus"?<ul className="space-y-2">{a.lema.map(l=><li key={l.kata}><details className="rounded-xl border border-bc-line p-3"><summary className="min-h-11 cursor-pointer font-semibold">{l.kata}</summary><p>{l.makna}</p><p className="text-sm text-bc-text-2">Contoh: {l.contoh}</p></details></li>)}</ul>:null}
    </fieldset>
    {a.catatan&&<p className="text-sm text-bc-text-2">{a.catatan}</p>}
  </section>;
}
