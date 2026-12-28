"use client";

import { Button } from "@/components/ui/button";
import { Card, cardClass } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useEffect, useRef, useState } from "react";
import { parsePraktikSave, praktikSaveSuperseded, PRAKTIK_SUPERSEDED_MESSAGE, rekapMessage, type PraktikRekap } from "@/lib/penilaian/praktik-review";
import { ClipboardList, ArrowLeft, FileText, CheckCircle, Clock, Loader2, Award, Trash2 } from "lucide-react";

interface PenugasanRow {
  tenggat: string | null;
  id: string; judul: string; jenis: string; unitTitle: string; groupName: string;
  totalMurid: number; selesai: number; praktikMasuk: number; praktikBelumDinilai: number;
}

const JENIS_LABEL: Record<string, string> = { KUIS: "ULANGAN", LATIHAN: "LATIHAN", PRAKTIK: "PRAKTIK", MATERI: "TUGAS" };
const formatDue = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

function validScore(input: string | undefined) {
  if (!input?.trim()) return false;
  const n = Number(input);
  return Number.isInteger(n) && n >= 0 && n <= 100;
}
const JENIS_DESC: Record<string, string> = {
  KUIS: "Ulangan Harian", LATIHAN: "Latihan", PRAKTIK: "Praktik", MATERI: "Tugas Materi",
};
interface MuridRow {
  userId: string; fullName: string; avatar: string | null; status: string; score: number | null;
  praktikUrl: string | null; praktikFileName: string | null; praktikFileSize: number | null;
  praktikNilai: number | null; praktikCatatan: string | null; praktikDinilai: boolean;
  praktikRekap?: PraktikRekap | null;
  praktikStatus?: "BELUM_KIRIM" | "MENUNGGU_NILAI" | "DINILAI";
  isLate: boolean;
}

export default function TugasMuridPage() {
  const [list, setList] = useState<PenugasanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<PenugasanRow | null>(null);
  const [murid, setMurid] = useState<MuridRow[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [grade, setGrade] = useState<Record<string, { nilai: string; catatan: string; saving?: boolean; done?: boolean; failed?: boolean; dirty?: boolean; readback?: boolean; superseded?: boolean }>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [loadError, setLoadError] = useState(false);
  const [detailError, setDetailError] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState("");
  const [queue, setQueue] = useState("all");
  const [savedName, setSavedName] = useState("");
  const [studentQuery, setStudentQuery] = useState("");
  const [reviewOnly, setReviewOnly] = useState(false);
  const request = useRef(0);
  const rowOperations = useRef(new Set<string>());
  const saving = Object.values(grade).some(item => item.saving);
  const pending = list.reduce((sum, task) => sum + task.praktikBelumDinilai, 0);
  const words = query.trim().toLowerCase().split(/\s+/);
  const tasks = list.filter(task => {
    if (queue === "review" && task.praktikBelumDinilai <= 0) return false;
    if (queue === "unfinished" && task.selesai >= task.totalMurid) return false;
    const label = [task.groupName, task.judul, task.unitTitle, JENIS_DESC[task.jenis]].join(" ").toLowerCase();
    return words.every(word => label.includes(word));
  });
  const students = murid.filter(student =>
    (!reviewOnly || (student.praktikUrl && !student.praktikDinilai) || (student.praktikDinilai && student.praktikRekap!=="synced")) &&
    (student.fullName || "").toLowerCase().includes(studentQuery.trim().toLowerCase())
  );

  const hapusTugas = async (p: PenugasanRow) => {
    if (!window.confirm(`Hapus "${p.judul}" dari kelas ${p.groupName}? Pengerjaan murid yang sudah masuk akan ikut terhapus.`)) return;
    setDeleteError(false);
    setDeletingId(p.id);
    try {
      const res = await fetch(`/api/guru/penugasan/${p.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setList(prev => prev.filter(x => x.id !== p.id));
    } catch {
      setDeleteError(true);
    } finally {
      setDeletingId(null);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/guru/penugasan", { signal: controller.signal }).then(async r => {
      const d = await r.json();
      if (!r.ok || !Array.isArray(d?.data)) throw new Error();
      if (!controller.signal.aborted) setList(d.data);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [reload]);

  const openDetail = async (p: PenugasanRow) => {
    const version = ++request.current;
    setActive(p); setDetailLoading(true); setMurid([]); setGrade({});
    setSavedName(""); setDetailError(false); setStudentQuery(""); setReviewOnly(queue === "review");
    try {
      const res = await fetch(`/api/guru/penugasan/${p.id}`);
      const d = await res.json();
      if (version !== request.current) return;
      if (!res.ok || d.data?.id!==p.id || !Array.isArray(d.data?.murid)) throw new Error();
      const rows: MuridRow[] = d.data.murid;
      setMurid(rows);
      const g: typeof grade = {};
      for (const m of rows) g[m.userId] = { nilai: m.praktikNilai != null ? String(m.praktikNilai) : "", catatan: m.praktikCatatan || "" };
      setGrade(g);
    } catch {
      if (version === request.current) setDetailError(true);
    } finally {
      if (version === request.current) setDetailLoading(false);
    }
  };

  const checkReadback = async (userId: string) => {
    if (!active) return;
    const version=request.current, key=version+":"+active.id+":"+userId;
    if(rowOperations.current.has(key)) return;
    rowOperations.current.add(key);
    setGrade(s=>({...s,[userId]:{...s[userId],saving:true}}));
    try {
      const res=await fetch(`/api/guru/penugasan/${active.id}`,{cache:"no-store"});
      const json=await res.json();
      if(version!==request.current) return;
      const fresh: MuridRow | undefined = res.ok && json.data?.id===active.id && Array.isArray(json.data?.murid) ? json.data.murid.find((m:MuridRow)=>m.userId===userId) : undefined;
      if(!fresh) return;
      setMurid(rows=>rows.map(r=>r.userId===userId?fresh:r));
      setGrade(s=>({...s,[userId]:{nilai:fresh.praktikNilai==null?"":String(fresh.praktikNilai),catatan:fresh.praktikCatatan??""}}));
      setSavedName("");
    } catch { /* keep readback required */ }
    finally {
      rowOperations.current.delete(key);
      if(version===request.current) setGrade(s=>({...s,[userId]:{...s[userId],saving:false}}));
    }
  };

  const savePraktik = async (userId: string, syncOnly=false) => {
    if (!active) return;
    const version=request.current, taskId=active.id, key=version+":"+taskId+":"+userId;
    const g=grade[userId];
    if (!g || g.saving || g.readback || rowOperations.current.has(key) || (!syncOnly && !validScore(g.nilai))) return;
    rowOperations.current.add(key);
    const nilai=Number(g.nilai);
    setSavedName("");
    const firstReview = murid.some(m=>m.userId===userId && !m.praktikDinilai);
    setGrade(s=>({...s,[userId]:{...s[userId],saving:true,failed:false}}));
    try {
      const res=await fetch(`/api/guru/penugasan/${taskId}/nilai-praktik`,{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(syncOnly?{userId,syncOnly:true}:{userId,nilai,catatan:g.catatan}),
      });
      const json=await res.json();
      if(version!==request.current)return;
      if(praktikSaveSuperseded(json,userId,{nilai,catatan:g.catatan.trim()||null})){
        setGrade(s=>({...s,[userId]:{...s[userId],saving:false,failed:true,readback:true,superseded:true}}));
        return;
      }
      const saved=res.ok?parsePraktikSave(json,userId):null;
      if(!saved) throw new Error();
      // Guard responses from a previously selected assignment/pupil.
      if(version!==request.current) return;
      setGrade(s=>({...s,[userId]:{nilai:String(saved.nilai),catatan:saved.catatan??"",saving:false,done:true,dirty:false}}));
      if(saved.rekap==="synced") setSavedName(murid.find(m=>m.userId===userId)?.fullName||"murid");
      if(firstReview) setList(prev=>prev.map(task=>task.id===taskId?{...task,
        selesai:task.jenis==="PRAKTIK"?Math.min(task.totalMurid,task.selesai+1):task.selesai,
        praktikBelumDinilai:murid.some(m=>m.userId===userId&&m.praktikUrl)?Math.max(0,task.praktikBelumDinilai-1):task.praktikBelumDinilai}:task));
      setMurid(rows=>rows.map(r=>r.userId===userId?{...r,praktikDinilai:true,praktikNilai:saved.nilai,praktikCatatan:saved.catatan,praktikRekap:saved.rekap,...(active.jenis==="PRAKTIK"?{praktikStatus:"DINILAI" as const,status:"COMPLETED",score:saved.nilai}:{})}:r));
    } catch {
      if(version===request.current) setGrade(s=>({...s,[userId]:{...s[userId],saving:false,failed:true,readback:true}}));
    } finally {rowOperations.current.delete(key);}
  };

  if (active) {
    return (
      <div className="p-4 sm:p-6 max-w-3xl mx-auto [overflow-wrap:anywhere]">
        <Button type="button" variant="quiet" disabled={saving} className="mb-4" onClick={() => {
          if (Object.values(grade).some(item => item.dirty) && !window.confirm("Perubahan nilai belum tersimpan. Tetap kembali?")) return;
          request.current++;
          setActive(null);
        }}><ArrowLeft size={16} /> Kembali</Button>
        <h1 className="text-lg font-bold text-bc-text">{active.judul}</h1>
        <p className="text-xs text-bc-text-2 mb-5">{active.groupName} · {JENIS_DESC[active.jenis] || "Tugas Materi"}</p>

        {detailLoading ? (
          <div className="py-16 text-center"><Loader2 className="w-6 h-6 animate-spin text-bc-success mx-auto" /></div>
        ) : detailError ? (
          <div role="alert" className="space-y-3">
            <p>Daftar murid belum termuat.</p>
            <Button type="button" variant="secondary" onClick={() => openDetail(active)}>Coba lagi</Button>
          </div>
        ) : (
          <div className="space-y-3">
            {murid.length > 0 && (
              <>
                <Input type="search" variant="bc" placeholder="Cari nama murid" aria-label="Cari nama murid" value={studentQuery} onChange={event => setStudentQuery(event.target.value)} />
                {(active.jenis === "MATERI" || active.jenis === "PRAKTIK") && (
                  <label className="flex items-center gap-2 text-sm text-bc-text min-h-11">
                    <input type="checkbox" checked={reviewOnly} onChange={e => setReviewOnly(e.target.checked)} />
                    Hanya praktik yang perlu dinilai atau direkap
                  </label>
                )}
                <p role="status" className="text-sm text-bc-text-2">{students.length} dari {murid.length} murid</p>
                {reviewOnly && savedName && <p role="status" className="text-sm text-bc-success">Nilai {savedName} tersimpan.</p>}
                {!students.length && (
                  <Button type="button" variant="secondary" onClick={() => { setStudentQuery(""); setReviewOnly(false); }}>Tampilkan semua murid</Button>
                )}
              </>
            )}
            {students.map(m => (
              <Card key={m.userId} variant="surface">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-9 h-9 rounded-full bg-bc-aud-grad flex items-center justify-center text-bc-on-brand text-sm font-bold shrink-0">{m.fullName?.charAt(0) || "?"}</div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-bc-text [overflow-wrap:anywhere]">{m.fullName}</p>
                    <p className="text-[11px] text-bc-text-2">
                      {grade[m.userId]?.superseded && grade[m.userId]?.readback ? "Perlu tinjau nilai terbaru" : active.jenis==="PRAKTIK"
                        ? m.praktikStatus==="DINILAI" ? `Nilai praktik ${m.praktikNilai}${m.praktikUrl?"":" · tanpa berkas"}`
                          : m.praktikStatus==="MENUNGGU_NILAI" ? "Menunggu penilaian" : "Belum mengumpulkan"
                        : m.status === "COMPLETED" ? (m.score == null ? "Selesai" : `Nilai latihan ${m.score}`) : m.status === "IN_PROGRESS" ? "Sedang dikerjakan" : "Belum mengerjakan"}
                    </p>
                    {m.isLate && <span className="text-[10px] font-semibold text-[var(--clr-warning-strong)] bg-bc-warning-soft px-1.5 py-0.5 rounded-full mt-0.5 inline-block">Terlambat</span>}
                  </div>
                  {m.status === "COMPLETED"
                    ? <CheckCircle className="w-5 h-5 text-bc-success" />
                    : <Clock className="w-5 h-5 text-bc-text-3" />}
                </div>

                {/* Praktik review (hanya untuk jenis yang benar-benar punya praktik) */}
                {(active.jenis === "MATERI" || active.jenis === "PRAKTIK") && (
                  <div className="mt-2 pt-3 border-t border-bc-line">
                    <p className="text-[11px] font-semibold text-bc-text-2 uppercase mb-2 flex items-center gap-1"><Award size={12} /> Praktik</p>
                    {m.praktikUrl ? (
                      <>
                        <a href={m.praktikUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center max-w-full [overflow-wrap:anywhere] gap-1.5 text-sm text-bc-aud font-medium mb-2 bg-bc-aud-soft px-3 min-h-11 rounded-bc-xs">
                          <FileText size={13} /> {m.praktikFileName || "Lihat berkas praktik"}
                        </a>
                        {m.praktikFileName && m.praktikFileSize != null && (
                          <p className="text-[11px] text-bc-text-2 mb-2">{m.praktikFileSize < 1024 * 1024 ? `${(m.praktikFileSize / 1024).toFixed(1)} KB` : `${(m.praktikFileSize / (1024 * 1024)).toFixed(1)} MB`}</p>
                        )}
                        <div className="grid gap-3 sm:grid-cols-[7rem_1fr_auto] sm:items-end">
                          <label className="text-sm text-bc-text-2">Nilai (0–100)
                            <Input type="number" variant="bc" min={0} max={100} step={1} inputMode="numeric"
                              disabled={grade[m.userId]?.saving || grade[m.userId]?.readback} value={grade[m.userId]?.nilai ?? ""}
                              onChange={e => {
                                const nilai = e.target.value;
                                setGrade(s => ({ ...s, [m.userId]: { ...s[m.userId], nilai, dirty: true, done: false, failed: false } }));
                              }} />
                          </label>
                          <label className="min-w-0 text-sm text-bc-text-2">Catatan (opsional)
                            <Input variant="bc" disabled={grade[m.userId]?.saving || grade[m.userId]?.readback} value={grade[m.userId]?.catatan ?? ""}
                              onChange={e => {
                                const catatan = e.target.value;
                                setGrade(s => ({ ...s, [m.userId]: { ...s[m.userId], catatan, dirty: true, done: false, failed: false } }));
                              }} />
                          </label>
                          <Button type="button" variant="accent" onClick={() => savePraktik(m.userId)}
                            loading={grade[m.userId]?.saving} disabled={grade[m.userId]?.readback || !grade[m.userId]?.dirty || !validScore(grade[m.userId]?.nilai)}>
                            Simpan nilai
                          </Button>
                        </div>
                        {grade[m.userId]?.failed ? <div role="alert" className="text-sm mt-2 text-bc-danger">{grade[m.userId]?.superseded ? PRAKTIK_SUPERSEDED_MESSAGE : "Status nilai belum diketahui. Periksa sebelum mencoba lagi."} <Button type="button" variant="secondary" disabled={grade[m.userId]?.saving} onClick={()=>checkReadback(m.userId)}>Periksa nilai</Button></div> :
                          grade[m.userId]?.dirty && !validScore(grade[m.userId]?.nilai) ? <p role="alert" className="text-sm mt-2 text-bc-danger">Isi bilangan bulat 0–100.</p> :
                          m.praktikDinilai && !grade[m.userId]?.dirty && <div role="status" className="mt-2 space-y-2 text-sm text-bc-text">{rekapMessage(m.praktikRekap)}{m.praktikRekap!=="synced" && m.praktikRekap!=="conflict" && <Button type="button" variant="secondary" disabled={grade[m.userId]?.saving || grade[m.userId]?.readback} onClick={()=>savePraktik(m.userId,true)}>Sinkronkan rekap</Button>}</div>}
                      </>
                    ) : (
                      <div className="space-y-2"><p className="text-xs text-bc-text-2">Murid belum mengunggah hasil praktik.</p>{m.praktikDinilai && <div role="status" className="text-sm">{!grade[m.userId]?.readback && rekapMessage(m.praktikRekap)}{m.praktikRekap!=="synced" && m.praktikRekap!=="conflict" && !grade[m.userId]?.readback && <Button type="button" variant="secondary" disabled={grade[m.userId]?.saving} onClick={()=>savePraktik(m.userId,true)}>Sinkronkan rekap</Button>}{grade[m.userId]?.readback && <div role="alert"><p>{grade[m.userId]?.superseded ? PRAKTIK_SUPERSEDED_MESSAGE : "Status nilai belum diketahui. Periksa sebelum mencoba lagi."}</p><Button type="button" variant="secondary" disabled={grade[m.userId]?.saving} onClick={()=>checkReadback(m.userId)}>Periksa nilai</Button></div>}</div>}</div>
                    )}
                  </div>
                )}
              </Card>
            ))}
            {murid.length === 0 && <p className="text-center text-bc-text-2 py-10 text-sm">Belum ada murid di kelas ini.</p>}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-5">
        <div className="w-10 h-10 rounded-xl bg-bc-aud-grad flex items-center justify-center shadow"><ClipboardList className="w-5 h-5 text-bc-on-brand" /></div>
        <div>
          <h1 className="text-lg font-bold text-bc-text">Tugas Murid</h1>
          <p className="text-xs text-bc-text-2">Pantau pengerjaan & nilai praktik</p>
        </div>
      </div>

      {loadError ? (
        <div role="alert" className="space-y-3">
          <p>Daftar tugas belum termuat.</p>
          <Button type="button" variant="secondary" onClick={() => {
            setLoading(true); setLoadError(false); setReload(n => n + 1);
          }}>Coba lagi</Button>
        </div>
      ) : loading ? (
        <p role="status" className="py-10 text-center text-sm text-bc-text-2">Memuat tugas…</p>
      ) : list.length === 0 ? (
        <Card variant="surface" className="text-center">
          <p className="font-semibold">Belum ada tugas terkirim</p>
          <p className="text-sm text-bc-text-2 mt-1">Pilih bab di Buku Ajar, lalu pilih Kirim ke Kelas.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          <Card variant="tint" className="grid gap-3 sm:grid-cols-2">
            <label className="min-w-0 text-sm font-semibold text-bc-text">
              Cari tugas
              <Input type="search" variant="bc" className="mt-1" value={query} onChange={event => setQuery(event.target.value)} placeholder="Judul, bab, atau kelas" />
            </label>
            <label className="min-w-0 text-sm font-semibold text-bc-text">
              Status
              <select value={queue} onChange={event => setQueue(event.target.value)}
                className="mt-1 block w-full min-h-12 rounded-bc-ctl border border-bc-line-strong bg-bc-surface px-3 text-base">
                <option value="all">Semua tugas</option>
                <option value="review">Perlu dinilai ({pending} berkas)</option>
                <option value="unfinished">Belum semua selesai</option>
              </select>
            </label>
          </Card>
          {deleteError && <p role="alert" className="text-sm text-bc-danger">Tugas gagal dihapus. Coba lagi.</p>}
          <div className="flex items-center justify-between gap-2">
            <p role="status" className="text-sm text-bc-text-2">{tasks.length} dari {list.length} tugas terbaru</p>
            {(query || queue !== "all") && <Button type="button" variant="quiet" onClick={() => { setQuery(""); setQueue("all"); }}>Atur ulang</Button>}
          </div>
          {tasks.length === 0 && <p className="text-center py-6 text-sm text-bc-text-2">Tidak ada tugas yang sesuai.</p>}
          {tasks.map(p => (
            <div key={p.id} className="flex items-start gap-1">
              <button type="button" onClick={() => openDetail(p)} disabled={deletingId === p.id}
                className={cardClass({ interactive: true, className: "flex-1 min-w-0 text-left [overflow-wrap:anywhere]" })}>
                <span className="block text-xs text-bc-aud font-semibold">{p.groupName} · {JENIS_LABEL[p.jenis] || "TUGAS"}</span>
                <span className="block mt-1 text-base font-bold text-bc-text">{p.judul}</span>
                {p.tenggat && Number.isFinite(Date.parse(p.tenggat)) && (
                  <span className="block text-xs text-bc-text-2 mt-1">Tenggat {formatDue.format(new Date(p.tenggat))} WIB</span>
                )}
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-bc-text-2 mt-3">
                  <span className="inline-flex items-center gap-1"><CheckCircle size={14} /> {p.selesai}/{p.totalMurid} {p.jenis==="PRAKTIK"?"dinilai":"selesai"}</span>
                  {p.praktikMasuk > 0 && (
                    <span className="inline-flex items-center gap-1 font-semibold text-bc-aud">
                      <FileText size={14} /> {p.praktikBelumDinilai > 0 ? `${p.praktikBelumDinilai} praktik perlu dinilai` : "Praktik sudah dinilai"}
                    </span>
                  )}
                </span>
              </button>
              <Button type="button" variant="quiet" size="icon" onClick={() => hapusTugas(p)} disabled={deletingId !== null}
                title="Hapus tugas terkirim" aria-label={`Hapus tugas ${p.judul} dari ${p.groupName}`}>
                {deletingId === p.id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
