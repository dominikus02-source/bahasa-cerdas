"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cardClass } from "@/components/ui/card"
import Link from "next/link"
import {
  BookOpen, Clock, CheckCircle, FileText, ChevronRight, AlertCircle,
  ArrowLeft, Library,
} from "lucide-react"

interface Submission {
  id: string
  status: string
  score: number | null
  attemptNumber: number
  submittedAt: string | null
}

interface Assignment {
  id: string
  quiz: {
    id: string
    title: string
    description: string | null
    type: string
    timeLimit: number | null
    maxAttempts: number
    kelas: string
    _count: { questions: number }
  }
  group: { id: string; name: string }
  dueDate: string | null
  isOverdue: boolean
  submission: Submission | null
  _count: { submissions: number }
}

type Tab = "available" | "inProgress" | "completed"

interface BookTask {
  id: string
  judul: string
  jenis?: string
  groupName: string
  unitTitle: string
  tenggat: string | null
  xpReward: number | null
  coinReward: number | null
  submission: { status: string; score: number | null; praktikStatus?: "BELUM_KIRIM" | "MENUNGGU_NILAI" | "DINILAI"; hasFeedback?: boolean } | null
}

type Task = {
  id: string
  title: string
  group: string
  due: string | null
  tab: Tab
  quiz?: Assignment
  book?: BookTask
}

function bookTab(task: BookTask): Tab {
  if (task.jenis === "PRAKTIK") {
    if (task.submission?.praktikStatus === "DINILAI") return "completed"
    if (task.submission?.praktikStatus === "MENUNGGU_NILAI" || task.submission?.status === "IN_PROGRESS") return "inProgress"
    return "available"
  }
  if (task.submission?.status === "COMPLETED") return "completed"
  if (task.submission?.status === "IN_PROGRESS") return "inProgress"
  return "available"
}

function bookPracticeLabel(task: BookTask): string | null {
  if (task.jenis !== "PRAKTIK") return null
  if (task.submission?.praktikStatus === "DINILAI") {
    const score = task.submission.score
    return (score == null ? "Nilai belum tersedia" : "Nilai " + score) +
      (task.submission.hasFeedback ? " · Catatan guru" : "")
  }
  if (task.submission?.praktikStatus === "MENUNGGU_NILAI") return "Menunggu penilaian"
  return "Belum dikirim"
}

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta",
})

function deadlineMs(due: string | null) {
  const ms = due ? Date.parse(due) : NaN
  return Number.isFinite(ms) ? ms : Infinity
}

function taskPriority(task: Task, now: number) {
  const due = deadlineMs(task.due)
  if (!Number.isFinite(due)) return Infinity
  // Dahulukan tenggat yang masih dapat dikejar, lalu yang baru terlewat.
  return due < now ? Number.MAX_SAFE_INTEGER - due : due
}

async function getTasks(url: string, signal: AbortSignal) {
  const request = new AbortController()
  const cancel = () => request.abort()
  signal.addEventListener("abort", cancel, { once: true })
  const timer = setTimeout(cancel, 15000)
  try {
    const res = await fetch(url, { signal: request.signal })
    if (!res.ok) throw new Error("Gagal memuat tugas")
    return await res.json()
  } finally {
    clearTimeout(timer)
    signal.removeEventListener("abort", cancel)
  }
}

export default function TugasPage() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState<string[]>([])
  const [reload, setReload] = useState(0)
  const [tab, setTab] = useState<Tab>("available")
  const [search, setSearch] = useState("")
  const [focusId, setFocusId] = useState<string | null>(null)
  const [now, setNow] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const timer = window.setInterval(() => setNow(Date.now()), 60000)
    Promise.allSettled([
      getTasks("/api/murid/tugas", signal),
      getTasks("/api/murid/penugasan", signal),
    ]).then(([quiz, book]) => {
      if (signal.aborted) return
      const loaded: Task[] = []
      const unavailable: string[] = []
      const keys: Tab[] = ["available", "inProgress", "completed"]
      if (quiz.status === "fulfilled" && keys.every(key => Array.isArray(quiz.value?.[key]))) {
        for (const key of keys) {
          const rows: Assignment[] = quiz.value[key]
          for (const a of rows) loaded.push({
            id: "quiz-" + a.id, title: a.quiz.title, group: a.group.name, due: a.dueDate, tab: key, quiz: a,
          })
        }
      } else unavailable.push("kuis")
      if (book.status === "fulfilled" && Array.isArray(book.value?.data)) {
        const rows: BookTask[] = book.value.data
        for (const p of rows) loaded.push({
          id: "book-" + p.id, title: p.judul, group: p.groupName, due: p.tenggat, tab: bookTab(p), book: p,
        })
      } else unavailable.push("tugas buku")
      setNow(Date.now())
      setTasks(loaded)
      setFailed(unavailable)
      const requested = new URLSearchParams(window.location.search).get("fokus")
      const selected = loaded.find(t => t.id === requested)
      setFocusId(requested)
      if (selected) {
        setTab(selected.tab)
      } else if (!reload && !loaded.some(t => t.tab === "available") && loaded.some(t => t.tab === "inProgress")) {
        setTab("inProgress")
      }
      setLoading(false)
    })
    return () => { controller.abort(); window.clearInterval(timer) }
  }, [reload])

  const words = search.toLowerCase().trim().split(/\s+/)
  const matches = tasks.filter(task => {
    const value = [task.title, task.group, task.book?.unitTitle].join(" ").toLowerCase()
    return words.every(word => value.includes(word))
  })
  const tabs: { key: Tab; label: string }[] = [
    { key: "available", label: "Tersedia" },
    { key: "inProgress", label: "Dikerjakan" },
    { key: "completed", label: "Selesai" },
  ]
  const visible = matches.filter(task => task.tab === tab)
  if (tab !== "completed") visible.sort((a, b) => taskPriority(a, now) - taskPriority(b, now))

  const focusIndex = visible.findIndex(t => t.id === focusId)
  if (focusIndex > 0) visible.unshift(...visible.splice(focusIndex, 1))

  return (
    <div className="arena-page px-4 py-4 text-bc-text">
      <div className="flex items-center gap-2 mb-4">
        <Link aria-label="Kembali ke Arena" href="/arena" className="grid size-11 shrink-0 place-items-center rounded-full bg-bc-surface-2"><ArrowLeft size={18} /></Link>
        <h1 className="text-lg font-bold flex-1 min-w-0">Ruang Tugas</h1>
        <Link href="/arena/materi" className="flex items-center gap-1 min-h-11 text-sm font-semibold text-bc-aud shrink-0">
          <Library size={16} /> Materi
        </Link>
      </div>

      {!loading && failed.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2" role="alert">
          <p className="text-sm">Daftar {failed.join(" dan ")} belum termuat.</p>
          <Button type="button" variant="secondary" onClick={() => { setLoading(true); setReload(n => n + 1) }}>Coba lagi</Button>
        </div>
      )}
      {!loading && focusId && !failed.length && !tasks.some(t => t.id === focusId) && (
        <p role="status" className="mb-3 text-sm text-bc-text-2">Tugas pilihanmu tidak ditemukan dalam daftar ini. Periksa kembali di kelas.</p>
      )}
      {tasks.length > 0 && (
        <Input variant="bc" type="search" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Cari tugas atau kelas" aria-label="Cari tugas atau kelas" className="mb-3 w-full" />
      )}
      <div className="grid grid-cols-3 rounded-bc-ctl p-1 bg-bc-surface-2 mb-3">
        {tabs.map(t => (
          <button type="button" key={t.key} aria-pressed={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`min-h-12 rounded-bc-sm text-xs font-semibold ${tab === t.key ? "bg-bc-aud-grad text-bc-on-brand shadow-bc-1" : "text-bc-text-2"}`}>
            {t.label}
            {!loading && <span className="block tabular-nums">{matches.filter(task => task.tab === t.key).length}</span>}
          </button>
        ))}
      </div>
      {loading ? (
        <p role="status" className="py-10 text-center text-sm text-bc-text-2">Memuat tugas…</p>
      ) : visible.length === 0 ? (
        <div role="status" className="text-center py-10 text-bc-text-2">
          <FileText size={26} className="mx-auto mb-3" />
          <p className="mb-3 text-sm">{search.trim() ? "Tidak ada hasil di bagian ini." :
            failed.length ? "Daftar ini belum lengkap." :
            tab === "available" ? "Belum ada tugas baru." :
            tab === "inProgress" ? "Tidak ada tugas yang sedang dikerjakan." : "Belum ada tugas yang selesai."}</p>
          {search.trim() && <Button type="button" variant="secondary" onClick={() => setSearch("")}>Hapus pencarian</Button>}
        </div>
      ) : (
        <div className="space-y-3">
          {focusIndex < 0 && tab !== "completed" && visible.some(t => Number.isFinite(deadlineMs(t.due))) && (
            <p className="text-xs text-bc-text-2">Diurutkan menurut tenggat terdekat</p>
          )}
          {visible.map(task => {
            const a = task.quiz
            const p = task.book
            const due = deadlineMs(task.due)
            const expired = tab !== "completed" && p?.submission?.praktikStatus !== "MENUNGGU_NILAI" && due < now
            const practiceLabel = p ? bookPracticeLabel(p) : null
            const score = p ? p.submission?.score : a?.submission?.status === "GRADED" ? a.submission.score : null
            // APK stays in /arena. Results require the submission ID, not the assignment ID.
            const href = p ? `/arena/tugas/${p.id}/kerjakan` :
              a ? (tab === "completed" ? `/arena/tugas/${a.submission?.id}/result` : `/arena/tugas/${a.id}/take`) : null
            if (!href || (a && tab === "completed" && !a.submission?.id)) return null
            return (
              <Link key={task.id} href={href} className={cardClass({ interactive: true, className: "block [overflow-wrap:anywhere]" })}>
                {task.id === focusId && <p className="mb-1 text-xs font-bold text-bc-aud">Pilihan dari beranda</p>}
                <p className="text-xs text-bc-text-2">{task.group} · {a?.quiz.type || "Tugas buku"}</p>
                <h2 className="text-base font-bold mt-1">{task.title}</h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-bc-text-2">
                  {a && <span className="inline-flex items-center gap-1"><FileText size={14} /> {a.quiz._count.questions} soal</span>}
                  {!!a?.quiz.timeLimit && <span className="inline-flex items-center gap-1"><Clock size={14} /> {a.quiz.timeLimit} menit</span>}
                  {p && <span className="inline-flex min-w-0 items-center gap-1"><BookOpen size={14} className="shrink-0" /> {p.unitTitle}</span>}
                  {Number.isFinite(due) && <span className={`inline-flex items-center gap-1 ${expired ? "font-semibold text-[var(--clr-danger)]" : ""}`}>
                    <AlertCircle size={14} className="shrink-0" /> {expired ? "Tenggat lewat" : "Tenggat"} · {dateFormat.format(due)} WIB
                  </span>}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 mt-3 text-xs font-semibold text-bc-aud">
                  {practiceLabel ? (
                    <span className="inline-flex items-center gap-1">{p?.submission?.praktikStatus === "DINILAI" ? <CheckCircle size={14} /> : <Clock size={14} />}{practiceLabel}</span>
                  ) : tab === "completed" ? (
                    <span className="inline-flex items-center gap-1"><CheckCircle size={14} />
                      {score != null ? "Nilai " + score : a?.submission?.status === "SUBMITTED" ? "Menunggu penilaian" : "Selesai"}
                    </span>
                  ) : p && (
                    <span>{[p.xpReward ? "+" + p.xpReward + " XP" : "", p.coinReward ? "+" + p.coinReward + " Koin" : ""].filter(Boolean).join(" · ")}</span>
                  )}
                  <span className="inline-flex items-center ml-auto gap-1">
                    {tab === "available" ? "Kerjakan" : tab === "inProgress" ? "Lanjutkan" : "Lihat hasil"} <ChevronRight size={16} />
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
