"use client";

import { suaraIndonesiaLokal,pecahNaskahPerangkat } from "@/lib/buku/audio-perangkat-logic";
import type { NaskahEdisi } from "@/lib/buku/audio-naskah";
import { useEffect,useRef,useState } from "react";
type Edisi="U"|"K";
const action="min-h-12 rounded-xl bg-bc-accent px-4 py-3 font-semibold text-white focus-visible:outline-2 disabled:opacity-50";
const neutral="min-h-12 rounded-xl border border-bc-line bg-bc-surface-2 px-4 py-3 font-semibold focus-visible:outline-2 disabled:opacity-50";

export function AudioPerangkat({naskah}:{naskah:NaskahEdisi}){
  const [edisi,setEdisi]=useState<Edisi>(naskah.U?"U":"K");
  const [voice,setVoice]=useState<SpeechSynthesisVoice|null>(null);
  const [status,setStatus]=useState<"siap"|"putar"|"jeda"|"selesai"|"gagal">("siap");
  const seq=useRef(0);
  const utterance=useRef<SpeechSynthesisUtterance|null>(null);
  useEffect(()=>{
    if(!("speechSynthesis" in window))return;
    const pilih=()=>setVoice(suaraIndonesiaLokal(window.speechSynthesis.getVoices()));
    pilih();
    window.speechSynthesis.addEventListener("voiceschanged",pilih);
    return()=>{seq.current++;window.speechSynthesis.cancel();window.speechSynthesis.removeEventListener("voiceschanged",pilih)}
  },[]);
  const stop=()=>{
    seq.current++;
    if("speechSynthesis" in window)window.speechSynthesis.cancel();
    utterance.current=null;setStatus("siap");
  };
  const mulai=()=>{
    if(!voice||!suaraIndonesiaLokal([voice])||!("speechSynthesis" in window))return;
    stop();
    // cancel() clears queued utterances but does not clear the global pause
    // state (Web Speech). Resume only on this explicit fresh Bacakan action,
    // after canceling old edition chunks, never on stop or navigation.
    try {
      if(window.speechSynthesis.paused)window.speechSynthesis.resume();
    } catch {setStatus("gagal");return}
    const id=seq.current;
    const teks=naskah[edisi];
    if(!teks){setStatus("gagal");return}
    const chunks=pecahNaskahPerangkat(teks);
    const next=(i:number)=>{
      if(seq.current!==id)return;
      if(i>=chunks.length){setStatus("selesai");utterance.current=null;return}
      const u=new SpeechSynthesisUtterance(chunks[i]);
      u.voice=voice;u.lang=voice.lang;u.rate=0.91;
      u.onend=()=>next(i+1);
      u.onerror=()=>{if(seq.current===id){setStatus("gagal");utterance.current=null}};
      utterance.current=u;
      try {window.speechSynthesis.speak(u)} catch {if(seq.current===id){setStatus("gagal");utterance.current=null}}
    };
    setStatus("putar");next(0);
  };
  return <section aria-label="Simakan suara perangkat" className="space-y-3 rounded-xl border border-bc-line p-4">
    <h2 className="text-bc-h2 font-bold">Simakan dengan suara perangkat</h2>
    <p className="text-sm text-bc-text-2">Simakan rekaan sebagai latihan pendamping, bukan naskah atau rekaman asli buku. Pilih versi latihan. Rekaman sesuai kode cetak masih perlu disiapkan secara terpisah. Hanya suara Bahasa Indonesia lokal pada perangkat yang digunakan; tidak dikirim ke layanan suara daring.</p>
    <label className="block font-semibold" htmlFor="edisi-audio">Edisi buku</label>
    <select id="edisi-audio" value={edisi} onChange={e=>{stop();setEdisi(e.target.value==="K"?"K":"U")}} className="min-h-12 w-full rounded-xl border border-bc-line bg-bc-field px-3">
      {naskah.U&&<option value="U">Umum</option>}{naskah.K&&<option value="K">Khusus (KK)</option>}
    </select>
    {!voice&&<p role="status" className="rounded-xl bg-bc-surface-2 p-3 text-sm">Suara Indonesia lokal tidak tersedia di browser ini. Guru atau orang dewasa dapat membacakan naskah buku sesuai petunjuk; rekaman asli belum terverifikasi.</p>}
    {voice&&<div className="flex flex-wrap gap-2">
      {status==="putar"?<button type="button" className={neutral} onClick={()=>{window.speechSynthesis.pause();setStatus("jeda")}}>Jeda</button>:status==="jeda"?<button type="button" className={action} onClick={()=>{window.speechSynthesis.resume();setStatus("putar")}}>Lanjutkan</button>:<button type="button" className={action} onClick={mulai}>Bacakan</button>}
      {(status==="putar"||status==="jeda")&&<button type="button" className={neutral} onClick={stop}>Berhenti</button>}
    </div>}
    {status==="selesai"&&<p role="status">Simakan selesai.</p>}
    {status==="gagal"&&<p role="status">Suara perangkat gagal diputar. Coba kembali atau gunakan pembacaan langsung.</p>}
  </section>;
}
