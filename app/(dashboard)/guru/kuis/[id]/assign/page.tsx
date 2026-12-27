"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Users, Calendar, Send, Loader2, CheckCircle, AlertCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { nomorKelas } from "@/lib/kelas/nomor";
import { deadlineFromWallTime, deadlineWibLabel, type DeadlineZone } from "@/lib/quiz/deadline";

interface Group {
  id: string;
  name: string;
  accessCode: string;
  grade: string;
  _count?: { members: number };
  memberCount?: number;
}

interface Assignment {
  id: string;
  groupId: string;
  group: { name: string; accessCode: string };
  dueDate: string | null;
  isPublished: boolean;
  bookCode?: string | null;
  _count: { submissions: number };
}

export default function AssignQuizPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const [quizId, setQuizId] = useState<string>("");
  const [quiz, setQuiz] = useState<any>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [existingAssignments, setExistingAssignments] = useState<Assignment[]>([]);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState("");
  const [deadlineZone, setDeadlineZone] = useState<DeadlineZone>("WIB");
  const deadlineInstant = dueDate ? deadlineFromWallTime(dueDate, deadlineZone) : null;
  const [notes, setNotes] = useState("");
  const [bookCode, setBookCode] = useState("");
  const [book, setBook] = useState<{kode:string;kelas:number;judul:string;edisi:string}|null>(null);
  const [bookError, setBookError] = useState("");
  const [bookLookup, setBookLookup] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [assigning, setAssigning] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    params.then(p => setQuizId(p.id));
    setBookCode(new URLSearchParams(window.location.search).get("buku") ?? "");
  }, [params]);

  useEffect(() => {
    if (!quizId) return;
    const fetchData = async () => {
      setLoading(true);
      try {
        const [quizRes, groupsRes] = await Promise.all([
          fetch(`/api/guru/quiz/${quizId}`),
          fetch("/api/group"),
        ]);
        const quizData = await quizRes.json();
        const groupsData = await groupsRes.json();
        if (quizData.quiz) setQuiz(quizData.quiz);
        if (groupsData.groups) setGroups(groupsData.groups);
        if (quizData.quiz?.assignments) setExistingAssignments(quizData.quiz.assignments);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [quizId]);

  useEffect(() => {
    const value=bookCode.trim();
    setBook(null);setBookError("");setBookLookup(Boolean(value));
    if(!value)return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const response=await fetch("/api/guru/buku/kuis?kode="+encodeURIComponent(value),{signal:controller.signal});
        const data=await response.json();
        if(controller.signal.aborted)return;
        if(!response.ok)throw new Error(data.error ?? "Kode tidak ditemukan.");
        setBook(data);
      }catch(e){if(!controller.signal.aborted)setBookError(e instanceof Error?e.message:"Kode belum diperiksa.")}
      finally{if(!controller.signal.aborted)setBookLookup(false)}
    },250);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[bookCode]);
  const bookReady = !bookCode.trim() || (!!book && !bookLookup && !bookError &&
    nomorKelas(quiz?.kelas)===book.kelas && quiz?.status==="PUBLISHED" &&
    selectedGroups.every(id=>nomorKelas(groups.find(g=>g.id===id)?.grade)===book.kelas));

  const publishDraft = async () => {
    if(!book || !reviewed || publishing || quiz?.status!=="DRAFT" || !quiz?.questions?.length || nomorKelas(quiz.kelas)!==book.kelas)return;
    setPublishing(true);setMsg(null);
    try{
      const res=await fetch(`/api/guru/quiz/${quizId}/publish`,{method:"POST"});
      const data=await res.json();
      if(!res.ok || data.quiz?.status!=="PUBLISHED")throw new Error(data.error??"Gagal menerbitkan");
      setQuiz((current:any)=>({...current,status:"PUBLISHED"}));
    }catch(e){setMsg({type:"error",text:e instanceof Error?e.message:"Gagal menerbitkan"});}
    finally{setPublishing(false)}
  };
  const toggleGroup = (id: string) => {
    setSelectedGroups(prev =>
      prev.includes(id) ? prev.filter(g => g !== id) : [...prev, id]
    );
  };

  const handleAssign = async () => {
    if (selectedGroups.length === 0) {
      setMsg({ type: "error", text: "Pilih minimal 1 kelas" });
      return;
    }
    if (!bookReady) {
      setMsg({type:"error",text:"Periksa kode buku, tingkat kelas, dan status terbit kuis."});return;
    }
    if (dueDate && !deadlineInstant) {
      setMsg({ type: "error", text: "Tanggal atau waktu tenggat tidak sah." });
      return;
    }
    setAssigning(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/guru/quiz/${quizId}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupIds: selectedGroups,
          dueDate: deadlineInstant,
          notes: notes || null,
          ...(book ? {bookCode:book.kode} : {}),
        }),
      });
      const data = await res.json();
      if (data.assignments) {
        setMsg({ type: "success", text: `Berhasil dikirim ke ${data.assignments.length} kelas` });
        setTimeout(() => router.push("/guru/kuis"), 1500);
      } else {
        setMsg({ type: "error", text: data.error || "Gagal mengirim" });
      }
    } catch (e) {
      setMsg({ type: "error", text: "Gagal mengirim" });
    } finally {
      setAssigning(false);
    }
  };

  if (loading) {
    return (
      <div role="status" className="flex items-center justify-center min-h-[60vh]">
        <Loader2 aria-hidden="true" className="w-8 h-8 animate-spin text-emerald-600" />
        <span className="sr-only">Memuat kuis dan kelas…</span>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <Link aria-label="Kembali ke Kuis" href="/guru/kuis" className="p-2 hover:bg-slate-100 rounded-lg">
          <ChevronLeft className="w-5 h-5 text-slate-600" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Kirim ke kelas</h1>
          <p className="text-sm text-slate-500">{quiz?.title}</p>
        </div>
      </div>

      {msg && (
        <div className={`mb-4 p-4 rounded-xl border text-sm font-medium flex items-center gap-2 ${msg.type === "success" ? "bg-green-50 text-green-700 border-green-200" : "bg-red-50 text-red-700 border-red-200"}`}>
          {msg.type === "success" ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      {/* Existing Assignments */}
      {existingAssignments.length > 0 && (
        <Card className="p-5 mb-6 border-emerald-200 bg-emerald-50/50">
          <h3 className="font-semibold text-emerald-800 mb-3 flex items-center gap-2">
            <CheckCircle className="w-4 h-4" /> Sudah dikirim ke:
          </h3>
          <div className="flex flex-wrap gap-2">
            {existingAssignments.map(a => (
              <span key={a.id} className="inline-flex items-center gap-2 px-3 py-1.5 bg-white rounded-lg border border-emerald-200 text-sm">
                <Users className="w-3.5 h-3.5 text-emerald-600" />
                {a.group.name}
                {a.bookCode && <span className="text-xs break-all">{a.bookCode}</span>}
                {a.dueDate && <span className="text-xs text-slate-600">{deadlineWibLabel(new Date(a.dueDate))}</span>}
                <span className="text-xs text-slate-400">({a._count?.submissions ?? 0} siswa mengerjakan)</span>
              </span>
            ))}
          </div>
        </Card>
      )}

      <Card className="p-5 mb-6">
        <h3 className="font-semibold text-slate-900 mb-2">Hubungkan QR buku (opsional)</h3>
        <label htmlFor="book-qr" className="block text-sm text-slate-600">Kode kegiatan yang tercetak di buku</label>
        <input id="book-qr" value={bookCode} onChange={e=>{setBook(null);setReviewed(false);setBookCode(e.target.value);setSelectedGroups([])}} maxLength={120} autoComplete="off" placeholder="Contoh: BC-SMA10-LHO-LATIH" className="w-full min-h-11 mt-1 rounded-xl border border-slate-300 px-3" />
        {bookLookup && <p role="status" className="text-sm">Memeriksa kode…</p>}
        {bookError && <p role="alert" className="text-sm text-red-700">{bookError}</p>}
        {book && <div role="status" className="mt-2 text-sm"><p className="font-semibold">{book.judul} · Kelas {book.kelas}</p><p className="break-all">{book.kode} · Edisi {book.edisi}</p>
          {quiz?.status !== "PUBLISHED" && <p>Terbitkan kuis setelah ditinjau sebelum menghubungkannya.</p>}
          {nomorKelas(quiz?.kelas)!==book.kelas && <p>Tingkat kuis tidak sesuai.</p>}
          <p>Hubungan berlaku hanya untuk kelas yang dipilih. Tidak mengganti kode tugas lama.</p>
          {!!quiz?.questions?.length && <details className="my-3 rounded-lg border border-slate-200 p-3" open={quiz.status==="DRAFT"}>
            <summary className="cursor-pointer font-semibold">Tinjau {quiz.questions.length} soal kuis</summary>
            <ol className="list-decimal pl-5 space-y-3 mt-3">{quiz.questions.map((q:any)=><li key={q.id} className="break-words">
              <p className="whitespace-pre-wrap">{q.customText ?? q.soal?.text ?? "Soal tidak tersedia"}</p>
              {Array.isArray(q.customOptions ?? q.soal?.options) && <ul className="pl-4">{(q.customOptions ?? q.soal?.options).map((v:any,i:number)=><li key={i}>{i+1}. {typeof v==="string"?v:typeof v?.text==="string"?v.text:"Pilihan tidak tersedia"}</li>)}</ul>}
              {q.sourceType==="CUSTOM" && <p className="text-xs">Kunci pendamping: {Array.isArray(q.customOptions)&&/^\d+$/.test(q.customAnswer??"")?Number(q.customAnswer)+1:"Tinjau manual"}</p>}
            </li>)}</ol>
          </details>}
          {quiz?.status==="DRAFT" && <div className="space-y-2">
            <label className="flex items-start gap-2"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>Saya sudah meninjau soal dan memahami kuis pendamping ini bukan soal resmi buku.</label>
            <Button type="button" onClick={publishDraft} disabled={!reviewed||publishing||nomorKelas(quiz?.kelas)!==book.kelas||!quiz?.questions?.length}>{publishing?"Menerbitkan…":"Terbitkan kuis saja"}</Button>
            <p>Belum dikirim ke murid sampai tombol Kirim ke kelas digunakan.</p>
          </div>}

        </div>}
      </Card>
      {/* Select Groups */}
      <Card className="p-5 mb-6">
        <h3 className="font-semibold text-slate-900 mb-4 flex items-center gap-2">
          <Users className="w-5 h-5 text-emerald-600" /> Pilih Kelas
        </h3>
        {groups.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">Belum ada kelas. Buat kelas di KelasKu terlebih dahulu.</p>
        ) : (
          <div className="space-y-2">
            {groups.map(g => {
              const isSelected = selectedGroups.includes(g.id);
              const isAssigned = existingAssignments.some(a => a.groupId === g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={isSelected}
                  disabled={isAssigned || (!!book && nomorKelas(g.grade)!==book.kelas)}
                  onClick={() => toggleGroup(g.id)}
                  className={`flex w-full items-center justify-between p-4 rounded-xl border-2 text-left transition-all ${
                    isAssigned ? "border-emerald-200 bg-emerald-50 opacity-60" :
                    isSelected ? "border-emerald-500 bg-emerald-50" : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center ${isSelected ? "bg-emerald-500 border-emerald-500" : "border-slate-300"}`}>
                      {isSelected && <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
                    </div>
                    <div>
                      <p className="font-medium text-slate-900">{g.name}</p>
                      <p className="text-xs text-slate-400">Kode: {g.accessCode} · {g._count?.members ?? g.memberCount ?? 0} anggota</p>
                    </div>
                  </div>
                  {isAssigned && (
                    <span className="text-xs px-2 py-1 bg-emerald-100 text-emerald-700 rounded-full">Sudah dikirim</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Settings */}
      <Card className="p-5 mb-6">
        <h3 className="font-semibold text-slate-900 mb-4 flex items-center gap-2">
          <Calendar className="w-5 h-5 text-emerald-600" /> Pengaturan
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="min-w-0">
            <label htmlFor="assignment-deadline" className="block text-sm font-medium text-slate-700 mb-1">Tenggat (opsional)</label>
            <input
              id="assignment-deadline"
              type="datetime-local"
              aria-describedby="deadline-preview"
              value={dueDate}
              onChange={e => setDueDate(e.target.value)}
              className="w-full h-11 px-4 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label htmlFor="deadline-zone" className="block text-sm font-medium text-slate-700 mb-1">Zona waktu tenggat</label>
            <select id="deadline-zone" value={deadlineZone} onChange={e => setDeadlineZone(e.target.value as DeadlineZone)} className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-bc-surface-1">
              <option value="WIB">WIB (UTC+7)</option>
              <option value="WITA">WITA (UTC+8)</option>
              <option value="WIT">WIT (UTC+9)</option>
            </select>
          </div>
        </div>
        <p id="deadline-preview" role="status" className="mt-2 text-xs text-slate-600">{deadlineInstant ? "Tenggat di halaman QR murid: " + deadlineWibLabel(new Date(deadlineInstant)) : dueDate ? "Tanggal atau waktu tidak sah." : "Tanpa tenggat, tugas tidak dibatasi waktu pengumpulan."}</p>
        <div className="mt-4">
          <label className="block text-sm font-medium text-slate-700 mb-1">Catatan (opsional)</label>
          <textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            rows={2}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
            placeholder="Contoh: Kerjakan dengan jujur, tidak boleh buka buku"
          />
        </div>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Link href="/guru/kuis" className="flex-1 py-3 border-2 border-slate-200 text-slate-600 font-bold rounded-xl text-center hover:bg-slate-50">
          Batal
        </Link>
        <Button
          onClick={handleAssign}
          disabled={assigning || selectedGroups.length === 0 || !bookReady || (!!dueDate && !deadlineInstant)}
          className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 h-auto disabled:opacity-50"
        >
          {assigning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
          {assigning ? "Mengirim..." : `Kirim ke ${selectedGroups.length} kelas`}
        </Button>
      </div>
    </div>
  );
}
