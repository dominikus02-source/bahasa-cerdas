"use client"

import { isJalurAnswerCorrect } from "@/lib/jalur-cerdas/scoring"
import { use, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { CheckCircle2, XCircle, ArrowLeft, Zap, Trophy, ArrowRight, Loader2, Sparkles, BookOpen, Lightbulb, Star, Coins } from "lucide-react"
import { Button, buttonClass } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import Link from "next/link"
import { PendampingBelajar } from "@/components/arena/PendampingBelajar"
import { PraBacaPelajaran } from "@/components/jalur/PraBacaPelajaran"

interface Lesson {
  title: string
  levelBand: "dasar" | "menengah" | "tinggi"
  summary: string
  explanation: string
  examples: { label: string; text: string; note?: string }[]
  tips: string[]
  beforePracticePrompt: string
}

interface Question {
  id: string
  tipe: "pilihan_ganda" | "benar_salah" | "isi_blank"
  soal: string
  opsi?: string[]
}

interface Level {
  id: string
  title: string
  level: number
}

interface Unit {
  id: string
  title: string
  subtitle: string | null
  description: string | null
  emoji: string | null
  xpReward: number
  coinReward: number
  level: Level | null
}

interface QuestionResult {
  correct: boolean
  correctAnswer: string | number
  correctIndex: number | null
  explanation: string | null
}

type ReviewItem = { question: Question; response: QuestionResult; position: number }

function Correction({ items }: { items: ReviewItem[] }) {
  const [index, setIndex] = useState(0)
  const [attempt, setAttempt] = useState<string | number | null>(null)
  const [solved, setSolved] = useState(0)
  const item = items[index]
  const q = item?.question
  const options = q?.tipe === "benar_salah" ? ["Benar", "Salah"] : q?.opsi
  const expected = item?.response.correctAnswer
  const correct = item && attempt !== null && isJalurAnswerCorrect(expected, attempt)
  const answerText = q?.tipe === "pilihan_ganda" ? options?.[Number(expected)] : String(expected)
  return (
    <Card variant="surface" as="section" aria-label="Perbaiki jawaban" className="space-y-3">
      <h2 className="text-lg font-bold">Perbaiki jawaban</h2>
      <p className="text-sm text-bc-text-2">Latihan mandiri ini tidak mengubah nilai atau XP. Hasilnya hanya tampil di halaman ini.</p>
      {item ? <>
        <p className="text-sm font-semibold" aria-live="polite">Soal {item.position} · {index + 1} dari {items.length} untuk ditinjau</p>
        <p className="font-semibold">{q.soal}</p>
        {attempt === null ? (
          q.tipe === "isi_blank" ? (
            <form key={q.id} className="space-y-2" onSubmit={event => {
              event.preventDefault()
              const value = String(new FormData(event.currentTarget).get("ulang") ?? "").trim()
              if (value) setAttempt(value)
            }}>
              <label className="block">Jawaban baru<Input variant="bc" name="ulang" required autoComplete="off" pattern={String.raw`.*\S.*`} /></label>
              <Button type="submit" variant="secondary" block>Periksa jawaban</Button>
            </form>
          ) : <div className="grid gap-2">{options?.map((value, i) =>
              <Button key={i} variant="secondary" className="!h-auto min-h-11 !whitespace-normal py-3 text-left"
                onClick={() => setAttempt(q.tipe === "pilihan_ganda" ? i : value)}>{value}</Button>
          )}</div>
        ) : <>
          <div role="status" className="space-y-2 rounded-bc-sm bg-bc-surface-2 p-3">
            <p className="font-bold">{correct ? "Sekarang tepat!" : "Mari kita bahas"}</p>
            {answerText && <p>Jawaban yang tepat adalah <strong>{answerText}</strong>.</p>}
            <p>{item.response.explanation || "Baca lagi pertanyaannya. Petunjuk mana yang mendukung jawaban itu?"}</p>
          </div>
          <Button variant="secondary" block onClick={() => {
            if (correct) setSolved(n => n + 1)
            setAttempt(null)
            setIndex(i => i + 1)
          }}>{index + 1 === items.length ? "Selesaikan tinjauan" : "Tinjau soal berikutnya"}</Button>
        </>}
      </> : <p role="status">{solved} dari {items.length} jawaban sudah tepat saat dicoba kembali. {solved === items.length ? "Coba jelaskan alasanmu dengan kata-katamu sendiri." : "Baca kembali materi sebelum mengulang latihan."}</p>}
    </Card>
  )
}

type Phase = "lesson" | "question" | "result" | "complete"

export default function LessonPage({ params }: { params: Promise<{ unitId: string }> }) {
  const { unitId } = use(params)
  return <UnitLesson key={unitId} unitId={unitId} />
}

function UnitLesson({ unitId }: { unitId: string }) {
  const router = useRouter()
  const parent = `/arena/jalur-cerdas/${unitId}`
  const [phase, setPhase] = useState<Phase>("lesson")
  const [unit, setUnit] = useState<Unit | null>(null)
  const [lesson, setLesson] = useState<Lesson | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [currentIdx, setCurrentIdx] = useState(0)
  const [selectedAnswer, setSelectedAnswer] = useState<string | number | null>(null)
  const [submittedAnswers, setSubmittedAnswers] = useState<Record<string, string | number>>({})
  const [result, setResult] = useState<QuestionResult | null>(null)
  const [review, setReview] = useState<ReviewItem[]>([])
  const [correctCount, setCorrectCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [best, setBest] = useState<number | null>(null)
  const [earnedCoins, setEarnedCoins] = useState(0)
  const [earnedXp, setEarnedXp] = useState(0)
  const [nextUnitId, setNextUnitId] = useState<string | null>(null)
  const [pernahSelesai, setPernahSelesai] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isDasar = lesson?.levelBand === "dasar"

  useEffect(() => {
    const request = new AbortController()
    async function load() {
      try {
        const res = await fetch(`/api/jalur-cerdas/${unitId}`, { signal: request.signal })
        if (!res.ok) throw new Error("Gagal memuat pelajaran")
        const data = await res.json()
        setUnit(data.unit)
        setLesson(data.lesson)
        if (!data.lesson) setPhase("question")
        setQuestions(data.questions || [])

        if (data.progress?.completed) {
          setPernahSelesai(true)
        }
      } catch {
        if (!request.signal.aborted) setError("Pelajaran belum bisa dimuat.")
      } finally {
        if (!request.signal.aborted) setLoading(false)
      }
    }
    load()
    return () => request.abort()
  }, [unitId])

  useEffect(() => {
    if (phase === "complete" || phase === "question" || phase === "result") {
      document.getElementById(phase === "result" ? "jalur-result" : "jalur-focus")?.focus()
    }
  }, [phase, currentIdx])

  async function handleAnswer(answer: string | number) {
    if (submitting) return
    setNotice(null)
    setSelectedAnswer(answer)
    setSubmitting(true)
    const q = questions[currentIdx]
    try {
      const res = await fetch(`/api/jalur-cerdas/${unitId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: q.id, answer }),
      })
      if (!res.ok) throw new Error("Gagal mengirim jawaban")
      const data: QuestionResult = await res.json()
      setSubmittedAnswers((previous) => ({ ...previous, [q.id]: answer }))
      setResult(data)
      if (data.correct) setCorrectCount((c) => c + 1)
      else setReview(items => [...items, { question: q, response: data, position: currentIdx + 1 }])
      setPhase("result")
    } catch {
      setNotice("Jawaban belum terkirim. Periksa koneksi, lalu coba lagi.")
    } finally {
      setSubmitting(false)
    }
  }

  async function handleContinue() {
    if (submitting) return
    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((i) => i + 1)
      setSelectedAnswer(null)
      setResult(null)
      setPhase("question")
    } else {
      setSubmitting(true)
      setNotice(null)
      try {
        if (await saveProgress()) setPhase("complete")
      } finally {
        setSubmitting(false)
      }
    }
  }

  async function saveProgress(): Promise<boolean> {
    try {
      const res = await fetch(`/api/jalur-cerdas/${unitId}/progress`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: submittedAnswers }),
      })
      if (res.ok) {
        const data = await res.json()
        // Pengulangan menyimpan hadiah lama di progress tanpa membayar ulang.
        setEarnedXp(data.earnedXp ?? 0)
        setEarnedCoins(data.earnedXp > 0 ? data.progress?.coinEarned ?? 0 : 0)
        setBest(data.progress?.completed ? data.progress.score : null)
        setNextUnitId(typeof data.nextUnitId === "string" ? data.nextUnitId : null)
        router.refresh()
        return true
      }
      const data = await res.json().catch(() => ({}))
      setNotice(data.code === "EVIDENCE_REQUIRED" ? "Jawaban tidak sesuai dengan yang tersimpan. Buka kembali unit ini untuk berlatih." : "Hasil belum tersimpan. Coba simpan lagi.")
      return false
    } catch {
      setNotice("Hasil belum tersimpan. Periksa koneksi, lalu coba simpan lagi.")
      return false
    }
  }

  if (loading) return (
    <p role="status" className="flex min-h-48 items-center justify-center gap-2 text-bc-text">
      <Loader2 size={18} className="motion-safe:animate-spin" aria-hidden /> Memuat pelajaran…
    </p>
  )

  if (error || !unit || !questions.length) {
    return (
      <div className="mx-auto max-w-lg p-4">
        <Card variant="surface" className="space-y-3 text-bc-text">
          <p role="alert">{error || "Soal untuk unit ini sedang disiapkan."}</p>
          {error && <Button variant="accent" block onClick={() => window.location.reload()}>Coba lagi</Button>}
          <Link href={parent} className={buttonClass({ variant: "secondary", block: true })}>Kembali ke unit</Link>
        </Card>
      </div>
    )
  }

  if (unit.level?.level === 1) {
    return (
      <PraBacaPelajaran
        unitId={unitId}
        judul={unit.title}
        soal={questions as unknown as Parameters<typeof PraBacaPelajaran>[0]["soal"]}
        sudahSelesai={false}
        ulang={pernahSelesai}
      />
    )
  }

  const layout = "mx-auto max-w-2xl space-y-4 px-3 pb-24 pt-3 text-bc-text [overflow-wrap:anywhere] sm:px-6"
  const back = (
    <Link href={parent} className="inline-flex min-h-11 items-center gap-2 text-sm text-bc-text-2">
      <ArrowLeft size={16} aria-hidden /> Kembali ke unit
    </Link>
  )

  if (phase === "lesson" && lesson) {
    return (
      <main className={layout}>
        {back}
        <h1 className="text-2xl font-bold">{unit.title}</h1>
        <Card variant="tint" accent className={isDasar ? "space-y-3 text-lg" : "space-y-3"}>
          <h2 className="flex items-center gap-2 font-bold"><Star size={18} aria-hidden />Ringkasan</h2>
          <p className="leading-relaxed">{lesson.summary}</p>
        </Card>
        <Card variant="surface" className="space-y-3">
          <h2 className="flex items-center gap-2 font-bold"><BookOpen size={18} aria-hidden />Penjelasan</h2>
          <p className={isDasar ? "text-lg leading-relaxed" : "leading-relaxed"}>{lesson.explanation}</p>
          {!!lesson.examples?.length && (
            <>
              <h3 className="font-bold">Contoh</h3>
              {lesson.examples.map((ex, i) => (
                <blockquote key={i} className="space-y-1 border-l-2 border-bc-aud pl-3">
                  <p className="font-semibold">{ex.label}</p>
                  <p>{ex.text}</p>
                  {ex.note && <p className="text-sm text-bc-text-2">{ex.note}</p>}
                </blockquote>
              ))}
            </>
          )}
        </Card>
        {!!lesson.tips?.length && (
          <Card variant="surface" className="space-y-2">
            <h2 className="flex items-center gap-2 font-bold"><Lightbulb size={18} aria-hidden />Petunjuk</h2>
            <ul className="list-disc space-y-2 pl-5">
              {lesson.tips.map((tip, i) => <li key={i}>{tip}</li>)}
            </ul>
          </Card>
        )}
        {lesson.beforePracticePrompt && <p>{lesson.beforePracticePrompt}</p>}
        <Button variant="accent" block size="lg" onClick={() => setPhase("question")}>
          Mulai latihan <ArrowRight size={18} aria-hidden />
        </Button>
      </main>
    )
  }

  if (phase === "complete") {
    const pct = Math.round(correctCount * 100 / questions.length)
    const passed = best !== null
    const heading = !passed ? "Coba sekali lagi" : pct >= 70 ? "Unit selesai" : "Hasil latihan ulang"
    return (
      <main className={layout}>
        {back}
        <Card variant="tint" accent className="space-y-4 text-center" aria-live="polite">
          {passed ? <Trophy className="mx-auto" size={32} aria-hidden /> : <Sparkles className="mx-auto" size={32} aria-hidden />}
          <h1 id="jalur-focus" tabIndex={-1} className="text-xl font-bold">{heading}</h1>
          <p className="text-4xl font-bold tabular-nums">{pct}%</p>
          <p>{correctCount} dari {questions.length} jawaban benar.</p>
          <p className="text-sm text-bc-text-2">
            {passed ? `Nilai terbaikmu di unit ini ${best}/100.` : "Raih nilai minimal 70 untuk menyelesaikan unit ini."}
          </p>
          {earnedXp > 0 && (
            <div className="flex flex-wrap justify-center gap-3 font-bold">
              <span className="inline-flex items-center gap-1"><Zap size={16} aria-hidden />+{earnedXp} XP</span>
              {earnedCoins > 0 && <span className="inline-flex items-center gap-1"><Coins size={16} aria-hidden />+{earnedCoins} Koin Cerdas</span>}
            </div>
          )}
        </Card>
        {review.length > 0 && <Correction items={review} />}
        {nextUnitId && (
          <Link href={`/arena/jalur-cerdas/${nextUnitId}`} className={buttonClass({ variant: "accent", block: true })}>
            Unit berikutnya <ArrowRight size={17} aria-hidden />
          </Link>
        )}
        <Button variant={passed ? "secondary" : "accent"} block onClick={() => {
          setCurrentIdx(0)
          setSelectedAnswer(null)
          setResult(null)
          setCorrectCount(0)
          setReview([])
          setEarnedXp(0)
          setEarnedCoins(0)
          setNextUnitId(null)
          setSubmittedAnswers({})
          setPhase("question")
        }}>Ulangi latihan</Button>
        <Link href="/arena/jalur-cerdas" className={buttonClass({ variant: passed && !nextUnitId ? "accent" : "quiet", block: true })}>
          Lihat peta belajar
        </Link>
      </main>
    )
  }

  const q = questions[currentIdx]
  const answered = result ? currentIdx + 1 : currentIdx
  return (
    <main className={layout}>
      <header className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {back}
          <span className="text-sm tabular-nums">{answered}/{questions.length} terjawab</span>
        </div>
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-bc-surface-2">
          <div className="h-full rounded-full bg-bc-aud-grad" style={{ width: `${answered * 100 / questions.length}%` }} />
        </div>
      </header>
      <PendampingBelajar className="self-start" nomorSoal={currentIdx} keadaan={!result ? "menunggu" : result.correct ? "benar" : "salah"} />
      <Card variant="surface" className="space-y-2">
        <h1 id="jalur-focus" tabIndex={-1} className="text-sm font-semibold text-bc-text-2">
          Soal {currentIdx + 1} · {q.tipe === "pilihan_ganda" ? "Pilih jawaban yang tepat" :
            q.tipe === "benar_salah" ? "Benar atau salah?" : "Isilah titik-titik"}
        </h1>
        <p className={isDasar ? "text-xl font-semibold" : "text-lg font-semibold"}>{q.soal}</p>
      </Card>
      {notice && <p role="alert" className="rounded-bc-sm bg-bc-danger-soft p-3 text-sm">{notice}</p>}
      {result ? (
        <>
          <Card variant="tint" role="status" className="space-y-2">
            <h2 id="jalur-result" tabIndex={-1} className="flex items-center gap-2 font-bold">
              {result.correct ? <CheckCircle2 size={20} aria-hidden /> : <XCircle size={20} aria-hidden />}
              {result.correct ? "Benar!" : "Kurang tepat"}
            </h2>
            {result.explanation && <p>{result.explanation}</p>}
          </Card>
          <Button variant="accent" block loading={submitting} onClick={handleContinue}>
            {currentIdx + 1 < questions.length ? "Lanjutkan" : notice ? "Simpan lagi" : "Lihat hasil"}
            <ArrowRight size={17} aria-hidden />
          </Button>
        </>
      ) : (
        <div className="grid gap-3" key={q.id}>
          {q.tipe === "pilihan_ganda" && q.opsi?.map((opt, i) => (
            <Button key={i} variant={selectedAnswer === i ? "soft" : "secondary"}
              disabled={submitting} onClick={() => handleAnswer(i)}
              style={{ justifyContent: "flex-start", textAlign: "left", paddingBlock: 12, borderRadius: "var(--bc-r-ctl)" }}>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-bc-aud-soft">{String.fromCharCode(65 + i)}</span>
              <span className={isDasar ? "min-w-0 text-lg" : "min-w-0 text-base"}>{opt}</span>
            </Button>
          ))}
          {q.tipe === "benar_salah" && (
            <div className="grid grid-cols-2 gap-3">
              {["Benar", "Salah"].map(value => (
                <Button key={value} variant={selectedAnswer === value ? "soft" : "secondary"}
                  size="lg" disabled={submitting} onClick={() => handleAnswer(value)}>
                  {value}
                </Button>
              ))}
            </div>
          )}
          {q.tipe === "isi_blank" && (
            <form className="space-y-3" onSubmit={event => {
              event.preventDefault()
              const answer = String(new FormData(event.currentTarget).get("jawaban") ?? "").trim()
              if (answer) void handleAnswer(answer)
              else setNotice("Tulis jawabanmu dahulu.")
            }}>
              <label className="block space-y-2">
                <span className="font-medium">Jawabanmu</span>
                <Input variant="bc" name="jawaban" autoComplete="off" required disabled={submitting} />
              </label>
              <Button type="submit" variant="accent" block loading={submitting}>Kirim jawaban</Button>
            </form>
          )}
        </div>
      )}
    </main>
  )
}
