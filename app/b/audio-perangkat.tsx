"use client";

import { suaraIndonesiaLokal,pecahNaskahPerangkat } from "@/lib/buku/audio-perangkat-logic";
import type { NaskahEdisi } from "@/lib/buku/audio-naskah";
import { useEffect,useRef,useState } from "react";
import { Play, Pause, Square, Volume2, Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { BukuPanelHeader } from "./buku-ui";
type Edisi="U"|"K";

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
  return <Card as="section" variant="surface" aria-label="Simakan suara perangkat" className="bb-panel">
    <BukuPanelHeader kategori="audio" title="Simakan dengan suara perangkat" detail="Simakan rekaan sebagai latihan pendamping, bukan naskah atau rekaman asli buku."/>
    <p className="text-sm text-bc-text-2">Pilih versi latihan. Rekaman sesuai kode cetak masih perlu disiapkan secara terpisah. Hanya suara Bahasa Indonesia lokal pada perangkat yang digunakan; tidak dikirim ke layanan suara daring.</p>
    <div className="bb-audio-control">
      <div className="bb-field"><label htmlFor="edisi-audio">Edisi buku</label>
        <Select id="edisi-audio" value={edisi} onChange={e=>{stop();setEdisi(e.target.value==="K"?"K":"U")}}>
          {naskah.U&&<option value="U">Umum</option>}{naskah.K&&<option value="K">Khusus (KK)</option>}
        </Select>
      </div>
      {!voice&&<div role="status" className="bb-status bb-status--pending"><Info size={18} aria-hidden="true"/><p>Suara Indonesia lokal tidak tersedia di browser ini. Guru atau orang dewasa dapat membacakan naskah buku sesuai petunjuk; rekaman asli belum terverifikasi.</p></div>}
      {voice&&<>
        <p className="bb-eyebrow"><Volume2 size={15} aria-hidden="true"/> Suara Indonesia lokal</p>
        <div className="bb-audio-actions">
          {status==="putar"?<Button type="button" variant="secondary" size="lg" onClick={()=>{window.speechSynthesis.pause();setStatus("jeda")}}><Pause size={17} aria-hidden="true"/> Jeda</Button>:status==="jeda"?<Button type="button" variant="primary" size="lg" onClick={()=>{window.speechSynthesis.resume();setStatus("putar")}}><Play size={17} aria-hidden="true"/> Lanjutkan</Button>:<Button type="button" variant="primary" size="lg" onClick={mulai}><Play size={17} aria-hidden="true"/> Bacakan</Button>}
          {(status==="putar"||status==="jeda")&&<Button type="button" variant="secondary" size="lg" onClick={stop}><Square size={16} aria-hidden="true"/> Berhenti</Button>}
        </div>
      </>}
      {status==="selesai"&&<p role="status" className="text-sm font-bold text-bc-success">Simakan selesai.</p>}
      {status==="gagal"&&<div role="status" className="bb-status bb-status--pending"><Info size={18} aria-hidden="true"/><p>Suara perangkat gagal diputar. Coba kembali atau gunakan pembacaan langsung.</p></div>}
    </div>
  </Card>;
}
