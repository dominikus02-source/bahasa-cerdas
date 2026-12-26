"use client";
import { useState,useEffect,useMemo,useRef,type FormEvent } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BookOpen, ShieldCheck, UploadCloud, Film, Headphones, Search, RefreshCw, CheckCircle2, LockKeyhole, Clock3, Layers3 } from "lucide-react";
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
const field="block w-full min-w-0 min-h-11 rounded-xl border border-bc-line bg-bc-surface px-3 py-2 text-sm text-bc-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bc-focus disabled:opacity-60";
const badge:Record<StatusOriginal,string>={UPLOADING:"bg-bc-warning-soft text-bc-warning-strong",PENDING:"bg-bc-warning-soft text-bc-warning-strong",VERIFIED:"bg-bc-info-soft text-bc-info",PUBLISHED:"bg-bc-success-soft text-bc-success",RETIRED:"bg-bc-surface-2 text-bc-text-2",FAILED:"bg-bc-danger-soft text-bc-danger"};
const formatCount=(n:number)=>n.toLocaleString("id-ID");
function mimeFor(file:File){
  return file.type==="audio/x-wav"?"audio/wav":file.type==="audio/x-m4a"?"audio/mp4":file.type;
}
export default function AdminOriginalBookMedia(){
  const [katalog,setKatalog]=useState<KodeMediaAsli[]>([]),[summary,setSummary]=useState<Summary>({}),[enabled,setEnabled]=useState(false),[loading,setLoading]=useState(true);
  const [filter,setFilter]=useState(""),[kode,setKode]=useState(""),[edisi,setEdisi]=useState<EdisiOriginal|"">(""),[versions,setVersions]=useState<Version[]>([]);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState(""),[preview,setPreview]=useState<string|null>(null),[review,setReview]=useState<string|null>(null);
  const [confirm,setConfirm]=useState(""),[confirmTarget,setConfirmTarget]=useState<string|null>(null);
  const [kind,setKind]=useState<"all"|"audio"|"video">("all"),[grade,setGrade]=useState("all"),[statusFilter,setStatusFilter]=useState("all");
  const [versionsLoading,setVersionsLoading]=useState(false),[summaryKnown,setSummaryKnown]=useState(false),[catalogKnown,setCatalogKnown]=useState(false),[versionsError,setVersionsError]=useState(false);
  const [refreshing,setRefreshing]=useState(false);
  const mutationLock=useRef(false),selectedCode=useRef(""),versionSeq=useRef(0),summarySeq=useRef(0);
  const item=katalog.find(x=>x.kode===kode);
  const filtered=useMemo(()=>katalog.filter(x=>
    [x.kode,x.judul,"kelas "+x.kelas].join(" ").toLowerCase().includes(filter.trim().toLowerCase())&&
    (kind==="all"||x.jenis===kind)&&(grade==="all"||String(x.kelas)===grade)&&
    (statusFilter==="all"||(summaryKnown&&(statusFilter==="unpublished"?!(summary[x.kode]?.PUBLISHED):Boolean(summary[x.kode]?.[statusFilter as StatusOriginal]))))
  ),[katalog,filter,kind,grade,statusFilter,summary,summaryKnown]);
  const choices=item&&!filtered.some(x=>x.kode===item.kode)?[item,...filtered]:filtered;
  const codeCount=Object.values(summary).filter(s=>Boolean(s.PUBLISHED)).length;
  const sumVersions=(status:StatusOriginal)=>Object.values(summary).reduce((n,s)=>n+(s[status]??0),0);
  async function loadSummary(signal?:AbortSignal){
    const request=++summarySeq.current;
    const r=await checked<{enabled:boolean;katalog:KodeMediaAsli[];status:Summary}>(await fetch(endpoint,{cache:"no-store",signal}));
    if(!signal?.aborted&&request===summarySeq.current){setEnabled(r.enabled);setCatalogKnown(true);setSummaryKnown(r.enabled);if(!r.enabled)setStatusFilter("all");setKatalog(r.katalog??[]);setSummary(r.status??{});if(!r.enabled)setVersions([]);}
    return r.enabled;

  }
  async function loadVersions(code:string,signal?:AbortSignal){
    const request=++versionSeq.current;
    setVersionsLoading(true);setVersionsError(false);
    try{
      const r=await checked<{enabled?:boolean;versions:Version[]}>(await fetch(endpoint+"?kode="+encodeURIComponent(code),{cache:"no-store",signal}));
      if(!signal?.aborted&&request===versionSeq.current&&selectedCode.current===code){setVersions(r.versions??[]);if(r.enabled===false){setEnabled(false);setSummaryKnown(false);}}
    }catch(e){if(!signal?.aborted&&request===versionSeq.current){setVersions([]);setVersionsError(true);setError(e instanceof Error?e.message:"Riwayat belum dapat diperiksa.");}}finally{if(!signal?.aborted&&request===versionSeq.current)setVersionsLoading(false);}
  }
  useEffect(()=>{
    const controller=new AbortController();
    loadSummary(controller.signal).catch(e=>{if(!controller.signal.aborted)setError(e.message)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});
    return ()=>controller.abort();
  },[]);
  useEffect(()=>{
    if(!kode||!enabled){setVersionsLoading(false);setVersionsError(false);return;}
    const controller=new AbortController();
    loadVersions(kode,controller.signal).catch(e=>{if(!controller.signal.aborted)setError(e.message)});
    return ()=>controller.abort();
  },[kode,enabled]);
  async function refresh(){
    try{
      const available=await loadSummary();
      if(available&&selectedCode.current)await loadVersions(selectedCode.current);
    }catch(e){setSummaryKnown(false);setStatusFilter("all");setVersions([]);setVersionsError(true);throw e;}
  }
  async function reload(){
    if(mutationLock.current||refreshing)return;
    setRefreshing(true);setError("");setConfirm("");setConfirmTarget(null);setReview(null);setPreview(null);
    try{await refresh();}catch(e){setSummaryKnown(false);setError(e instanceof Error?e.message:"Katalog belum dapat dimuat.");}
    finally{setRefreshing(false);setLoading(false);}
  }
  async function upload(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(mutationLock.current||refreshing||versionsLoading||versionsError||!enabled||!item||!edisi)return;
    const form=e.currentTarget,file=new FormData(form).get("media");
    if(!(file instanceof File)||!file.size||file.size>32*1024*1024){setError("Pilih berkas maksimal 32 MiB.");return}
    const mime=mimeFor(file);
    if(!(item.jenis==="video"?mime==="video/mp4":["audio/mpeg","audio/mp4","audio/wav"].includes(mime))){
      setError("Format tidak sesuai jenis media cetak.");return
    }
    mutationLock.current=true;setError("");setMessage("");setBusy(true);
    try{
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer()))).map(x=>x.toString(16).padStart(2,"0")).join("");
      await checked(await fetch(endpoint+"?"+new URLSearchParams({kode,edisi}),{method:"POST",headers:{"Content-Type":mime,"X-Media-Bytes":String(file.size),"X-Media-Sha256":hash},body:file}));
      form.reset();setMessage("Versi baru tersimpan privat. Belum tayang; perlu peninjau lain.");await refresh();
    }catch(err){setError(err instanceof Error?err.message:"Unggahan belum berhasil.")}
    finally{mutationLock.current=false;setBusy(false)}
  }
  async function decision(version:Version,action:"verify"|"publish"|"retire",e?:FormEvent<HTMLFormElement>){
    e?.preventDefault();
    if(mutationLock.current||refreshing||versionsLoading||versionsError||!enabled)return;
    const f=e?new FormData(e.currentTarget):null;
    if(action==="verify"&&(!f||preview!==version.id)){setError("Buka pratinjau versi ini, lalu lengkapi tinjauan.");return}
    if(action!=="verify"&&(confirm!=="KONFIRMASI"||confirmTarget!==version.id)){setError("Ketik KONFIRMASI.");return}
    mutationLock.current=true;setBusy(true);setError("");setMessage("");
    const body:Record<string,unknown>={id:version.id,sha256:version.sha256,action};
    if(action==="publish")body.expectedCurrentId=versions.find(v=>v.status==="PUBLISHED"&&v.edisi===version.edisi)?.id??null;
    if(f)Object.assign(body,{reviewReference:f.get("reviewReference"),matchChecked:f.has("match"),editionChecked:f.has("edition"),rightsChecked:f.has("rights"),privacyChecked:f.has("privacy"),playbackChecked:f.has("playback"),sharedChecked:f.has("shared")});
    try{
      await checked(await fetch(endpoint,{method:"PATCH",headers:{"Content-Type":"application/json",...(action!=="verify"?{"x-admin-confirm":confirm}:{})},body:JSON.stringify(body)}));
      setReview(null);setPreview(null);setConfirm("");setConfirmTarget(null);setMessage(action==="verify"?"Versi telah ditinjau. Menunggu keputusan founder.":action==="publish"?"Versi ini sekarang tayang untuk edisi yang dipilih.":"Publikasi dihentikan. Pendamping tetap tersedia.");
      await refresh();
    }catch(err){setError(err instanceof Error?err.message:"Aksi belum berhasil.")}
    finally{mutationLock.current=false;setBusy(false)}
  }
  const flags=[["match","Isi cocok dengan QR dan aktivitas cetak ini."],["edition","Naskah, judul, dan edisi tepat."],["rights","Hak publikasi dan penggunaan media sudah diperiksa."],["privacy","Tidak memuat data murid, identitas pribadi atau rekaman tanpa izin."],["playback","Sudah diputar penuh, suara/gambar jelas dan sesuai pembelajaran."]];
  const disabled=busy||refreshing||versionsLoading;
  return <main className="mx-auto w-full min-w-0 max-w-6xl space-y-4 text-bc-text" aria-busy={loading||refreshing||busy}>
    <header className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#10193c] via-[#23377d] to-[#633de1] p-5 text-white sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/90"><BookOpen size={18} aria-hidden="true"/>Konten &amp; Buku</p>
        <span className="flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-semibold"><LockKeyhole size={14} aria-hidden="true"/>Media privat</span>
      </div>
      <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">Media asli buku</h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/90">Kelola audio dan video sesuai QR maupun edisi cetak, dari unggahan privat sampai tayang untuk pengguna yang berhak.</p>
      <ol className="mt-5 grid grid-cols-3 gap-2" aria-label="Alur publikasi">
        {[["01","Unggah",UploadCloud],["02","Tinjau",ShieldCheck],["03","Tayang",CheckCircle2]].map(([n,label,Icon])=>{
          const StepIcon=Icon as typeof UploadCloud;return <li key={String(n)} className="min-w-0 rounded-xl border border-white/20 bg-white/10 p-2 sm:p-3">
            <StepIcon size={17} aria-hidden="true"/><p className="mt-2 break-words text-xs font-bold sm:text-sm">{String(label)}</p><span className="sr-only">Langkah {String(n)}</span>
          </li>;
        })}
      </ol>
    </header>
    <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4" aria-label="Ringkasan katalog">
      {[
        {label:"Kode terdaftar",value:!catalogKnown?"—":formatCount(katalog.length),hint:"Kode QR, bukan rekaman",Icon:BookOpen},
        {label:"Kode dengan media tayang",value:summaryKnown?formatCount(codeCount):"—",hint:"Minimal satu edisi",Icon:CheckCircle2},
        {label:"Perlu tinjauan",value:summaryKnown?formatCount(sumVersions("PENDING")):"—",hint:"Versi privat",Icon:Clock3},
        {label:"Siap keputusan founder",value:summaryKnown?formatCount(sumVersions("VERIFIED")):"—",hint:"Versi lulus tinjauan",Icon:ShieldCheck},
      ].map(({label,value,hint,Icon})=><Card key={label} variant="flat" pad={false} className="min-w-0 space-y-2 p-3 sm:p-4">
        <Icon className="text-bc-accent-strong" size={18} aria-hidden="true"/>
        <p className="break-words text-xs font-semibold text-bc-text-2">{label}</p><p className="text-2xl font-bold tabular-nums tracking-tight">{value}</p>
        <p className="break-words text-xs leading-snug text-bc-text-2">{hint}</p>
      </Card>)}
    </div>
    {loading&&<p role="status" className="text-sm text-bc-text-2">Memuat katalog…</p>}
    {!loading&&catalogKnown&&!enabled&&<Card variant="flat" pad={false} className="flex gap-3 border-bc-warning p-4"><LockKeyhole size={22} aria-hidden="true" className="mt-1 shrink-0 text-bc-warning-strong"/><div className="min-w-0 space-y-1"><h2 className="font-bold">Penyimpanan belum diaktifkan</h2><p className="text-sm leading-relaxed text-bc-text-2">Katalog dapat diperiksa. Unggah, pratinjau, dan tayangkan menunggu infrastruktur privat yang aman. Pendamping yang sudah ada tetap tersedia. Ringkasan versi belum diketahui.</p></div></Card>}
    {error&&<p role="alert" className="rounded-xl border border-bc-danger bg-bc-danger-soft p-3 text-sm text-bc-danger">{error}</p>}
    {message&&<p role="status" className="rounded-xl border border-bc-line bg-bc-success-soft p-3 text-sm text-bc-success">{message}</p>}
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] xl:items-start">
      <Card variant="surface" pad={false} className="min-w-0 space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0"><p className="text-xs font-bold text-bc-accent-strong">01 · KATALOG</p><h2 className="mt-1 text-bc-h2 font-bold">Pilih kode cetak</h2></div>
          <Button variant="secondary" type="button" disabled={disabled||loading} onClick={reload}><RefreshCw size={15} aria-hidden="true"/>Segarkan</Button>
        </div>
        <div className="space-y-1"><label htmlFor="media-filter" className="block text-sm font-semibold">Cari kelas, judul atau kode</label>
          <div className="relative"><Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 text-bc-text-2"/><input id="media-filter" type="search" className={field+" pl-10"} placeholder="Contoh: Fantasi" value={filter} onChange={e=>setFilter(e.target.value)} disabled={disabled}/></div>
        </div>
        <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
          <label className="space-y-1 text-sm font-semibold">Kelas<select className={field} value={grade} onChange={e=>setGrade(e.target.value)} disabled={disabled}><option value="all">Semua kelas</option>{Array.from({length:12},(_,i)=>i+1).map(g=><option key={g} value={g}>Kelas {g}</option>)}</select></label>
          <label className="space-y-1 text-sm font-semibold">Jenis media<select className={field} value={kind} onChange={e=>setKind(e.target.value as typeof kind)} disabled={disabled}><option value="all">Semua jenis</option><option value="audio">Audio</option><option value="video">Video</option></select></label>
          <label className="space-y-1 text-sm font-semibold min-[360px]:col-span-2">Status versi<select className={field} value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} disabled={disabled||!summaryKnown}><option value="all">Semua status</option><option value="PUBLISHED">Memiliki versi tayang</option><option value="PENDING">Menunggu tinjauan</option><option value="VERIFIED">Lulus tinjauan</option><option value="unpublished">Belum punya versi tayang</option></select></label>
        </div>
        <div className="space-y-1">
          <label htmlFor="media-kode" className="block text-sm font-semibold">Kode QR <span className="font-normal text-bc-text-2">· {filtered.length} hasil</span></label>
          <select id="media-kode" className={field} value={kode} disabled={busy||refreshing||loading} onChange={e=>{selectedCode.current=e.target.value;++versionSeq.current;setVersions([]);setVersionsError(false);setReview(null);setPreview(null);setConfirm("");setConfirmTarget(null);setEdisi("");setKode(e.target.value);setError("");setMessage("")}}>
            <option value="">Pilih kode</option>{choices.map(x=><option key={x.kode} value={x.kode}>{x.kode} · Kelas {x.kelas} · {x.judul}{summaryKnown?" ("+(summary[x.kode]?.PUBLISHED??0)+" versi tayang)":""}</option>)}</select>
          {!filtered.length&&<p className="text-xs text-bc-text-2">Tidak ada kode sesuai filter. Coba kata kunci atau pilihan lain.</p>}
          {item&&!filtered.some(x=>x.kode===kode)&&<p className="text-xs text-bc-text-2">Kode terpilih di luar filter, tetap ditampilkan.</p>}
        </div>
        {item&&<div className="flex min-w-0 gap-3 rounded-xl border border-bc-line bg-bc-surface-2 p-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-bc-violet-soft text-bc-violet">{item.jenis==="audio"?<Headphones size={19} aria-hidden="true"/>:<Film size={19} aria-hidden="true"/>}</span>
          <div className="min-w-0"><p className="break-all text-xs font-semibold text-bc-text-2">{item.kode}</p><h3 className="mt-1 break-words font-bold">{item.judul}</h3><p className="mt-1 text-xs text-bc-text-2">Kelas {item.kelas} · {item.jenis==="audio"?"Audio":"Video"} · {item.bagian}</p></div>
        </div>}
        {item?.kode==="BC-SMP7-FANTASI-MODEL"&&<p className="rounded-xl bg-bc-warning-soft p-3 text-sm text-bc-warning-strong">Naskah Umum dan KK berbeda; unggah dua versi secara terpisah.</p>}
        {item&&<form key={kode} onSubmit={upload} className="space-y-3 border-t border-bc-line pt-4">
          <div><p className="text-xs font-bold text-bc-accent-strong">02 · UNGGAH PRIVAT</p><h3 className="mt-1 font-bold">Versi baru</h3></div>
          <label htmlFor="media-edisi" className="block text-sm font-semibold">Edisi buku yang sesuai</label>
          <select id="media-edisi" className={field} value={edisi} disabled={disabled||!enabled} required onChange={e=>setEdisi(e.target.value as EdisiOriginal|"")}><option value="">Pilih edisi</option>{item.slots.map(s=><option key={s} value={s}>{editionLabel[s]}</option>)}</select>
          <label htmlFor="media-file" className="block text-sm font-semibold">Berkas media asli</label>
          <input id="media-file" className={field+" file:mr-2 file:rounded-lg file:border-0 file:bg-bc-surface-2 file:px-2 file:py-1 file:font-semibold file:text-bc-text"} type="file" name="media" accept={item.jenis==="video"?"video/mp4":"audio/mpeg,audio/mp4,audio/wav,audio/x-wav,audio/x-m4a"} required disabled={disabled||!enabled}/>
          <p className="text-xs leading-relaxed text-bc-text-2">{item.jenis==="video"?"MP4":"MP3, M4A, atau WAV"} · Maksimal 32 MiB. Checksum diperiksa otomatis; berkas tidak langsung tayang.</p>
          <Button block type="submit" variant="primary" disabled={disabled||versionsError||!enabled||!edisi}><UploadCloud size={17} aria-hidden="true"/>{busy?"Memproses…":"Simpan versi privat"}</Button>
        </form>}
      </Card>
      <Card variant="surface" pad={false} className="min-w-0 space-y-4 p-4 sm:p-5">
        <div><p className="text-xs font-bold text-bc-accent-strong">03 · TINJAU &amp; TAYANG</p><h2 className="mt-1 text-bc-h2 font-bold">Riwayat versi</h2><p className="mt-1 text-sm text-bc-text-2">Peninjau berbeda dari pengunggah. Hanya founder dapat menerbitkan atau menghentikan tayangan.</p></div>
        {!item?<div className="rounded-xl border border-dashed border-bc-line p-5 text-center"><Layers3 className="mx-auto text-bc-text-2" size={25} aria-hidden="true"/><p className="mt-3 text-sm font-semibold">Pilih kode QR untuk mulai</p><p className="mt-1 text-xs text-bc-text-2">Versi, pratinjau, dan pilihan tindakan tampil di sini.</p></div>
          :!enabled?<p className="rounded-xl bg-bc-surface-2 p-4 text-sm text-bc-text-2">Riwayat privat belum dapat diperiksa.</p>
          :versionsLoading?<p role="status" className="rounded-xl bg-bc-surface-2 p-4 text-sm">Memuat riwayat…</p>
          :versionsError?<p className="rounded-xl bg-bc-surface-2 p-4 text-sm text-bc-text-2">Riwayat belum berhasil diperiksa. Tekan Segarkan.</p>
          :!versions.length?<p className="rounded-xl bg-bc-surface-2 p-4 text-sm text-bc-text-2">Belum ada versi tercatat untuk kode ini.</p>:null}
        {enabled&&!versionsLoading&&versions.map(v=><article className="min-w-0 space-y-3 rounded-2xl border border-bc-line bg-bc-surface p-3 sm:p-4" key={v.id}>
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-bold">{editionLabel[v.edisi]}</p><span className={"rounded-full px-2.5 py-1 text-xs font-bold "+badge[v.status]}>{LABEL[v.status]}</span></div>
          <p className="text-xs text-bc-text-2">{(v.sizeBytes/1024/1024).toFixed(2)} MiB · {new Date(v.createdAt).toLocaleString("id-ID")}</p>
          <details className="rounded-xl bg-bc-surface-2 p-2 text-xs"><summary className="min-h-9 cursor-pointer py-2 font-semibold">Detail verifikasi berkas</summary><p>SHA-256 <code className="break-all">{v.sha256}</code></p>{v.reviewReference&&<p className="mt-2 break-all">Referensi tinjauan: {v.reviewReference}</p>}</details>
          {v.canPreview&&<Button block type="button" variant="secondary" disabled={disabled} onClick={()=>{setPreview(preview===v.id?null:v.id);setReview(null)}}>{preview===v.id?"Tutup pratinjau":"Pratinjau privat"}</Button>}
          {preview===v.id&&(v.jenis==="video"?<video aria-label="Pratinjau video privat" className="aspect-video w-full rounded-lg bg-black" src={endpoint+"/"+v.id+"/preview"} controls controlsList="nodownload" playsInline preload="metadata" />:<audio aria-label="Pratinjau audio privat" className="w-full min-w-0" src={endpoint+"/"+v.id+"/preview"} controls controlsList="nodownload" preload="metadata" />)}
          {v.canVerify&&preview===v.id&&review!==v.id&&<Button block type="button" variant="secondary" disabled={disabled} onClick={()=>setReview(v.id)}>Buka tinjauan</Button>}
          {review===v.id&&preview===v.id&&v.canVerify&&<form className="space-y-3 rounded-xl border border-bc-line bg-bc-surface-2 p-3" onSubmit={e=>decision(v,"verify",e)}>
            <h4 className="font-bold">Daftar periksa media</h4>
            <label className="block text-sm font-semibold" htmlFor={"media-review-"+v.id}>Referensi internal peninjauan (bukan data pribadi)</label>
            <input className={field} id={"media-review-"+v.id} name="reviewReference" pattern="[A-Za-z0-9_-]{6,80}" minLength={6} maxLength={80} required disabled={disabled}/>
            {flags.map(([k,label])=><label key={k} className="flex min-h-11 items-start gap-3 text-sm"><input className="mt-1 h-5 w-5 shrink-0 accent-[var(--clr-accent-strong)]" type="checkbox" required name={k} disabled={disabled}/><span>{label}</span></label>)}
            {v.edisi==="UK"&&<label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[var(--clr-accent-strong)]" name="shared" required disabled={disabled}/><span>Isi dan pembacaan identik pada kedua edisi buku final.</span></label>}
            <Button block type="submit" variant="primary" disabled={disabled}>Simpan hasil tinjauan</Button>
          </form>}
          {(v.canPublish||v.canRetire)&&<div className="space-y-2 rounded-xl border border-bc-line bg-bc-surface-2 p-3">
            <p className="flex items-center gap-2 text-sm font-bold"><ShieldCheck size={16} aria-hidden="true"/>Keputusan founder</p>
            <p className="text-sm text-bc-text-2">{v.canPublish?"Tayangkan versi ini, menggantikan versi tayang edisi yang sama.":"Hentikan tayangan versi ini, tanpa menghapus berkas."}</p>
            <label className="block text-xs font-semibold" htmlFor={"media-confirm-"+v.id}>Ketik KONFIRMASI</label><input className={field} id={"media-confirm-"+v.id} value={confirmTarget===v.id?confirm:""} onChange={e=>{setConfirmTarget(v.id);setConfirm(e.target.value)}} disabled={disabled} autoComplete="off"/>
            <Button block variant={v.canPublish?"primary":"danger"} type="button" disabled={disabled||confirm!=="KONFIRMASI"||confirmTarget!==v.id} onClick={()=>decision(v,v.canPublish?"publish":"retire")}>{v.canPublish?"Tayangkan versi":"Hentikan tayangan"}</Button>
          </div>}
        </article>)}
        <p className="text-xs leading-relaxed text-bc-text-2">Riwayat tidak dihapus otomatis. Jika unggahan terputus, laporkan versi belum tuntas untuk rekonsiliasi; jangan menimpa berkas. Hak guru dan file buku cetak tetap terpisah.</p>
      </Card>
    </div>
  </main>
}
