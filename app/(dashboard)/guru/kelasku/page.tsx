"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, BookOpen, CheckCircle2, ClipboardCopy, FileText, GraduationCap, Megaphone, Plus, QrCode, Search, Trash2, Users, UserMinus, X, Pin, Pencil, RotateCw, Loader2, MessageCircle } from "lucide-react";
import { RECENT_EVIDENCE_DAYS, type ClassFollowupSummary, type LearningFollowup, type PracticeProgress } from "@/lib/teacher/learning-followup";
import { DIAGNOSTIC_CONFIDENT_MIN_ATTEMPTS } from "@/lib/diagnostic/config";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import "@/components/kelas/classroom.css";
import { humanDeadline } from "@/lib/classroom/deadline";
import { ClassPicker, type PickerClass } from "@/components/kelas/ClassPicker";
import { ClassroomComposer, readLastClassIds } from "@/components/kelas/ClassroomComposer";
import { SubmissionReview } from "@/components/kelas/SubmissionReview";
import { ClassShareCard } from "@/components/guru/gcs/ClassShareCard";
import ShareTaskButton from "@/components/kelas/ShareTaskButton";
import KelasJumpaPanel from "@/components/jumpa/KelasJumpaPanel";

interface Group {
  id: string;
  name: string;
  description?: string | null;
  grade: string;
  accessCode: string;
  isActive: boolean;
  memberCount: number;
}

interface DetailData {
  stats: { totalMurid: number; tugasAktif: number; pengumuman: number; nilaiRata: number | null; progressMurid: number };
  members: { id: string; fullName: string; avatar: string | null; email: string | null; xp: number; level: number; streak: number; league: string | null; lastActiveAt: string | null; attendanceNumber: string | null }[];
  tugasQuiz: { id: string; dueDate: string | null; isPublished: boolean; assignedAt: string; quiz: { id: string; title: string }; _count: { submissions: number } }[];
  tugasPenugasan: { id: string; judul: string; jenis: string; tenggat: string | null; createdAt: string; _count: { submissions: number } }[];
  pengumuman: { id: string; judul: string; deskripsi?: string | null; pinned: boolean; createdAt: string; tenggat: string | null; _count: { submissions: number } }[];
  materis: { id: string; createdAt: string; materi: { id: string; title: string; description?: string | null } }[];
  ringkasanPenugasan: { id: string; sudah: number; sedang: number; belum: number }[];
  ringkasanQuiz: { id: string; sudah: number; sedang: number; belum: number }[];
}

type TabId = "aktivitas" | "materi" | "tugas" | "nilai" | "orang";

export default function KelasKuPage() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [memberQuery, setMemberQuery] = useState("");
  const [search, setSearch] = useState("");
  const [activeGroup, setActiveGroup] = useState<Group | null>(null);
  const [detail, setDetail] = useState<DetailData | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [taskQuery, setTaskQuery] = useState("");
  const [taskFilter, setTaskFilter] = useState("all");
  const detailRequest = useRef<AbortController | null>(null);
  const activeDetailGroup = useRef<string | null>(null);
  const selectedGroupId = activeGroup?.id;
  const [tab, setTab] = useState<TabId>("aktivitas");

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({ name: "", description: "", grade: "X", tahunAjaran: "" });
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [newGroupCode, setNewGroupCode] = useState<{ code: string; name: string } | null>(null);
  const [copied, setCopied] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<Group | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [penilaianStats, setPenilaianStats] = useState<any>(null);

  const [composerOpen, setComposerOpen] = useState(false);
  const [composerInitial, setComposerInitial] = useState<string[] | undefined>(undefined);
  const [codeGroup, setCodeGroup] = useState<Group | null>(null);
  const [success, setSuccess] = useState<{ label: string; names: string[] } | null>(null);
  const [reviewPenugasan, setReviewPenugasan] = useState<DetailData["tugasPenugasan"][number] | null>(null);
  // Hapus tugas yang sudah dikirim (per kelas / latihan penuh).
  const [deleteTask, setDeleteTask] = useState<{ kind: "penugasan" | "latihan"; id: string; label: string } | null>(null);
  const [deletingTask, setDeletingTask] = useState(false);
  const [removeMember, setRemoveMember] = useState<{ id: string; name: string } | null>(null);
  const [removingMember, setRemovingMember] = useState(false);

  const confirmRemoveMember = async () => {
    if (!activeGroup || !removeMember || removingMember) return;
    setRemovingMember(true);
    try {
      const res = await fetch(`/api/guru/kelasku/${activeGroup.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: removeMember.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(data?.error || "Murid belum berhasil dikeluarkan dari kelas. Coba lagi.");
        return;
      }
      setRemoveMember(null);
      setToast(`${removeMember.name} dikeluarkan dari kelas.`);
      await Promise.all([loadDetail(activeGroup.id), fetchGroups()]);
    } catch {
      setToast("Murid belum berhasil dikeluarkan dari kelas. Periksa koneksi lalu coba lagi.");
    } finally {
      setRemovingMember(false);
    }
  };

  const confirmDeleteTask = async () => {
    if (!deleteTask || deletingTask) return;
    setDeletingTask(true);
    try {
      const res = await fetch(
        deleteTask.kind === "penugasan" ? `/api/guru/penugasan/${deleteTask.id}` : `/api/guru/latihan/${deleteTask.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error();
      setDeleteTask(null);
      setToast("Tugas berhasil dihapus.");
      if (activeGroup) loadDetail(activeGroup.id);
    } catch {
      setToast("Tugas belum berhasil dihapus. Silakan coba lagi.");
    } finally {
      setDeletingTask(false);
    }
  };
  // STEP 6.5 — "Kirim lagi": pilihan kelas terakhir (localStorage, aman).
  const [lastClassIds, setLastClassIds] = useState<string[]>([]);

  useEffect(() => {
    setLastClassIds(readLastClassIds());
  }, []);

  const openComposer = (initial?: string[]) => {
    setComposerInitial(initial);
    setComposerOpen(true);
  };

  // Pengumuman: edit lewat EditPengumumanModal (STEP 6.11); pembuatan via composer.
  const [editPengumuman, setEditPengumuman] = useState<DetailData["pengumuman"][number] | null>(null);
  const [pinBusyId, setPinBusyId] = useState<string | null>(null);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchGroups = useCallback(async () => {
    try {
      const res = await fetch("/api/group");
      if (!res.ok) throw new Error();
      const data = await res.json();
      setError("");
      setGroups((data.groups ?? []).map((g: Record<string, unknown>) => ({
        id: String(g.id),
        name: String(g.name),
        description: (g.description as string) ?? null,
        grade: String(g.grade),
        accessCode: String(g.accessCode),
        isActive: g.isActive !== false,
        memberCount: Number((g as { memberCount?: number; _count?: { members?: number } }).memberCount ?? (g as { _count?: { members?: number } })._count?.members ?? 0),
      })));
    } catch {
      setError("Kelas tidak bisa dimuat. Periksa koneksi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchGroups(); }, [fetchGroups]);

  // Tautan langsung ke satu kelas (?kelas=<id>), mis. dari layar setelah JUMPA.
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current || groups.length === 0) return;
    deepLinked.current = true;
    const want = new URLSearchParams(window.location.search).get("kelas");
    const g = want ? groups.find((x) => x.id === want) : null;
    if (g) {
      activeDetailGroup.current = g.id;
      setDetailLoading(true);
      setActiveGroup(g);
      setTab("aktivitas");
    }
  }, [groups]);

  const loadDetail = useCallback(async (groupId: string, background = false) => {
    // Ignore a completed action from a class that the teacher has since closed.
    if (activeDetailGroup.current !== groupId || (background && detailRequest.current)) return;
    detailRequest.current?.abort();
    const request = new AbortController();
    detailRequest.current = request;
    const current = () => !request.signal.aborted && detailRequest.current === request && activeDetailGroup.current === groupId;
    if (!background) setDetailLoading(true);
    try {
      const res = await fetch(`/api/guru/kelasku/${groupId}`, { signal: request.signal, cache: "no-store" });
      if (!res.ok) {
        // A class that is no longer accessible must not leave its data on screen.
        if (current() && [401, 403, 404].includes(res.status)) setDetail(null);
        throw new Error();
      }
      const data = await res.json();
      if (current()) setDetail(data);
    } catch {
      if (current() && !background) setToast("Detail kelas tidak bisa dimuat. Coba lagi.");
    } finally {
      if (current()) {
        detailRequest.current = null;
        setDetailLoading(false);
      }
    }
  }, []);

  const lastTrigger = useRef<string | null>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (backButton.current) {
      backButton.current?.focus();
    } else if (lastTrigger.current) {
      const trigger = Array.from(document.querySelectorAll<HTMLButtonElement>(".bc-classroom button[data-return]"))
        .find(button => button.getAttribute("data-return") === lastTrigger.current);
      trigger?.focus();
      lastTrigger.current = null;
    }
  }, [activeGroup?.id]);

  const openGroup = (g: Group, destination: TabId = "aktivitas") => {
    lastTrigger.current = `${g.id}-${destination}`;
    activeDetailGroup.current = g.id;
    detailRequest.current?.abort();
    detailRequest.current = null;
    setDetail(null);
    setDetailLoading(true);
    setActiveGroup(g);
    setTab(destination);
    setSuccess(null);
    setTaskQuery("");
    setMemberQuery("");
    setTaskFilter("all");
  };

  const closeGroup = () => {
    activeDetailGroup.current = null;
    detailRequest.current?.abort();
    detailRequest.current = null;
    setActiveGroup(null);
    setDetail(null);
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  };

  useEffect(() => {
    if (!selectedGroupId) return;
    loadDetail(selectedGroupId);
    pollRef.current = setInterval(() => loadDetail(selectedGroupId, true), 20000);
    return () => {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
      detailRequest.current?.abort();
      detailRequest.current = null;
    };
  }, [selectedGroupId, loadDetail]);

  useEffect(() => {
    if (!activeGroup) { setPenilaianStats(null); return; }
    let current = true;
    setPenilaianStats(null);
    fetch("/api/guru/nilai/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const match = d?.stats?.find((s: any) => s.id === activeGroup.id);
        if (current) setPenilaianStats(match || null);
      })
      .catch(() => {});
    return () => { current = false; };
  }, [activeGroup]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setCreating(true);
    try {
      const res = await fetch("/api/group", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Gagal membuat kelas"); return; }
      if (data.group) {
        setShowCreate(false);
        setCreateForm({ name: "", description: "", grade: "X", tahunAjaran: "" });
        setError("");
        setNewGroupCode({ code: data.group.accessCode, name: data.group.name });
        fetchGroups();
      }
    } catch {
      setError("Gagal membuat kelas. Periksa koneksi Anda.");
    } finally {
      setCreating(false);
    }
  };

  const confirmDeleteGroup = async () => {
    if (!confirmDelete || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/group/${confirmDelete.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setGroups((prev) => prev.filter((g) => g.id !== confirmDelete.id));
      if (activeGroup?.id === confirmDelete.id) closeGroup();
      setConfirmDelete(null);
      setToast("Kelas berhasil dihapus dari daftar aktif.");
    } catch {
      setToast("Kelas belum berhasil dihapus. Silakan coba lagi.");
    } finally {
      setDeleting(false);
    }
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Fallback: textarea + execCommand untuk browser tanpa Clipboard API
      // (pola sama dengan ClassCodeModal).
      const ta = document.createElement("textarea");
      ta.value = code;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch { /* best-effort */ }
      document.body.removeChild(ta);
    }
    setCopied(code);
    setTimeout(() => setCopied(""), 2000);
  };

  const handleRefreshCode = async (groupId: string) => {
    try {
      const res = await fetch(`/api/group/${groupId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerateCode: true }),
      });
      if (!res.ok) { setToast("Kode kelas belum berhasil diperbarui. Coba lagi."); return; }
      const data = await res.json();
      const newCode: string | undefined = data?.group?.accessCode;
      setGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, accessCode: newCode ?? g.accessCode } : g)));
      if (activeGroup?.id === groupId) setActiveGroup((prev) => (prev ? { ...prev, accessCode: newCode ?? prev.accessCode } : prev));
      setToast("Kode kelas berhasil diperbarui.");
      fetchGroups();
    } catch { setToast("Kode kelas belum berhasil diperbarui. Coba lagi."); }
  };

  const togglePin = async (p: DetailData["pengumuman"][number]) => {
    if (!activeGroup || pinBusyId) return;
    setPinBusyId(p.id);
    try {
      const res = await fetch(`/api/guru/pengumuman/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: !p.pinned }),
      });
      if (!res.ok) { setToast("Gagal menyematkan pengumuman. Coba lagi."); return; }
      loadDetail(activeGroup.id);
    } catch { setToast("Gagal menyematkan pengumuman. Coba lagi."); } finally {
      setPinBusyId(null);
    }
  };

  const deletePengumuman = async (p: DetailData["pengumuman"][number]) => {
    if (!activeGroup) return;
    try {
      const res = await fetch(`/api/guru/pengumuman/${p.id}`, { method: "DELETE" });
      if (!res.ok) { setToast("Pengumuman belum berhasil dihapus. Coba lagi."); return; }
      loadDetail(activeGroup.id);
    } catch { setToast("Pengumuman belum berhasil dihapus. Coba lagi."); }
  };

  const members = useMemo(() => {
    const terms = memberQuery.trim().toLowerCase().split(/\s+/);
    return (detail?.members ?? []).filter(member => {
      const label = [member.fullName, member.attendanceNumber ? "#" + member.attendanceNumber : ""].join(" ").toLowerCase();
      return terms.every(term => label.includes(term));
    });
  }, [detail, memberQuery]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? groups.filter(g => q.split(/\s+/).every(word =>
      [g.name, "Kelas " + g.grade, g.description, g.accessCode].join(" ").toLowerCase().includes(word)
    )) : groups;
  }, [groups, search]);

  const matchesTask = (title: string, status?: { belum: number; sedang: number; sudah: number }) => {
    const matchesTitle = taskQuery.trim().toLowerCase().split(/\s+/).every(word => title.toLowerCase().includes(word));
    if (!matchesTitle) return false;
    if (taskFilter === "waiting") return Boolean(status && status.belum + status.sedang > 0);
    if (taskFilter === "received") return Boolean(status && status.sudah > 0);
    return true;
  };
  const quizzes = (detail?.tugasQuiz ?? []).filter(t =>
    matchesTask(t.quiz.title, detail?.ringkasanQuiz?.find(r => r.id === t.id)));
  const assignments = (detail?.tugasPenugasan ?? []).filter(t =>
    matchesTask(t.judul, detail?.ringkasanPenugasan?.find(r => r.id === t.id)));
  const taskCount = quizzes.length + assignments.length;

  const pickerClasses: PickerClass[] = useMemo(() => groups.map((g) => ({ id: g.id, name: g.name, memberCount: g.memberCount })), [groups]);

  // STEP 6.9 HOTFIX — hook (useMemo) WAJIB di atas semua early return:
  // React error #310 terjadi bila jumlah hook berubah antar render
  // (list view 0 hook tambahan vs detail view 1). stream dihitung di sini.
  const stream = useMemo(() => {
    if (!detail) return [];
    const items: { id: string; kind: "pengumuman" | "tugas" | "materi"; date: string; node: unknown }[] = [
      ...(detail.pengumuman ?? []).map((p) => ({ id: `p-${p.id}`, kind: "pengumuman" as const, date: p.createdAt, node: p })),
      ...(detail.tugasQuiz ?? []).map((t) => ({ id: `q-${t.id}`, kind: "tugas" as const, date: t.assignedAt, node: t })),
      ...(detail.tugasPenugasan ?? []).map((p) => ({ id: `t-${p.id}`, kind: "tugas" as const, date: p.createdAt, node: p })),
      ...(detail.materis ?? []).map((m) => ({ id: `m-${m.id}`, kind: "materi" as const, date: m.createdAt, node: m })),
    ];
    return items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 40);
  }, [detail]);

  // ── Daftar kelas (tanpa kelas aktif) ────────────────────────────────────
  if (!activeGroup) {
    return (
      <div className="bc-classroom p-0 sm:p-4 md:p-6 lg:p-8">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-[var(--clr-text)]">Kelasku</h1>
              <p role="status" className="text-sm text-[var(--clr-text-2)] mt-1">
                {loading || error ? null : search.trim() ? `${filteredGroups.length} dari ${groups.length} kelas` : `${groups.length} kelas`}
              </p>
            </div>
            {groups.length > 0 && <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center">
              <div className="relative col-span-2 min-w-0 lg:w-60 lg:flex-none">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--clr-text-3)]" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} type="search" placeholder="Nama, tingkat, atau kode" className="bc-input !pl-10 text-sm" aria-label="Cari kelas" />
              </div>
              <button type="button" onClick={() => setShowCreate(true)} className="bc-btn-secondary min-h-11 text-sm shrink-0 justify-center">
                <Plus size={18} /> Buat Kelas
              </button>
              <button type="button" onClick={() => openComposer()} disabled={groups.length === 0} className="bc-btn-primary min-h-11 w-full justify-center text-sm shrink-0 sm:w-auto">
                <Plus size={18} /> Tambahkan
              </button>
            </div>}
          </div>


          {loading ? (
            <p className="text-sm text-[var(--clr-text-3)] text-center py-10">Memuat kelas...</p>
          ) : error ? (
            /* STEP 6.9 — error state manusiawi + tindakan (Coba Lagi) */
            <div className="bc-card bc-empty">
              <p className="text-sm font-bold text-[var(--clr-text)]">Kelas belum dapat dimuat.</p>
              <p className="text-xs text-[var(--clr-text-2)] mt-1">Periksa koneksi lalu coba lagi.</p>
              <button type="button" onClick={() => { setLoading(true); fetchGroups().finally(() => setLoading(false)); }} className="bc-btn-primary mt-4 text-sm mx-auto">
                <RotateCw size={16} /> Coba Lagi
              </button>
            </div>
          ) : groups.length > 0 && filteredGroups.length === 0 ? (
            <div className="bc-card bc-empty">
              <h2 className="text-lg font-bold text-[var(--clr-text)]">Kelas tidak ditemukan</h2>
              <p className="mt-1 text-sm text-[var(--clr-text-2)]">Coba nama, tingkat, atau kode kelas lain.</p>
              <Button type="button" variant="secondary" className="mt-4" onClick={() => setSearch("")}>
                Tampilkan semua kelas
              </Button>
            </div>
          ) : groups.length === 0 ? (
            <div className="bc-card bc-empty">
              <div className="w-16 h-16 rounded-2xl bg-[var(--clr-accent-soft)] text-[var(--clr-accent-strong)] flex items-center justify-center mx-auto mb-4">
                <GraduationCap size={30} />
              </div>
              <h2 className="text-lg font-bold text-[var(--clr-text)]">Belum ada kelas</h2>
              <p className="text-sm text-[var(--clr-text-2)] mt-1 max-w-sm mx-auto">
                Buat kelas pertamamu untuk mulai mengajar di BahasaCerdas.
              </p>
              <p className="text-xs text-[var(--clr-text-3)] mt-2">Materi · Tugas · Latihan · Pengumuman</p>
              <button type="button" onClick={() => setShowCreate(true)} className="bc-btn-primary mt-5 text-sm mx-auto">
                <Plus size={18} /> Buat Kelas
              </button>
            </div>
          ) : (
            <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))]">
              {filteredGroups.map((g) => (
                <div key={g.id} className={`bc-card min-w-0 flex flex-col overflow-hidden bc-class-tint-${stableClassTint(g.id)}`}>
                  <button type="button" data-return={`${g.id}-aktivitas`} onClick={() => openGroup(g)} aria-label={`Buka kelas ${g.name}`}
                    className="bc-class-header group flex-1 w-full p-4 text-left focus-visible:outline-offset-[-3px]">
                    <span className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--clr-text-2)]">
                      <span>Kelas {g.grade}</span>
                      <span className="inline-flex items-center gap-1"><Users size={14} /> {g.memberCount} siswa</span>
                    </span>
                    <span className="mt-3 flex items-center justify-between gap-2 text-lg font-bold text-[var(--clr-text)]">
                      <span className="min-w-0 [overflow-wrap:anywhere]">{g.name}</span>
                      <ArrowLeft size={18} className="shrink-0 rotate-180 motion-safe:transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>
                  <div className="grid grid-cols-3 gap-1 p-2" role="group" aria-label={`Pintasan ${g.name}`}>
                    {([["materi", "Materi", BookOpen], ["tugas", "Tugas", FileText], ["nilai", "Nilai", GraduationCap]] as const).map(([id, label, Icon]) => (
                      <Button key={id} type="button" variant="quiet" data-return={`${g.id}-${id}`} onClick={() => openGroup(g, id)}
                        aria-label={`${label} kelas ${g.name}`} className="!min-w-0 !h-auto !flex-col !gap-1 !px-1 !py-2 !text-xs">
                        <Icon size={17} aria-hidden="true" />{label}
                      </Button>
                    ))}
                  </div>
                  <div className="border-t border-[var(--clr-border)] px-4 py-3">
                    <div className="flex items-center gap-1">
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--clr-text-3)]">Kode Kelas</p>
                        <p className="bc-class-code break-all !text-base">{g.accessCode}</p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleCopy(g.accessCode); }}
                        className="grid min-h-11 min-w-11 place-items-center rounded-xl hover:bg-[var(--clr-surface-2)]"
                        aria-label={`Salin kode kelas ${g.name}`}
                      >
                        {copied === g.accessCode ? <CheckCircle2 size={17} /> : <ClipboardCopy size={17} />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setCodeGroup(g); }}
                        className="grid min-h-11 min-w-11 place-items-center rounded-xl hover:bg-[var(--clr-surface-2)]"
                        aria-label={`Lihat kode kelas ${g.name}`}
                      >
                        <QrCode size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setConfirmDelete(g); }}
                        className="grid min-h-11 min-w-11 place-items-center rounded-xl text-[var(--clr-text-3)] hover:bg-[var(--clr-surface-2)] hover:text-[var(--clr-danger)] ml-auto"
                        aria-label={`Hapus kelas ${g.name}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {groups.length > 0 && !search.trim() && <ClassShareCard variant="kelasku" />}
        </div>

        {toast && <Toast msg={toast} onClose={() => setToast(null)} />}

        {showCreate && (
          <CreateClassModal
            form={createForm}
            setForm={setCreateForm}
            creating={creating}
            error={error}
            onClose={() => { setShowCreate(false); setError(""); }}
            onSubmit={handleCreate}
          />
        )}

        {newGroupCode && (
          <NewClassCodeModal code={newGroupCode} onClose={() => setNewGroupCode(null)} />
        )}

        {confirmDelete && (
          <ConfirmDeleteModal
            name={confirmDelete.name}
            deleting={deleting}
            onCancel={() => setConfirmDelete(null)}
            onConfirm={confirmDeleteGroup}
          />
        )}

        {/* STEP 6.9B — modal kode kelas (Lihat Kode) */}
        {codeGroup && <ClassCodeModal group={codeGroup} onClose={() => setCodeGroup(null)} />}

        {/* Hapus tugas yang sudah dikirim */}
        {deleteTask && (
          <ConfirmTaskDeleteModal
            kind={deleteTask.kind}
            label={deleteTask.label}
            deleting={deletingTask}
            onCancel={() => setDeleteTask(null)}
            onConfirm={confirmDeleteTask}
          />
        )}

        <ClassroomComposer
          open={composerOpen}
          onClose={() => setComposerOpen(false)}
          groups={pickerClasses}
          onDelivered={(info) => { setSuccess(info); }}
        />

        {success && (
          <SuccessBanner info={success} onClose={() => setSuccess(null)} onView={() => setSuccess(null)} onAddAgain={() => { setSuccess(null); openComposer(lastClassIds.length ? lastClassIds : undefined); }} />
        )}
      </div>
    );
  }

  // ── Detail kelas ────────────────────────────────────────────────────────
  return (
    <div className="bc-classroom p-0 sm:p-4 md:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-5">
        <button type="button" ref={backButton} onClick={closeGroup} className="min-h-11 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--clr-text-2)] hover:text-[var(--clr-accent-strong)]">
          <ArrowLeft size={16} /> Kelasku
        </button>

        {/* STEP 6.11 — hero: satu primary action, identitas kelas via stableClassTint */}
        <div className={`bc-card p-4 sm:p-5 md:p-6 bc-class-tint-${stableClassTint(activeGroup.id)}`}>
          <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wide px-2.5 py-1 rounded-full" style={{ color: "var(--class-accent)", background: "var(--class-soft)" }}>
                Kelas {activeGroup.grade}
              </span>
              <h1 className="text-2xl md:text-[28px] font-bold text-[var(--clr-text)] mt-2 [overflow-wrap:anywhere]">{activeGroup.name}</h1>
              <p className="flex flex-wrap items-center gap-1.5 text-sm text-[var(--clr-text-2)] mt-1">
                <Users size={14} /> {detail?.stats?.totalMurid ?? activeGroup.memberCount} siswa
                {detail && (detail.stats?.tugasAktif ?? 0) > 0 && (
                  <span className="ml-2 inline-flex items-center gap-1 text-[var(--clr-warning)] font-semibold">
                    <FileText size={13} /> {detail.stats?.tugasAktif ?? 0} tugas aktif
                  </span>
                )}
              </p>
            </div>
            <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center sm:gap-3 shrink-0">
              {/* Kode kelas first-class: Salin · Lihat Kode (modal: WhatsApp) · Perbarui */}
              <div className="flex w-full items-center gap-1 bg-[var(--clr-surface-2)] border border-[var(--clr-border)] rounded-xl px-3 py-2 sm:w-auto sm:gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--clr-text-3)]">Kode Kelas</p>
                  <code className="bc-class-code break-all !text-lg">{activeGroup.accessCode}</code>
                </div>
                <button type="button" onClick={() => handleCopy(activeGroup.accessCode)} aria-label="Salin kode kelas" className="grid min-h-10 min-w-10 place-items-center rounded-lg text-[var(--clr-text-3)] hover:bg-[var(--clr-surface)] hover:text-[var(--clr-accent-strong)]">
                  {copied === activeGroup.accessCode ? <CheckCircle2 size={16} className="text-[var(--clr-success)]" /> : <ClipboardCopy size={16} />}
                </button>
                <button type="button" onClick={() => setCodeGroup(activeGroup)} aria-label="Lihat kode kelas" className="grid min-h-10 min-w-10 place-items-center rounded-lg text-[var(--clr-text-3)] hover:bg-[var(--clr-surface)] hover:text-[var(--clr-accent-strong)]">
                  <QrCode size={16} />
                </button>
                <button type="button" onClick={() => handleRefreshCode(activeGroup.id)} aria-label="Perbarui kode kelas" className="grid min-h-10 min-w-10 place-items-center rounded-lg text-[var(--clr-text-3)] hover:bg-[var(--clr-surface)] hover:text-[var(--clr-accent-strong)]">
                  <RotateCw size={15} />
                </button>
              </div>
              <button type="button" onClick={() => openComposer(activeGroup ? [activeGroup.id] : undefined)} className="bc-btn-primary min-h-11 w-full justify-center text-sm shrink-0 sm:w-auto">
                <Plus size={18} /> Tambahkan
              </button>
            </div>
          </div>

          <div role="group" aria-label="Menu kelas" className="mt-4 flex flex-wrap gap-1.5">
            {([["aktivitas", "Aktivitas", null], ["materi", "Materi", BookOpen], ["tugas", "Tugas", FileText], ["nilai", "Nilai", GraduationCap], ["orang", "Orang", Users]] as [TabId, string, typeof BookOpen | null][]).map(([id, label, Icon]) => (
              <button key={id} type="button" onClick={() => setTab(id)} className={`bc-chip ${tab === id ? "bc-chip-active" : ""} !min-h-11 flex flex-auto justify-center items-center gap-1.5 !px-2`} aria-pressed={tab === id}>
                {Icon && <Icon size={15} />}
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* JUMPA — Mulai/Jadwalkan, ruang berlangsung, jadwal, kehadiran (tersembunyi bila NEXT_PUBLIC_JUMPA_ENABLED mati) */}
        {tab === "aktivitas" && <KelasJumpaPanel groupId={activeGroup.id} role="GURU" />}

        {tab === "aktivitas" && detail && <TodayView detail={detail} lastClassIds={lastClassIds} groupId={activeGroup.id} onKirimLagi={(ids) => openComposer(ids)} onReview={setReviewPenugasan} />}

        {detailLoading && !detail ? (
          <p className="text-sm text-[var(--clr-text-3)] text-center py-10">Memuat kelas...</p>
        ) : !detail ? (
          <div role="alert" className="bc-card p-5 text-sm text-bc-text">
            Data kelas belum tersedia.
            <button type="button" className="bc-btn-secondary mt-3 min-h-11" onClick={() => loadDetail(activeGroup.id)}>Coba lagi</button>
          </div>
        ) : tab === "aktivitas" && detail ? (
          <div className="space-y-3">
            {/* STEP 6.11 — pembuatan pengumuman lewat satu pintu: + Tambahkan → Pengumuman
                (ClassroomComposer.ContentTypePicker). Form inline permanen dihapus.
                Edit pengumuman tetap lewat EditPengumumanModal (PATCH). */}
            {stream.length === 0 ? (
              <div className="bc-card bc-empty">
                <div className="w-16 h-16 rounded-2xl bg-[var(--clr-accent-soft)] text-[var(--clr-accent-strong)] flex items-center justify-center mx-auto mb-4">
                  <Plus size={28} />
                </div>
                <h2 className="text-lg font-bold text-[var(--clr-text)]">Belum ada aktivitas</h2>
                <p className="text-sm text-[var(--clr-text-2)] mt-1 max-w-sm mx-auto">
                  Mulai kelasmu dengan memberikan materi, tugas, latihan, atau pengumuman.
                </p>
                <button type="button" onClick={() => openComposer(activeGroup ? [activeGroup.id] : undefined)} className="bc-btn-primary mt-5 text-sm mx-auto">
                  <Plus size={18} /> Tambahkan
                </button>
              </div>
            ) : (
              stream.map((item) => (
                <StreamCard
                  key={item.id}
                  item={item}
                  progress={
                    item.kind === "tugas"
                      ? (detail.ringkasanPenugasan ?? []).find((x) => x.id === (item.node as DetailData["tugasPenugasan"][number]).id)
                      : (detail.ringkasanQuiz ?? []).find((x) => x.id === (item.node as DetailData["tugasQuiz"][number]).id)
                  }
                  groupId={activeGroup.id}
                  onReview={setReviewPenugasan}
                  onDeleteTask={(t) => setDeleteTask(t)}
                  onEditPengumuman={setEditPengumuman}
                  onPin={togglePin}
                  onDeletePengumuman={deletePengumuman}
                  pinBusyId={pinBusyId}
                />
              ))
            )}
          </div>
        ) : tab === "materi" && detail ? (
          (detail.materis ?? []).length === 0 ? (
            <div className="bc-card bc-empty">
              <p className="text-sm font-bold text-[var(--clr-text)]">Belum ada materi</p>
              <p className="text-xs text-[var(--clr-text-2)] mt-1">Bagikan materi pertama dengan tombol + Tambahkan.</p>
              <button type="button" onClick={() => openComposer(activeGroup ? [activeGroup.id] : undefined)} className="bc-btn-primary mt-4 text-sm mx-auto">
                <Plus size={17} /> Tambahkan Materi
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {(detail.materis ?? []).map((m) => (
                <div key={m.id} className="bc-card p-4 flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[var(--clr-accent-soft)] text-[var(--clr-accent-strong)] flex items-center justify-center shrink-0"><BookOpen size={18} /></span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-[var(--clr-text)] [overflow-wrap:anywhere]">{m.materi.title}</p>
                    {m.materi.description && <p className="text-xs text-[var(--clr-text-3)] whitespace-pre-line [overflow-wrap:anywhere]">{m.materi.description}</p>}
                  </div>
                  <span className="text-xs text-[var(--clr-text-3)] shrink-0">{new Date(m.createdAt).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</span>
                </div>
              ))}
            </div>
          )
        ) : tab === "tugas" && detail ? (
          <div className="space-y-4">
            {(detail.tugasQuiz ?? []).length === 0 && (detail.tugasPenugasan ?? []).length === 0 ? (
              <div className="bc-card bc-empty">
                <p className="text-sm font-bold text-[var(--clr-text)]">Belum ada tugas</p>
                <p className="text-xs text-[var(--clr-text-2)] mt-1">Berikan tugas pertama dengan tombol + Tambahkan.</p>
                <button type="button" onClick={() => openComposer(activeGroup ? [activeGroup.id] : undefined)} className="bc-btn-primary mt-4 text-sm mx-auto">
                  <Plus size={17} /> Tambahkan Tugas
                </button>
              </div>
            ) : (
              <>
                <div className="bc-card grid gap-3 p-4 lg:grid-cols-2">
                  <label className="min-w-0 text-sm font-semibold text-bc-text">
                    Cari tugas
                    <input type="search" className="bc-input mt-1 min-h-11 w-full" placeholder="Judul tugas atau kuis"
                      value={taskQuery} onChange={event => setTaskQuery(event.target.value)} />
                  </label>
                  <label className="min-w-0 text-sm font-semibold text-bc-text">
                    Pengumpulan
                    <select className="bc-input mt-1 min-h-11 w-full" value={taskFilter} onChange={event => setTaskFilter(event.target.value)}>
                      <option value="all">Semua tugas</option>
                      <option value="waiting">Belum semua mengumpulkan</option>
                      <option value="received">Ada yang mengumpulkan</option>
                    </select>
                  </label>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm lg:col-span-2">
                    <span role="status">{taskCount ? taskCount + " tugas dan kuis" : "Tidak ada tugas yang cocok."}</span>
                    {(taskQuery || taskFilter !== "all") && <button type="button" className="bc-btn-secondary min-h-11"
                      onClick={() => { setTaskQuery(""); setTaskFilter("all"); }}>Hapus filter</button>}
                  </div>
                </div>
                {quizzes.map((t) => {
                  const r = (detail.ringkasanQuiz ?? []).find((x) => x.id === t.id);
                  return (
                  <div key={t.id} className="bc-card p-4 flex flex-wrap items-center gap-2 sm:gap-3">
                    <span className="w-10 h-10 rounded-xl bg-[var(--clr-violet-soft)] text-[var(--clr-violet)] flex items-center justify-center shrink-0"><FileText size={18} /></span>
                    <div className="min-w-0 basis-[calc(100%-4rem)] grow lg:basis-56">
                      <p className="text-sm font-bold text-[var(--clr-text)] [overflow-wrap:anywhere]">{t.quiz.title}</p>
                      <p className="text-xs text-[var(--clr-text-3)]">
                        {t.dueDate ? `Tenggat ${new Date(t.dueDate).toLocaleDateString("id-ID", { day: "numeric", month: "short" })} · ` : ""}
                        {t._count.submissions} dikumpulkan
                      </p>
                      {r && <RingkasanChips r={r} />}
                    </div>
                    <a href={`/guru/kuis/${t.quiz.id}/results?from=kelasku&groupId=${activeGroup.id}`} className="bc-btn-secondary min-h-11 text-xs">Lihat Pengumpulan</a>
                    <ShareTaskButton taskType="QUIZ" quizId={t.quiz.id} groupId={activeGroup.id} />
                    <button
                      type="button"
                      onClick={() => setDeleteTask({ kind: "latihan", id: t.quiz.id, label: t.quiz.title })}
                      className="text-[var(--clr-text-3)] hover:text-[var(--clr-danger)] min-h-11 min-w-11 p-2 shrink-0"
                      aria-label={`Hapus latihan ${t.quiz.title}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  );
                })}
                {assignments.map((p) => {
                  const r = (detail.ringkasanPenugasan ?? []).find((x) => x.id === p.id);
                  return (
                  <div key={p.id} className="bc-card p-4 flex flex-wrap items-center gap-2 sm:gap-3">
                    <span className="w-10 h-10 rounded-xl bg-[var(--clr-violet-soft)] text-[var(--clr-violet)] flex items-center justify-center shrink-0"><BookOpen size={18} /></span>
                    <div className="min-w-0 basis-[calc(100%-4rem)] grow lg:basis-56">
                      <p className="text-sm font-bold text-[var(--clr-text)] [overflow-wrap:anywhere]">{p.judul}</p>
                      <p className="text-xs text-[var(--clr-text-3)]">
                        {p.jenis === "KUIS" ? "Latihan · " : "Tugas · "}
                        {p.tenggat ? `tenggat ${new Date(p.tenggat).toLocaleDateString("id-ID", { day: "numeric", month: "short" })} · ` : ""}
                        {p._count.submissions} mengerjakan
                      </p>
                      {r && <RingkasanChips r={r} />}
                    </div>
                    <button type="button" onClick={() => setReviewPenugasan(p)} className="bc-btn-secondary min-h-11 text-xs">Lihat Pengumpulan</button>
                    <ShareTaskButton taskType="PENUGASAN" penugasanId={p.id} groupId={activeGroup.id} />
                    <button
                      type="button"
                      onClick={() => setDeleteTask({ kind: "penugasan", id: p.id, label: p.judul })}
                      className="text-[var(--clr-text-3)] hover:text-[var(--clr-danger)] min-h-11 min-w-11 p-2 shrink-0"
                      aria-label={`Hapus tugas ${p.judul}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  );
                })}
                <div className="flex flex-wrap gap-2 pt-1">
                  <a href="/guru/tugas-murid" className="bc-btn-secondary min-h-10 text-xs">Lihat & nilai pengumpulan</a>
                </div>
              </>
            )}
          </div>
        ) : tab === "nilai" && detail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="bc-card p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--clr-text-3)]">Rata-rata Nilai</p>
                <p className="text-3xl font-bold text-[var(--clr-text)] mt-1">{detail.stats?.nilaiRata ?? "—"}</p>
                {detail.stats?.nilaiRata == null && (
                  <p className="text-xs text-[var(--clr-text-3)] mt-1">Belum ada nilai. Nilai muncul setelah tugas dinilai.</p>
                )}
              </div>
              <div className="bc-card p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--clr-text-3)]">Nilai tercatat</p>
                <p className="text-3xl font-bold text-[var(--clr-text)] mt-1">{penilaianStats?.totalNilai ?? "—"}</p>
              </div>
            </div>

            {penilaianStats && (
              <div className="bc-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h4 className="text-sm font-bold text-[var(--clr-text)]">Ringkasan Penilaian</h4>
                  <a href="/guru/penilaian" className="bc-btn-secondary min-h-10 text-xs py-2 px-3">Buka Penilaian →</a>
                </div>
                {penilaianStats.rataKategoris && Object.keys(penilaianStats.rataKategoris).length > 0 ? (
                  <div className="space-y-2">
                    {Object.entries(penilaianStats.rataKategoris).map(([nama, skor]: [string, any]) => (
                      <div key={nama} className="flex items-center gap-3 justify-between [overflow-wrap:anywhere] text-xs">
                        <span className="text-[var(--clr-text-2)]">{nama}</span>
                        <span className={`font-semibold ${skor >= 80 ? "text-[var(--clr-accent)]" : skor >= 60 ? "text-[var(--clr-warning)]" : "text-[var(--clr-danger)]"}`}>
                          {skor}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--clr-text-3)]">Belum ada kategori penilaian. Atur di halaman Penilaian.</p>
                )}
                {penilaianStats.belumDinilai > 0 && (
                  <p className="mt-3 text-sm font-medium text-[var(--clr-text)]">{penilaianStats.belumDinilai} nilai belum diisi</p>
                )}
              </div>
            )}

            <ClassInsight key={activeGroup.id} groupId={activeGroup.id} members={detail.members ?? []} />
            <div className="flex flex-wrap gap-2">
              <a href="/guru/penilaian" className="bc-btn-secondary min-h-10 text-xs">Buka Penilaian</a>
              <a href={"/guru/gradebook?" + new URLSearchParams({ groupId: activeGroup.id })} className="bc-btn-secondary min-h-10 text-xs">Buka Buku Nilai kelas ini</a>
            </div>
          </div>
        ) : tab === "orang" && detail ? (
          <div className="space-y-3">
            <div className="bc-card p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-bold text-[var(--clr-text)]">Anggota Kelas</p>
                <p className="text-xs text-[var(--clr-text-2)] mt-0.5">
                  {detail.members?.length ?? 0} siswa tergabung di kelas ini
                </p>
              </div>
              <a href="/guru/data-siswa" className="bc-btn-secondary min-h-10 w-full justify-center text-xs shrink-0 sm:w-auto">Kelola Data Siswa</a>
            </div>
            {(!detail.members || detail.members.length === 0) ? (
              <div className="bc-card bc-empty">
                <div className="w-14 h-14 rounded-2xl bg-[var(--clr-accent-soft)] text-[var(--clr-accent-strong)] flex items-center justify-center mx-auto mb-3">
                  <Users size={24} />
                </div>
                <p className="text-sm font-bold text-[var(--clr-text)]">Belum ada anggota</p>
                <p className="text-xs text-[var(--clr-text-2)] mt-1 max-w-xs mx-auto">
                  Bagikan kode kelas agar siswa bisa bergabung.
                </p>
              </div>
            ) : (
              <div className="grid gap-2">
                <Input variant="bc" type="search" value={memberQuery} onChange={e => setMemberQuery(e.target.value)}
                  placeholder="Nama atau nomor absen" aria-label="Cari anggota kelas berdasarkan nama atau nomor absen" />
                {memberQuery.trim() && (
                  <div className="flex items-center justify-between gap-2">
                    <span role="status" className="text-sm text-bc-text-2">
                      {members.length === 0 ? "Anggota tidak ditemukan." : `${members.length} dari ${detail.members.length} anggota`}
                    </span>
                    <Button type="button" variant="quiet" onClick={() => setMemberQuery("")}>Hapus pencarian</Button>
                  </div>
                )}
                {members.map((m) => (
                  <div key={m.id} className="bc-card p-3.5 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-violet-400 to-purple-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
                      {(m.fullName || "??").slice(0, 2).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-[var(--clr-text)] [overflow-wrap:anywhere]">{m.fullName}</p>
                        {m.attendanceNumber && (
                          <span className="text-[11px] font-medium text-[var(--clr-accent-strong)] bg-[var(--clr-accent-soft)] rounded-full px-1.5 py-0.5 shrink-0">
                            #{m.attendanceNumber}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5 text-xs text-bc-text-2">
                        <span>Tingkat {m.level || 1}</span>
                        {(m.streak ?? 0) > 0 && <span>{m.streak} hari beruntun</span>}
                        {m.lastActiveAt && (
                          <span>Aktif {new Date(m.lastActiveAt).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-[var(--clr-accent-strong)]">{(m.xp || 0).toLocaleString()}</p>
                      <p className="text-[11px] text-[var(--clr-text-3)]">XP</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRemoveMember({ id: m.id, name: m.fullName || "Murid ini" })}
                      className="bc-btn-secondary min-h-10 px-2.5 text-[var(--clr-danger)] hover:border-[var(--clr-danger)] gap-1.5"
                      aria-label={`Keluarkan ${m.fullName || "murid"} dari kelas`}
                      title="Keluarkan dari kelas"
                    >
                      <UserMinus size={16} />
                      <span className="hidden sm:inline text-xs font-semibold">Keluarkan</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {reviewPenugasan && (
          <SubmissionReview penugasanId={reviewPenugasan.id} groupId={activeGroup.id} onClose={() => setReviewPenugasan(null)} onGraded={() => loadDetail(activeGroup.id)} />
        )}

        {toast && <Toast msg={toast} onClose={() => setToast(null)} />}

        {removeMember && (
          <ConfirmRemoveMemberModal
            name={removeMember.name}
            removing={removingMember}
            onCancel={() => { if (!removingMember) setRemoveMember(null); }}
            onConfirm={confirmRemoveMember}
          />
        )}

        {/* STEP 6.11 — modal edit pengumuman (sheet) + modal kode kelas (Lihat Kode di hero) */}
        {editPengumuman && (
          <EditPengumumanModal
            pengumuman={editPengumuman}
            onClose={() => setEditPengumuman(null)}
            onSaved={() => { setEditPengumuman(null); loadDetail(activeGroup.id); }}
          />
        )}
        {codeGroup && <ClassCodeModal group={codeGroup} onClose={() => setCodeGroup(null)} />}

        {/* Hapus tugas yang sudah dikirim — dirender juga di cabang DETAIL
            (tombol hapus berada di tab Tugas & stream Aktivitas). */}
        {deleteTask && (
          <ConfirmTaskDeleteModal
            kind={deleteTask.kind}
            label={deleteTask.label}
            deleting={deletingTask}
            onCancel={() => setDeleteTask(null)}
            onConfirm={confirmDeleteTask}
          />
        )}

        <ClassroomComposer
          open={composerOpen}
          onClose={() => setComposerOpen(false)}
          groups={pickerClasses}
          initialClassIds={activeGroup ? [activeGroup.id, ...(composerInitial ?? [])] : composerInitial}
          onDelivered={(info) => { setSuccess(info); setLastClassIds(readLastClassIds()); if (activeGroup) loadDetail(activeGroup.id); }}
        />

        {success && <SuccessBanner info={success} onClose={() => setSuccess(null)} onView={() => setSuccess(null)} onAddAgain={() => { setSuccess(null); openComposer(lastClassIds.length ? lastClassIds : undefined); }} />}
      </div>
    </div>
  );
}

/* ── Sub-komponen presentasi ────────────────────────────────────────────── */

/** STEP 6.2 — ringkasan "✓ sudah · ◷ sedang · — belum" (bahasa manusiawi). */
function RingkasanChips({ r }: { r: { sudah: number; sedang: number; belum: number } }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1.5 text-xs">
      <span className="text-[var(--clr-success)] font-semibold">✓ {r.sudah} sudah mengumpulkan</span>
      {r.sedang > 0 && <span className="text-[var(--clr-warning)] font-semibold">◷ {r.sedang} sedang mengerjakan</span>}
      {r.belum > 0 && <span className="text-[var(--clr-text-3)] font-semibold">— {r.belum} belum mengerjakan</span>}
    </span>
  );
}

/** STEP 6.4 — "Hari Ini di Kelas X": kondisi kelas dalam beberapa detik.
 *  STEP 6.11 — tanpa tombol tambah (primary action hanya di hero). */
function TodayView({ detail, lastClassIds, groupId, onKirimLagi, onReview }: {
  detail: DetailData;
  lastClassIds: string[];
  groupId: string;
  onKirimLagi: (ids: string[]) => void;
  onReview: (p: DetailData["tugasPenugasan"][number]) => void;
}) {
  const active = [
    ...(detail.tugasPenugasan ?? []).map((p) => {
      const r = (detail.ringkasanPenugasan ?? []).find((x) => x.id === p.id);
      return { id: p.id, judul: p.judul, jenis: "tugas" as const, sudah: r?.sudah ?? 0, belum: r?.belum ?? 0, total: detail.stats?.totalMurid ?? 0 };
    }),
    ...(detail.tugasQuiz ?? []).map((t) => {
      const r = (detail.ringkasanQuiz ?? []).find((x) => x.id === t.id);
      return { id: t.id, judul: t.quiz.title, jenis: "latihan" as const, sudah: r?.sudah ?? 0, belum: r?.belum ?? 0, total: detail.stats?.totalMurid ?? 0 };
    }),
  ];

  const perluPerhatian = active.filter((a) => a.belum > 0);

  return (
    <div className="bc-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-[var(--clr-text)]">Hari Ini</p>
          <p className="text-xs text-[var(--clr-text-2)] mt-0.5">
            {active.length === 0
              ? "Belum ada aktivitas berjalan."
              : `${active.length} aktivitas sedang berjalan`}
          </p>
        </div>
      </div>

      {/* STEP 6.4/6.5 — "Perlu perhatian" didahulukan (server-derived, tanpa AI) */}
      {perluPerhatian.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--clr-text-3)]">Perlu perhatian</p>
          {perluPerhatian.slice(0, 3).map((a) => (
            <div key={a.id} className="flex items-center gap-2">
              <p className="text-xs text-[var(--clr-text)] flex-1 min-w-0 truncate">
                <strong>{a.belum} siswa belum {a.jenis === "tugas" ? "mengumpulkan" : "mengerjakan"}</strong> · {a.judul}
              </p>
              {a.jenis === "tugas" ? (
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => { const p = detail.tugasPenugasan.find((x) => x.id === a.id); if (p) onReview(p); }} className="bc-chip min-h-10 px-3 text-xs shrink-0">Lihat Pengumpulan</button>
                  {(() => { const p = detail.tugasPenugasan.find((x) => x.id === a.id); return p ? <ShareTaskButton taskType="PENUGASAN" penugasanId={p.id} groupId={groupId} /> : null; })()}
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  {(() => { const t = detail.tugasQuiz.find((x) => x.id === a.id); return t ? <a href={`/guru/kuis/${t.quiz.id}/results?from=kelasku&groupId=${groupId}`} className="bc-chip min-h-10 px-3 text-xs shrink-0">Lihat Hasil</a> : null; })()}
                  {(() => { const t = detail.tugasQuiz.find((x) => x.id === a.id); return t ? <ShareTaskButton taskType="QUIZ" quizId={t.quiz.id} groupId={groupId} /> : null; })()}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {perluPerhatian.length === 0 && active.length > 0 && (
        <p className="text-xs text-[var(--clr-text-2)]">Semua aktivitas berjalan baik. Tidak ada yang perlu kamu tindak lanjuti.</p>
      )}

      {active.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--clr-text-3)]">Sedang berjalan</p>
          {active.slice(0, 3).map((a) => (
            <div key={a.id} className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg bg-[var(--clr-violet-soft)] text-[var(--clr-violet)] flex items-center justify-center shrink-0">
                {a.jenis === "tugas" ? <FileText size={15} /> : <GraduationCap size={15} />}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[var(--clr-text)] truncate">{a.judul}</p>
                <p className="text-xs text-[var(--clr-text-3)]">
                  {a.sudah} dari {a.total} {a.jenis === "tugas" ? "sudah mengumpulkan" : "sudah mengerjakan"}
                  {a.belum > 0 && <span className="text-[var(--clr-warning)] font-semibold"> · {a.belum} belum</span>}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* STEP 6.5 — "Kirim lagi" (pilihan kelas terakhir, tanpa state global) */}
      {lastClassIds.length > 0 && (
        <div className="border-t border-[var(--clr-border)] pt-3 flex items-center gap-2">
          <p className="text-xs text-[var(--clr-text-2)] flex-1 min-w-0">
            Terakhir kamu mengirim ke <strong>{lastClassIds.length} kelas</strong>. Kirim lagi ke kelas yang sama?
          </p>
          <button type="button" onClick={() => onKirimLagi(lastClassIds)} className="bc-chip min-h-10 px-3 text-xs shrink-0">Kirim Lagi</button>
        </div>
      )}
    </div>
  );
}

const CATEGORY_LABEL: Record<string, string> = {
  STRONG: "Kuat",
  DEVELOPING: "Berkembang",
  WEAK: "Perlu diperkuat",
  BELUM_CUKUP_DATA: "Belum cukup data",
};

/** STEP 6.9B — warna kelas DETERMINISTIK dari class id (djb2 hash → index).
 *  Kelas yang sama selalu mendapat warna yang sama (tanpa Math.random). */
function stableClassTint(id: string): number {
  let hash = 5381;
  for (let i = 0; i < id.length; i++) hash = ((hash << 5) + hash + id.charCodeAt(i)) | 0;
  return Math.abs(hash) % 8;
}

/** STEP 6.9B — message WhatsApp otomatis (frontend; tanpa backend).
 *  Join URL memakai canonical site config (NEXT_PUBLIC_SITE_URL). */
function waShareUrl(name: string, code: string): string {
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://bahasacerdas.com";
  const text = [
    "Halo, silakan bergabung ke kelas BahasaCerdas saya.",
    "",
    `Kelas: ${name}`,
    `Kode Kelas: ${code}`,
    "",
    "Gunakan kode tersebut untuk bergabung ke kelas.",
    `Bergabung: ${site}/murid/gabung-kelas`,
  ].join("\n");
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

type LearningInsight = {
  mode: "KELAS" | "MURID";
  muridDenganEvidence?: number;
  totalMurid?: number;
  followup?: ClassFollowupSummary;
  skills: { skill: string; label: string; attempts: number; accuracy: number | null; category: string; learnersMeasured?: number }[];
};

function ClassInsight({ groupId, members }: { groupId: string; members: DetailData["members"] }) {
  const [selected, setSelected] = useState("");
  const member = members.find((item) => item.id === selected);
  return (
    <Card variant="surface" className="min-w-0 space-y-3 p-4 text-sm text-bc-text [overflow-wrap:anywhere]">
      <h4 className="font-bold">Perkembangan Kelas</h4>
      <label className="block min-w-0">
        <span className="text-xs font-semibold">Lihat hasil latihan</span>
        <Select className="mt-1 w-full min-w-0 max-w-full" value={member?.id ?? ""} onChange={(event) => setSelected(event.target.value)}>
          <option value="">Ringkasan kelas</option>
          {members.map((item) => (
            <option key={item.id} value={item.id}>
              {item.attendanceNumber ? "#" + item.attendanceNumber + " · " : ""}{item.fullName}
            </option>
          ))}
        </Select>
      </label>
      {member && <p className="font-semibold">{member.fullName}</p>}
      <InsightResults key={member?.id ?? ""} groupId={groupId} muridId={member?.id} members={members} onSelect={setSelected} />
      <p className="text-xs text-bc-text-2">Data mencakup latihan di seluruh BahasaCerdas, termasuk di luar kelas ini. Guru tetap menentukan nilai.</p>
    </Card>
  );
}

function InsightResults({ groupId, muridId, members, onSelect }: {
  groupId: string;
  muridId?: string;
  members: DetailData["members"];
  onSelect: (id: string) => void;
}) {
  const [data, setData] = useState<LearningInsight | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    const query = muridId ? "?" + new URLSearchParams({ muridId }) : "";
    fetch(`/api/guru/kelasku/${groupId}/insight${query}`, { signal: request.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const result: LearningInsight = await response.json();
        if (result.mode !== (muridId ? "MURID" : "KELAS") || !Array.isArray(result.skills)) throw new Error();
        if (!request.signal.aborted) setData(result);
      })
      .catch(() => { if (!request.signal.aborted) setFailed(true); });
    return () => request.abort();
  }, [groupId, muridId, retry]);

  if (failed) return (
    <div className="space-y-2">
      <p role="alert">Hasil latihan belum bisa dimuat.</p>
      <Button type="button" variant="secondary" onClick={() => { setFailed(false); setRetry((n) => n + 1); }}>Coba lagi</Button>
    </div>
  );
  if (!data) return <p role="status">Memuat hasil latihan…</p>;
  const personalSignal = data.mode === "MURID" ? data.followup?.followups[0] : undefined;

  // The class endpoint returns percentages, the individual endpoint returns ratios.
  const rows = data.skills.map((skill) => {
    const ready = skill.accuracy != null && Number.isFinite(skill.accuracy)
      && skill.attempts >= DIAGNOSTIC_CONFIDENT_MIN_ATTEMPTS && ["STRONG", "DEVELOPING", "WEAK"].includes(skill.category);
    const percent = ready && skill.accuracy != null ? Math.round(skill.accuracy * (data.mode === "MURID" ? 100 : 1)) : null;
    return { ...skill, percent };
  });
  const focus = rows.filter((row) => row.percent != null).sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0))[0];

  return (
    <div className="space-y-4">
      {data.mode === "KELAS" ? (
        <>
          <p className="text-xs text-bc-text-2">Ada bukti latihan dari {data.muridDenganEvidence} murid. Rata-rata per keterampilan memakai murid dengan minimal {DIAGNOSTIC_CONFIDENT_MIN_ATTEMPTS} jawaban.</p>
          {data.followup && <FollowupPanel summary={data.followup} total={data.totalMurid ?? members.length} members={members} onSelect={onSelect} />}
          <h5 className="font-semibold">Ringkasan keterampilan</h5>
        </>
      ) : personalSignal ? (
        <div className="rounded-bc-sm bg-bc-surface-2 p-3 space-y-1">
          <p className="font-semibold">Saran pendampingan</p>
          <FollowupMessage signal={personalSignal} />
          <Button type="button" variant="secondary" onClick={() => onSelect("")}>Kembali ke ringkasan kelas</Button>
        </div>
      ) : (
        <div className="rounded-xl bg-bc-surface-2 p-3">
          <p className="font-semibold">Saran pendampingan{focus ? " · " + focus.label : ""}</p>
          <p className="mt-1 text-bc-text-2">
            {!focus ? "Kumpulkan sedikitnya " + DIAGNOSTIC_CONFIDENT_MIN_ATTEMPTS + " jawaban pada satu keterampilan sebelum menarik kesimpulan."
              : focus.category === "STRONG" ? "Berikan contoh baru. Minta murid menjelaskan cara memilih jawaban dan alasan menolak pilihan lain."
              : focus.category === "DEVELOPING" ? "Minta murid membandingkan dua pilihan jawaban, lalu menunjukkan petunjuk yang mendukung pilihannya."
              : "Bahas satu soal bersama. Tunjukkan petunjuk kunci, lalu minta murid mencoba soal serupa tanpa bantuan."}
          </p>
        </div>
      )}
      {data.followup?.progress && <PracticeProgressPanel progress={data.followup.progress} examined={data.followup.examined} individual={data.mode === "MURID"} />}
      {!rows.length && <p role="status" className="text-bc-text-2">Belum ada hasil yang terukur.</p>}
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.skill} className="space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2">
              <span className="font-semibold">{row.label}</span>
              <span className="text-xs tabular-nums text-bc-text-2">{row.attempts} jawaban{row.learnersMeasured != null ? ` · ${row.learnersMeasured} murid terukur` : ""}</span>
            </div>
            <p className="text-xs text-bc-text-2">{row.percent == null ? CATEGORY_LABEL.BELUM_CUKUP_DATA : `${row.percent}% · ${CATEGORY_LABEL[row.category]}`}</p>
            {row.percent != null && (
              <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-bc-surface-2">
                <div className="h-full rounded-full bg-bc-accent" style={{ width: `${row.percent}%` }} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PracticeProgressPanel({ progress, examined, individual }: { progress: PracticeProgress; examined: number; individual: boolean }) {
  const percent = (correct: number, attempts: number) => Math.round(correct / attempts * 100);
  return (
    <section aria-label="Perbandingan hasil latihan" className="space-y-3 rounded-bc-sm bg-bc-surface-2 p-3">
      <h5 className="font-semibold">Perbandingan hasil latihan</h5>
      <p className="text-xs text-bc-text-2">Maksimal 10 jawaban terakhir dibanding seluruh jawaban sebelumnya pada keterampilan yang sama. Minimal 5 jawaban pada masing-masing bagian, dengan latihan terakhir dalam {RECENT_EVIDENCE_DAYS} hari.</p>
      {!individual && (
        <p className="text-sm font-medium">
          {progress.learnersCompared} dari {examined} anggota yang diperiksa memiliki data pembanding.
        </p>
      )}
      {progress.skillsCompared === 0 ? (
        <p className="text-bc-text-2">Belum cukup bukti untuk membandingkan hasil. Lanjutkan latihan agar perubahan dapat ditinjau.</p>
      ) : individual ? (
        <ul className="divide-y divide-bc-line">
          {progress.details?.map((row) => (
            <li key={row.skill} className="py-3 space-y-1">
              <p className="font-semibold">{row.label}</p>
              <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-bc-text-2">Sebelumnya</dt>
                  <dd className="font-medium tabular-nums">{row.previousCorrect}/{row.previousAttempts} benar · {percent(row.previousCorrect, row.previousAttempts)}%</dd>
                </div>
                <div>
                  <dt className="text-xs text-bc-text-2">Terakhir</dt>
                  <dd className="font-medium tabular-nums">{row.latestCorrect}/{row.latestAttempts} benar · {percent(row.latestCorrect, row.latestAttempts)}%</dd>
                </div>
              </dl>
              <p className="text-xs text-bc-text-2">
                {row.direction === "HIGHER" ? "Hasil lebih tinggi" : row.direction === "LOWER" ? "Hasil lebih rendah" : "Perubahan kecil"} · {row.deltaPoints > 0 ? "+" : ""}{row.deltaPoints.toLocaleString("id-ID")} poin persentase
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {[["Lebih tinggi", progress.higher], ["Perubahan kecil", progress.similar], ["Lebih rendah", progress.lower]].map(([label, count]) => (
              <div key={label} className="min-w-0 rounded-bc-sm bg-bc-surface p-3">
                <dt className="text-xs text-bc-text-2">{label}</dt>
                <dd className="font-semibold tabular-nums">{count}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-bc-text-2">{progress.skillsCompared} perbandingan keterampilan. Satu murid dapat memiliki beberapa perbandingan. Perubahan kecil berarti selisih kurang dari 10 poin persentase.</p>
        </>
      )}
      <p className="text-xs text-bc-text-2">Hasil ini bersifat deskriptif karena tingkat kesulitan soal dapat berbeda. Perbandingan tidak membuktikan dampak pendampingan guru.</p>
    </section>
  );
}

function FollowupMessage({ signal }: { signal: LearningFollowup }) {
  const evidence = signal.attempts != null
    ? `${signal.correct} dari ${signal.attempts} jawaban terakhir benar` : null;
  return (
    <>
      {evidence && <p className="font-medium">{signal.label} · {evidence}</p>}
      <p className="text-bc-text-2">
        {signal.reason === "RECENT_DIFFICULTY" ? "Bahas satu contoh bersama. Tanyakan cara murid menemukan jawabannya, lalu coba soal sejenis."
          : signal.reason === "DECLINING" ? "Hasil terakhir menurun dibanding jawaban sebelumnya. Tinjau kesulitan yang dialami dan coba latihan ulang."
          : signal.reason === "STALE_EVIDENCE" ? `Belum ada latihan terukur dalam ${RECENT_EVIDENCE_DAYS} hari terakhir. Ajak murid mencoba satu latihan; tanyakan kendalanya.`
          : "Belum ada hasil latihan terukur. Ajak murid mencoba satu latihan di Jalur Cerdas."}
      </p>
      {signal.lastPracticedAt && <p className="text-xs text-bc-text-2">
        Latihan terakhir {new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium" }).format(new Date(signal.lastPracticedAt))}
      </p>}
    </>
  );
}

function FollowupPanel({ summary, total, members, onSelect }: {
  summary: ClassFollowupSummary;
  total: number;
  members: DetailData["members"];
  onSelect: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const byId = new Map(members.map((member) => [member.id, member]));
  const signals = summary.followups.filter((signal) => byId.has(signal.learnerId));
  const visible = expanded ? signals : signals.slice(0, 5);
  return (
    <div className="space-y-3 border-y border-bc-line py-4">
      <div>
        <h5 className="font-semibold">Pendampingan latihan</h5>
        <p className="mt-1 text-xs text-bc-text-2">
          {summary.examined} dari {total} anggota diperiksa. {summary.learnersWithRecentEvidence} memiliki hasil dalam {RECENT_EVIDENCE_DAYS} hari terakhir.
          {summary.examined < total ? " Ringkasan terbatas pada anggota yang diperiksa. Detail murid lain tetap bisa dibuka." : ""}
        </p>
      </div>
      {summary.examined === 0
        ? <p className="text-bc-text-2">Belum ada anggota kelas.</p>
        : signals.length === 0
          ? <p className="text-bc-text-2">Belum ada saran tindak lanjut dari bukti yang tersedia.</p>
          : <p className="text-xs text-bc-text-2">{signals.length} saran. Tinjau bersama murid secara pribadi.</p>}
      {visible.map((signal) => (
        <div key={signal.learnerId} className="rounded-bc-sm bg-bc-surface-2 p-3 space-y-1">
          <p className="font-semibold">{byId.get(signal.learnerId)?.fullName}</p>
          <FollowupMessage signal={signal} />
          <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={() => onSelect(signal.learnerId)}>
            Lihat latihan
          </Button>
        </div>
      ))}
      {signals.length > 5 && (
        <Button type="button" variant="secondary" aria-expanded={expanded} className="w-full" onClick={() => setExpanded(!expanded)}>
          {expanded ? "Tampilkan lebih sedikit" : `Lihat semua ${signals.length} saran`}
        </Button>
      )}
    </div>
  );
}

function StreamCard({ item, progress, groupId, onReview, onDeleteTask, onEditPengumuman, onPin, onDeletePengumuman, pinBusyId }: {
  item: { id: string; kind: "pengumuman" | "tugas" | "materi"; date: string; node: unknown };
  progress?: { sudah: number; sedang: number; belum: number };
  groupId: string;
  onReview: (p: DetailData["tugasPenugasan"][number]) => void;
  onDeleteTask: (t: { kind: "penugasan" | "latihan"; id: string; label: string }) => void;
  onEditPengumuman: (p: DetailData["pengumuman"][number]) => void;
  onPin: (p: DetailData["pengumuman"][number]) => void;
  onDeletePengumuman: (p: DetailData["pengumuman"][number]) => void;
  pinBusyId: string | null;
}) {
  const date = new Date(item.date).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

  if (item.kind === "pengumuman") {
    const p = item.node as DetailData["pengumuman"][number];
    return (
      <div className={`bc-card p-4 ${p.pinned ? "border-[var(--clr-warning)]" : ""}`}>
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-[var(--clr-warning)]/15 text-[var(--clr-warning)] flex items-center justify-center shrink-0"><Megaphone size={18} /></span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-bold text-[var(--clr-text)] truncate">{p.judul}</p>
              {p.pinned && <Pin size={13} className="text-[var(--clr-warning)] shrink-0" />}
            </div>
            {p.deskripsi && <p className="text-sm text-[var(--clr-text-2)] mt-0.5 whitespace-pre-line">{p.deskripsi}</p>}
            <p className="text-xs text-[var(--clr-text-3)] mt-1.5">{date}{p.tenggat ? ` · tenggat ${new Date(p.tenggat).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}` : ""}</p>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button type="button" onClick={() => onPin(p)} disabled={pinBusyId === p.id} aria-label={p.pinned ? "Lepas semat" : "Sematkan"} className="p-2 text-[var(--clr-text-3)] hover:text-[var(--clr-warning)]">
              <Pin size={15} />
            </button>
            <button type="button" onClick={() => { onEditPengumuman(p); }} aria-label="Edit pengumuman" className="p-2 text-[var(--clr-text-3)] hover:text-[var(--clr-accent-strong)]">
              <Pencil size={15} />
            </button>
            <button type="button" onClick={() => onDeletePengumuman(p)} aria-label="Hapus pengumuman" className="p-2 text-[var(--clr-text-3)] hover:text-[var(--clr-danger)]">
              <Trash2 size={15} />
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (item.kind === "tugas") {
    const t = item.node as DetailData["tugasQuiz"][number] | DetailData["tugasPenugasan"][number];
    const title = "quiz" in t ? t.quiz.title : t.judul;
    const tenggat = "tenggat" in t ? t.tenggat : "dueDate" in t ? t.dueDate : null;
    const dl = humanDeadline(tenggat);
    const isPenugasan = !("quiz" in t);
    return (
      <div className="bc-card p-4 flex items-start gap-3">
        <span className="w-10 h-10 rounded-xl bg-[var(--clr-violet-soft)] text-[var(--clr-violet)] flex items-center justify-center shrink-0"><FileText size={18} /></span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-[var(--clr-text)] truncate">{title}</p>
          <p className="text-xs text-[var(--clr-text-3)] mt-0.5">{date} · tugas{tenggat ? ` · deadline ${dl.label}` : ""}</p>
          {progress && <RingkasanChips r={progress} />}
        </div>
        {isPenugasan ? (
          <>
            <button type="button" onClick={() => onReview(t as DetailData["tugasPenugasan"][number])} className="bc-btn-secondary text-xs shrink-0">Lihat Pengumpulan</button>
            <ShareTaskButton taskType="PENUGASAN" penugasanId={(t as DetailData["tugasPenugasan"][number]).id} groupId={groupId} />
          </>
        ) : (
          <>
            <a href={`/guru/kuis/${(t as DetailData["tugasQuiz"][number]).quiz.id}/results?from=kelasku&groupId=${groupId}`} className="bc-btn-secondary text-xs shrink-0">Lihat Pengumpulan</a>
            <ShareTaskButton taskType="QUIZ" quizId={(t as DetailData["tugasQuiz"][number]).quiz.id} groupId={groupId} />
          </>
        )}
        <button
          type="button"
          onClick={() => onDeleteTask(
            isPenugasan
              ? { kind: "penugasan", id: (t as DetailData["tugasPenugasan"][number]).id, label: (t as DetailData["tugasPenugasan"][number]).judul }
              : { kind: "latihan", id: (t as DetailData["tugasQuiz"][number]).quiz.id, label: (t as DetailData["tugasQuiz"][number]).quiz.title }
          )}
          className="text-[var(--clr-text-3)] hover:text-[var(--clr-danger)] p-2 shrink-0"
          aria-label={`Hapus ${isPenugasan ? "tugas" : "latihan"} ${isPenugasan ? (t as DetailData["tugasPenugasan"][number]).judul : (t as DetailData["tugasQuiz"][number]).quiz.title}`}
        >
          <Trash2 size={16} />
        </button>
      </div>
    );
  }
  const m = item.node as DetailData["materis"][number];
  return (
    <div className="bc-card p-4 flex items-center gap-3">
      <span className="w-10 h-10 rounded-xl bg-[var(--clr-accent-soft)] text-[var(--clr-accent-strong)] flex items-center justify-center shrink-0"><BookOpen size={18} /></span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-[var(--clr-text)] truncate">{m.materi.title}</p>
        <p className="text-xs text-[var(--clr-text-3)]">{date} · materi</p>
      </div>
    </div>
  );
}

/** STEP 6.11 — edit pengumuman (sheet). Pembuatan pengumuman tetap lewat
 *  composer (ContentTypePicker → PENGUMUMAN). Capability edit dipertahankan. */
function EditPengumumanModal({ pengumuman, onClose, onSaved }: {
  pengumuman: DetailData["pengumuman"][number];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [judul, setJudul] = useState(pengumuman.judul);
  const [deskripsi, setDeskripsi] = useState(pengumuman.deskripsi ?? "");
  const [tenggat, setTenggat] = useState(pengumuman.tenggat ? pengumuman.tenggat.slice(0, 10) : "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  // Escape menutup modal (a11y).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErr("");
    try {
      const res = await fetch(`/api/guru/pengumuman/${pengumuman.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          judul: judul.trim(),
          deskripsi: deskripsi.trim(),
          tenggat: tenggat || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setErr(data.error || "Gagal menyimpan pengumuman"); return; }
      onSaved();
    } catch {
      setErr("Gagal menyimpan pengumuman. Periksa koneksi Anda.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bc-sheet-overlay" role="dialog" aria-modal="true" aria-label="Edit pengumuman">
      <div className="bc-sheet">
        <div className="px-5 pt-5 pb-2 flex items-center justify-between">
          <p className="text-[17px] font-bold text-[var(--clr-text)]">Edit pengumuman</p>
          <button type="button" onClick={onClose} aria-label="Tutup" className="w-10 h-10 rounded-full bg-[var(--clr-surface-2)] text-[var(--clr-text-2)] flex items-center justify-center"><X size={20} /></button>
        </div>
        <form onSubmit={submit} className="px-5 pb-6 space-y-3.5 pt-3">
          <input value={judul} onChange={(e) => setJudul(e.target.value)} placeholder="Judul pengumuman" className="bc-input text-sm" aria-label="Judul pengumuman" required />
          <textarea value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} placeholder="Apa yang ingin kamu sampaikan? (opsional)" className="bc-input bc-textarea text-sm" aria-label="Isi pengumuman" />
          <label className="block">
            <span className="block text-xs font-semibold text-[var(--clr-text-2)] mb-1">Tenggat (opsional)</span>
            <input type="date" value={tenggat} onChange={(e) => setTenggat(e.target.value)} className="bc-input text-sm" aria-label="Tenggat pengumuman" />
          </label>
          {err && <p className="text-xs font-semibold text-[var(--clr-danger)]">{err}</p>}
          <button type="submit" disabled={saving || !judul.trim()} className="bc-btn-primary w-full text-sm">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Pencil size={16} />}
            {saving ? "Menyimpan..." : "Simpan Perubahan"}
          </button>
        </form>
      </div>
    </div>
  );
}

/** STEP 6.9B — modal kode kelas: kode besar, Salin, Bagikan WhatsApp. */
function ClassCodeModal({ group, onClose }: { group: Group; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const tint = `bc-class-tint-${stableClassTint(group.id)}`;

  // Escape menutup modal (a11y).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(group.accessCode);
    } catch {
      // Fallback: textarea + execCommand untuk browser tanpa Clipboard API.
      const ta = document.createElement("textarea");
      ta.value = group.accessCode;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch { /* best-effort */ }
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="bc-sheet-overlay" role="dialog" aria-modal="true" aria-label={`Kode kelas ${group.name}`}>
      <div className={`bc-sheet bc-code-sheet ${tint}`}>
        <div className="px-6 pt-5 pb-2 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: "var(--class-accent)" }}>Kelas {group.grade}</p>
            <h2 className="text-xl font-bold text-[var(--clr-text)]">{group.name}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="w-10 h-10 rounded-full bg-[var(--clr-surface-2)] text-[var(--clr-text-2)] flex items-center justify-center">
            <X size={20} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div className="rounded-2xl border px-4 py-6 text-center" style={{ borderColor: "var(--class-border)", background: "var(--class-soft)" }}>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--clr-text-3)] mb-2">Kode Kelas</p>
            <p className="bc-class-code text-[30px] leading-tight" aria-label={`Kode kelas ${group.accessCode}`}>{group.accessCode}</p>
          </div>

          <div className="flex flex-col gap-2.5">
            <button type="button" onClick={copy} className="bc-btn-primary w-full text-sm" aria-live="polite">
              {copied ? <CheckCircle2 size={18} /> : <ClipboardCopy size={18} />}
              {copied ? "✓ Kode Disalin" : "Salin Kode"}
            </button>
            <a
              href={waShareUrl(group.name, group.accessCode)}
              target="_blank"
              rel="noopener noreferrer"
              className="bc-btn-secondary w-full text-sm"
            >
              <MessageCircle size={18} className="text-[#25D366]" />
              Bagikan ke WhatsApp
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Konfirmasi hapus tugas/latihan yang sudah dikirim ke kelas. */
function ConfirmTaskDeleteModal({ kind, label, deleting, onCancel, onConfirm }: {
  kind: "penugasan" | "latihan";
  label: string;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="bc-sheet-overlay" role="dialog" aria-modal="true" aria-label={`Hapus ${kind === "penugasan" ? "tugas" : "latihan"}`}>
      <div className="bc-sheet">
        <div className="px-6 py-7 space-y-4">
          <h2 className="text-lg font-bold text-[var(--clr-text)]">
            Hapus {kind === "penugasan" ? "tugas" : "latihan"} "{label}"?
          </h2>
          <p className="text-sm text-[var(--clr-text-2)]">
            {kind === "penugasan"
              ? "Tugas akan dihapus dari kelas ini. Pengumpulan murid ikut terhapus."
              : "Latihan akan dihapus dari semua kelas yang menerimanya. Pengumpulan murid ikut terhapus."}
          </p>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onCancel} disabled={deleting} className="bc-btn-secondary flex-1 text-sm">Batal</button>
            <button type="button" onClick={onConfirm} disabled={deleting} className="bc-btn-primary flex-1 text-sm" style={{ background: "var(--clr-danger)" }}>
              {deleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
              {deleting ? "Menghapus..." : "Hapus"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Toast({ msg, onClose }: { msg: string; onClose: () => void }) {  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] bc-card px-5 py-3 text-sm font-semibold text-[var(--clr-text)] flex items-center gap-3 shadow-lg">
      <CheckCircle2 size={17} className="text-[var(--clr-success)]" />
      {msg}
      <button type="button" onClick={onClose} aria-label="Tutup" className="text-[var(--clr-text-3)]"><X size={16} /></button>
    </div>
  );
}

function SuccessBanner({ info, onClose, onView, onAddAgain }: { info: { label: string; names: string[] }; onClose: () => void; onView: () => void; onAddAgain: () => void }) {
  return (
    <div className="bc-sheet-overlay" role="dialog" aria-modal="true" aria-label="Berhasil dikirim">
      <div className="bc-sheet">
        <div className="px-6 py-8 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-[var(--clr-accent-soft)] text-[var(--clr-accent-strong)] flex items-center justify-center mx-auto">
            <CheckCircle2 size={34} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[var(--clr-text)]">✓ Berhasil dikirim</h2>
            <p className="text-sm text-[var(--clr-text-2)] mt-1">
              {info.label} telah dikirim ke:
            </p>
            <div className="flex flex-wrap justify-center gap-2 mt-3">
              {info.names.map((n) => (
                <span key={n} className="text-xs font-bold text-[var(--clr-accent-strong)] bg-[var(--clr-accent-soft)] px-3 py-1.5 rounded-full">{n}</span>
              ))}
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
            <button type="button" onClick={onView} className="bc-btn-primary text-sm">Lihat Aktivitas</button>
            <button type="button" onClick={onAddAgain} className="bc-btn-secondary text-sm">Tambahkan Lagi</button>
            <button type="button" onClick={onClose} className="bc-btn-secondary text-sm">Tutup</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CreateClassModal({ form, setForm, creating, error, onClose, onSubmit }: {
  form: { name: string; description: string; grade: string; tahunAjaran: string };
  setForm: (f: { name: string; description: string; grade: string; tahunAjaran: string }) => void;
  creating: boolean; error: string; onClose: () => void; onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <div className="bc-sheet-overlay" role="dialog" aria-modal="true" aria-label="Buat kelas">
      <div className="bc-sheet">
        <div className="px-5 pt-5 pb-2 flex items-center justify-between">
          <p className="text-[17px] font-bold text-[var(--clr-text)]">Buat Kelas</p>
          <button type="button" onClick={onClose} aria-label="Tutup" className="w-10 h-10 rounded-full bg-[var(--clr-surface-2)] text-[var(--clr-text-2)] flex items-center justify-center"><X size={20} /></button>
        </div>
        <form onSubmit={onSubmit} className="px-5 pb-6 space-y-3.5 pt-3">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nama kelas (mis. Bahasa Indonesia — 7A)" className="bc-input text-sm" aria-label="Nama kelas" required />
          <input value={form.description ?? ""} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Deskripsi (opsional)" className="bc-input text-sm" aria-label="Deskripsi" />
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-xs font-semibold text-[var(--clr-text-2)] mb-1">Jenjang</span>
              <select value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} className="bc-input text-sm" aria-label="Jenjang">
                {["I","II","III","IV","V","VI","VII","VIII","IX","X","XI","XII"].map((g) => <option key={g} value={g}>Kelas {g}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-[var(--clr-text-2)] mb-1">Tahun ajaran</span>
              <input value={form.tahunAjaran} onChange={(e) => setForm({ ...form, tahunAjaran: e.target.value })} placeholder="2026/2027" className="bc-input text-sm" aria-label="Tahun ajaran" />
            </label>
          </div>
          {error && <p className="text-xs font-semibold text-[var(--clr-danger)]">{error}</p>}
          <button type="submit" disabled={creating || !form.name.trim()} className="bc-btn-primary w-full text-sm">
            {creating ? <Loader2 size={16} className="animate-spin" /> : <Plus size={18} />}
            {creating ? "Membuat..." : "Buat Kelas"}
          </button>
        </form>
      </div>
    </div>
  );
}

function NewClassCodeModal({ code, onClose }: { code: { code: string; name: string }; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="bc-sheet-overlay" role="dialog" aria-modal="true" aria-label="Kode kelas">
      <div className="bc-sheet">
        <div className="px-6 py-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-[var(--clr-accent-soft)] text-[var(--clr-accent-strong)] flex items-center justify-center mx-auto">
            <GraduationCap size={26} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[var(--clr-text)]">{code.name} siap!</h2>
            <p className="text-sm text-[var(--clr-text-2)] mt-1">Bagikan kode ini agar murid bisa bergabung:</p>
            <p className="text-3xl font-mono font-bold tracking-widest text-[var(--clr-accent-strong)] mt-3">{code.code}</p>
          </div>
          <button
            type="button"
            onClick={() => { navigator.clipboard.writeText(code.code); setCopied(true); }}
            className="bc-btn-primary w-full text-sm"
          >
            {copied ? <CheckCircle2 size={16} /> : <ClipboardCopy size={16} />}
            {copied ? "Tersalin!" : "Salin Kode"}
          </button>
          <button type="button" onClick={onClose} className="bc-btn-secondary w-full text-sm">Selesai</button>
        </div>
      </div>
    </div>
  );
}

function ConfirmRemoveMemberModal({ name, removing, onCancel, onConfirm }: {
  name: string;
  removing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="bc-sheet-overlay" role="dialog" aria-modal="true" aria-label={`Keluarkan ${name} dari kelas`}>
      <div className="bc-sheet">
        <div className="px-6 py-7 space-y-4">
          <div className="w-11 h-11 rounded-2xl bg-[var(--clr-danger-soft)] text-[var(--clr-danger)] flex items-center justify-center">
            <UserMinus size={20} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[var(--clr-text)]">Keluarkan "{name}" dari kelas?</h2>
            <p className="text-sm text-[var(--clr-text-2)] mt-2">
              Murid akan dikeluarkan dari keanggotaan kelas ini. Akun, karya, progres belajar, dan data pribadinya tetap aman.
            </p>
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onCancel} disabled={removing} className="bc-btn-secondary flex-1 text-sm">Batal</button>
            <button type="button" onClick={onConfirm} disabled={removing} className="bc-btn-primary flex-1 text-sm" style={{ background: "var(--clr-danger)" }}>
              {removing ? <Loader2 size={16} className="animate-spin" /> : <UserMinus size={16} />}
              {removing ? "Mengeluarkan..." : "Keluarkan"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ConfirmDeleteModal({ name, deleting, onCancel, onConfirm }: { name: string; deleting: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="bc-sheet-overlay" role="dialog" aria-modal="true" aria-label="Hapus kelas">
      <div className="bc-sheet">
        <div className="px-6 py-7 space-y-4">
          <h2 className="text-lg font-bold text-[var(--clr-text)]">Hapus kelas "{name}"?</h2>
          <p className="text-sm text-[var(--clr-text-2)]">Kelas akan dihapus dari daftar aktif. Data kelas lain tidak terpengaruh.</p>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onCancel} disabled={deleting} className="bc-btn-secondary flex-1 text-sm">Batal</button>
            <button type="button" onClick={onConfirm} disabled={deleting} className="bc-btn-primary flex-1 text-sm bg-[var(--clr-danger)] hover:opacity-90" style={{ background: "var(--clr-danger)" }}>
              {deleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
              Hapus
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
