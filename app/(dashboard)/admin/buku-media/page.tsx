"use client";
import { useState,useEffect,useMemo,type FormEvent } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { KodeMediaAsli,EdisiOriginal,StatusOriginal,MimeOriginal } from "@/lib/buku/original-media-policy";
const endpoint="/api/admin/buku-media";
const LABEL:Record<StatusOriginal,string>={UPLOADING:"Unggahan belum tuntas",PENDING:"Menunggu tinjauan",VERIFIED:"Lulus tinjauan",PUBLISHED:"Tayang",RETIRED:"Diarsipkan",FAILED:"Unggahan gagal"};
const editionLabel:Record<EdisiOriginal,string>={U:"Umum",K:"Khusus (KK)",UK:"Kedua edisi (isi sama)"};
type Version={id:string;kode:string;edisi:EdisiOriginal;jenis:"audio"|"video";mime:MimeOriginal;sizeBytes:number;sha256:string;status:StatusOriginal;createdAt:string;
  reviewReference:string|null;canVerify:boolean;canPublish:boolean;canRetire:boolean;canPreview:boolean};
type Summary=Record<string,Partial<Record<StatusOriginal,number>>>;
async function checked<T>(response:Response):Promise<T>{
  const body=await response.json().catch(()=>({error:"Respons belum tersedia."}));
  if(!response.ok)throw new Error(body.error||"Permintaan belum selesai.");
  return body as T;
}
const field="block w-full min-h-11 rounded-lg border border-bc-line bg-bc-surface px-3 py-2 text-sm text-bc-text";
function mimeFor(file:File){
  return file.type==="audio/x-wav"?"audio/wav":file.type==="audio/x-m4a"?"audio/mp4":file.type;
}
export default function AdminOriginalBookMedia(){
  const [katalog,setKatalog]=useState<KodeMediaAsli[]>([]),[summary,setSummary]=useState<Summary>({}),[enabled,setEnabled]=useState(false),[loading,setLoading]=useState(true);
  const [filter,setFilter]=useState(""),[kode,setKode]=useState(""),[edisi,setEdisi]=useState<EdisiOriginal|"">(""),[versions,setVersions]=useState<Version[]>([]);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState(""),[preview,setPreview]=useState<string|null>(null),[review,setReview]=useState<string|null>(null);
  const [confirm,setConfirm]=useState(""),[confirmTarget,setConfirmTarget]=useState<string|null>(null);
  const item=katalog.find(x=>x.kode===kode);
  const filtered=useMemo(()=>katalog.filter(x=>[x.kode,x.judul,String(x.kelas)].join(" ").toLowerCase().includes(filter.toLowerCase())),[katalog,filter]);
  async function loadSummary(signal?:AbortSignal){
    const r=await checked<{enabled:boolean;katalog:KodeMediaAsli[];status:Summary}>(await fetch(endpoint,{cache:"no-store",signal}));
    setEnabled(r.enabled);setKatalog(r.katalog??[]);setSummary(r.status??{});
  }
  async function loadVersions(code:string,signal?:AbortSignal){
    const r=await checked<{versions:Version[]}>(await fetch(endpoint+"?kode="+encodeURIComponent(code),{cache:"no-store",signal}));
    if(!signal?.aborted)setVersions(r.versions??[]);
  }
  useEffect(()=>{
    const controller=new AbortController();
    loadSummary(controller.signal).catch(e=>{if(!controller.signal.aborted)setError(e.message)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});
    return ()=>controller.abort();
  },[]);
  useEffect(()=>{
    if(!kode||!enabled)return;
    const controller=new AbortController();
    loadVersions(kode,controller.signal).catch(e=>{if(!controller.signal.aborted)setError(e.message)});
    return ()=>controller.abort();
  },[kode,enabled]);
  async function refresh(){
    await loadSummary();
    if(kode)await loadVersions(kode);
  }
  async function upload(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(busy||!enabled||!item||!edisi)return;
    const form=e.currentTarget,file=new FormData(form).get("media");
    if(!(file instanceof File)||!file.size||file.size>32*1024*1024){setError("Pilih berkas maksimal 32 MiB.");return}
    const mime=mimeFor(file);
    if(!(item.jenis==="video"?mime==="video/mp4":["audio/mpeg","audio/mp4","audio/wav"].includes(mime))){
      setError("Format tidak sesuai jenis media cetak.");return
    }
    setError("");setMessage("");setBusy(true);
    try{
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer()))).map(x=>x.toString(16).padStart(2,"0")).join("");
      await checked(await fetch(endpoint+"?"+new URLSearchParams({kode,edisi}),{method:"POST",headers:{"Content-Type":mime,"X-Media-Bytes":String(file.size),"X-Media-Sha256":hash},body:file}));
      form.reset();setMessage("Versi baru tersimpan privat. Belum tayang; perlu peninjau lain.");await refresh();
    }catch(err){setError(err instanceof Error?err.message:"Unggahan belum berhasil.")}
    finally{setBusy(false)}
  }
  async function decision(version:Version,action:"verify"|"publish"|"retire",e?:FormEvent<HTMLFormElement>){
    e?.preventDefault();
    if(busy)return;
    const f=e?new FormData(e.currentTarget):null;
    if(action==="verify"&&(!f||preview!==version.id)){setError("Buka pratinjau versi ini, lalu lengkapi tinjauan.");return}
    if(action!=="verify"&&(confirm!=="KONFIRMASI"||confirmTarget!==version.id)){setError("Ketik KONFIRMASI.");return}
    setBusy(true);setError("");setMessage("");
    const body:Record<string,unknown>={id:version.id,sha256:version.sha256,action};
    if(action==="publish")body.expectedCurrentId=versions.find(v=>v.status==="PUBLISHED"&&v.edisi===version.edisi)?.id??null;
    if(f)Object.assign(body,{reviewReference:f.get("reviewReference"),matchChecked:f.has("match"),editionChecked:f.has("edition"),rightsChecked:f.has("rights"),privacyChecked:f.has("privacy"),playbackChecked:f.has("playback"),sharedChecked:f.has("shared")});
    try{
      await checked(await fetch(endpoint,{method:"PATCH",headers:{"Content-Type":"application/json",...(action!=="verify"?{"x-admin-confirm":confirm}:{})},body:JSON.stringify(body)}));
      setReview(null);setConfirm("");setConfirmTarget(null);setMessage(action==="verify"?"Versi telah ditinjau. Menunggu keputusan founder.":action==="publish"?"Versi ini sekarang tayang untuk edisi yang dipilih.":"Publikasi dihentikan. Pendamping tetap tersedia.");
      await refresh();
    }catch(err){setError(err instanceof Error?err.message:"Aksi belum berhasil.")}
    finally{setBusy(false)}
  }
  const flags=[["match","Isi cocok dengan QR dan aktivitas cetak ini."],["edition","Naskah, judul, dan edisi tepat."],["rights","Hak publikasi dan penggunaan media sudah diperiksa."],["privacy","Tidak memuat data murid, identitas pribadi atau rekaman tanpa izin."],["playback","Sudah diputar penuh, suara/gambar jelas dan sesuai pembelajaran."]];
  return <main className="mx-auto max-w-4xl space-y-4 text-bc-text">
    <header className="space-y-1"><p className="text-sm font-semibold text-bc-accent-strong">Konten &amp; Buku</p><h1 className="text-bc-h1 font-semibold">Media asli buku</h1>
      <p className="text-sm text-bc-text-2">Satu kode QR, versi media yang tepat. Unggah secara privat, tinjau dengan akun admin lain, lalu founder memutuskan tayang. Hak guru dan file buku cetak tetap terpisah.</p></header>
    {loading&&<p role="status">Memuat katalog…</p>}
    {!loading&&!enabled&&<Card variant="surface" className="p-4 space-y-2"><h2 className="font-semibold">Penyimpanan belum diaktifkan</h2><p className="text-sm">Katalog dapat diperiksa. Unggah, pratinjau dan tayangkan menunggu infrastruktur privat yang aman. Pendamping yang sudah ada tetap jalan.</p></Card>}
    {error&&<p role="alert" className="rounded-lg border border-bc-line p-3 text-bc-danger">{error}</p>}
    {message&&<p role="status" className="rounded-lg border border-bc-line p-3">{message}</p>}
    <Card variant="surface" className="space-y-3 p-4">
      <h2 className="text-bc-h2 font-semibold">Cari media menurut kode cetak</h2><p className="text-xs text-bc-text-2">{katalog.length} kode media pada indeks SD–SMA. Kode bukan bukti media sudah tayang.</p>
      <label htmlFor="media-filter" className="block text-sm">Cari kelas, judul, atau kode</label><input id="media-filter" className={field} value={filter} onChange={e=>setFilter(e.target.value)} disabled={busy}/>
      <label htmlFor="media-kode" className="block text-sm">Kode QR</label><select id="media-kode" className={field} value={kode} disabled={busy} onChange={e=>{setVersions([]);setReview(null);setPreview(null);setConfirm("");setConfirmTarget(null);setEdisi("");setKode(e.target.value);setError("");setMessage("")}}>
        <option value="">Pilih kode</option>{filtered.map(x=><option key={x.kode} value={x.kode}>{x.kode} · Kelas {x.kelas} · {x.judul} ({summary[x.kode]?.PUBLISHED??0} versi tayang)</option>)}</select>
      {item&&<p className="break-words text-sm">{item.judul} · Kelas {item.kelas} · {item.jenis==="audio"?"Audio":"Video"}</p>}
      {item?.kode==="BC-SMP7-FANTASI-MODEL"&&<p className="text-sm">Naskah Umum dan KK berbeda; unggah dua versi secara terpisah.</p>}
      {item&&<form onSubmit={upload} className="space-y-3 border-t border-bc-line pt-3">
        <label htmlFor="media-edisi" className="block text-sm">Edisi versi baru</label>
        <select id="media-edisi" className={field} value={edisi} disabled={busy||!enabled} required onChange={e=>setEdisi(e.target.value as EdisiOriginal|"")}><option value="">Pilih edisi</option>{item.slots.map(s=><option key={s} value={s}>{editionLabel[s]}</option>)}</select>
        <label htmlFor="media-file" className="block text-sm">Berkas media asli (≤32 MiB)</label>
        <input id="media-file" className={field} type="file" name="media" accept={item.jenis==="video"?"video/mp4":"audio/mpeg,audio/mp4,audio/wav,audio/x-wav,audio/x-m4a"} required disabled={busy||!enabled}/>
        <Button type="submit" variant="primary" disabled={busy||!enabled||!edisi}>{busy?"Memproses…":"Simpan versi privat"}</Button>
      </form>}
    </Card>
    {item&&<Card variant="surface" className="space-y-3 p-4">
      <h2 className="text-bc-h2 font-semibold">Riwayat versi</h2>
      {!versions.length&&<p className="text-sm text-bc-text-2">Belum ada versi tercatat.</p>}
      {versions.map(v=><article className="space-y-3 rounded-xl border border-bc-line p-3" key={v.id}>
        <div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{editionLabel[v.edisi]}</p><span className="rounded-lg bg-bc-surface-2 px-2 py-1 text-xs font-semibold">{LABEL[v.status]}</span></div>
        <p className="text-xs text-bc-text-2">{(v.sizeBytes/1024/1024).toFixed(2)} MiB · {new Date(v.createdAt).toLocaleString("id-ID")} · SHA-256 <code className="break-all">{v.sha256}</code></p>
        {v.reviewReference&&<p className="text-xs">Referensi tinjauan: {v.reviewReference}</p>}
        {v.canPreview&&<Button type="button" variant="secondary" disabled={busy} onClick={()=>{setPreview(preview===v.id?null:v.id);setReview(null)}}>{preview===v.id?"Tutup pratinjau":"Pratinjau privat"}</Button>}
        {preview===v.id&&(v.jenis==="video"?<video className="w-full rounded-lg" src={endpoint+"/"+v.id+"/preview"} controls controlsList="nodownload" playsInline preload="metadata" />:<audio className="w-full" src={endpoint+"/"+v.id+"/preview"} controls controlsList="nodownload" preload="metadata" />)}
        {v.canVerify&&preview===v.id&&review!==v.id&&<Button type="button" variant="secondary" disabled={busy} onClick={()=>setReview(v.id)}>Buka tinjauan</Button>}
        {review===v.id&&preview===v.id&&v.canVerify&&<form className="space-y-3" onSubmit={e=>decision(v,"verify",e)}>
          <label className="block text-sm" htmlFor={"media-review-"+v.id}>Referensi internal peninjauan (bukan data pribadi)</label>
          <input className={field} id={"media-review-"+v.id} name="reviewReference" pattern="[A-Za-z0-9_-]{6,80}" minLength={6} maxLength={80} required/>
          {flags.map(([k,label])=><label key={k} className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" required name={k}/>{label}</label>)}
          {v.edisi==="UK"&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" name="shared" required/>Isi dan pembacaan identik pada kedua edisi buku final.</label>}
          <Button type="submit" variant="primary" disabled={busy}>Simpan hasil tinjauan</Button>
        </form>}
        {(v.canPublish||v.canRetire)&&<div className="space-y-2 border-t border-bc-line pt-3">
          <p className="text-sm">{v.canPublish?"Tayangkan versi ini, menggantikan versi tayang edisi yang sama.":"Hentikan tayangan versi ini, tanpa menghapus berkas."}</p>
          <label className="text-xs" htmlFor={"media-confirm-"+v.id}>Ketik KONFIRMASI</label><input className={field} id={"media-confirm-"+v.id} value={confirmTarget===v.id?confirm:""} onChange={e=>{setConfirmTarget(v.id);setConfirm(e.target.value)}} disabled={busy}/>
          <Button variant="primary" type="button" disabled={busy||confirm!=="KONFIRMASI"||confirmTarget!==v.id} onClick={()=>decision(v,v.canPublish?"publish":"retire")}>{v.canPublish?"Tayangkan versi":"Hentikan tayangan"}</Button>
        </div>}
      </article>)}
      <p className="text-xs text-bc-text-2">Riwayat tidak dihapus otomatis. Jika unggahan terputus, jangan menimpa berkas; laporkan versi belum tuntas untuk rekonsiliasi infrastruktur.</p>
    </Card>}
  </main>
}
