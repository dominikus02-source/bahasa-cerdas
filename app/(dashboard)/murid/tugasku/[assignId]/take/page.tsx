"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useTugasHref } from "@/lib/arena-scope";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Clock, Flag, Check, ChevronRight, AlertTriangle, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface QuizData {
  assignment: { id: string; dueDate: string | null; notes: string | null; group: { name: string } };
  quiz: { id: string; title: string; description: string | null; type: string; timeLimit: number | null; maxAttempts: number; showResults: boolean };
  questions: any[];
  existingSubmission: any;
  existingAnswers?: Array<{ quizQuestionId: string; answerIndex: number | null; answerText: string | null }>;
}

export default function QuizTakePage({ params }: { params: Promise<{ assignId: string }> }) {
  const tugasHref = useTugasHref();
  const router = useRouter();
  const [assignId, setAssignId] = useState<string>("");
  const [quizData, setQuizData] = useState<QuizData | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [currentQ, setCurrentQ] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [teksJawaban, setTeksJawaban] = useState<Record<string, string>>({});
  const [jodoh, setJodoh] = useState<Record<string, string[]>>({});
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const submissionId = useRef<string | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const drafts = useRef<Record<string, { answerIndex?: number; answerText?: string }>>({});
  const failedWrites = useRef(new Set<string>());
  const submitLock = useRef(false);
  const [error, setError] = useState("");
  const [finalNotice, setFinalNotice] = useState("");
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    params.then(p => setAssignId(p.assignId));
  }, [params]);

  const fetchQuiz = useCallback(async () => {
    if (!assignId) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/murid/quiz/${assignId}`);
      const data = await res.json();
      if (!res.ok || !data.quiz) throw new Error(data.error || "Kuis tidak dapat diakses.");
      const prior = data.existingSubmission;
      const expected = prior?.status === "IN_PROGRESS" || prior?.status === "NOT_STARTED" ? prior.attemptNumber : (prior?.attemptNumber ?? 0) + 1;
      const started = await fetch(`/api/murid/quiz/${assignId}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", attemptNumber: expected }),
      });
      const session = await started.json();
      if (!started.ok || !session.submission?.id) throw new Error(session.error || "Sesi kuis gagal dimulai.");
      submissionId.current = session.submission.id;
      setQuizData(data);
      // Restore only the own active attempt's previously saved answers.
      const restored = prior?.id === session.submission.id ? data.existingAnswers || [] : [];
      const indexes: Record<string, number | null> = {};
      const texts: Record<string, string> = {};
      const pairs: Record<string, string[]> = {};
      const draft: Record<string, { answerIndex?: number; answerText?: string }> = {};
      for (const saved of restored) {
        if (saved.answerIndex != null) { indexes[saved.quizQuestionId] = saved.answerIndex; draft[saved.quizQuestionId] = { answerIndex: saved.answerIndex }; }
        if (saved.answerText != null) {
          texts[saved.quizQuestionId] = saved.answerText; draft[saved.quizQuestionId] = { answerText: saved.answerText };
          try { const list = JSON.parse(saved.answerText); if (Array.isArray(list) && list.every(v => typeof v === "string")) pairs[saved.quizQuestionId] = list; } catch {}
        }
      }
      setAnswers(indexes); setTeksJawaban(texts); setJodoh(pairs); drafts.current = draft;
      if (data.quiz.timeLimit) {
        const elapsed = session.submission.startedAt ? Math.floor((Date.now() - new Date(session.submission.startedAt).getTime()) / 1000) : 0;
        setTimeLeft(Math.max(1, data.quiz.timeLimit * 60 - Math.max(0, elapsed)));
      }
    } catch (e) {
      setQuizData(null);
      setError(e instanceof Error ? e.message : "Kuis tidak dapat diakses.");
    } finally { setLoading(false); }
  }, [assignId]);

  useEffect(() => { fetchQuiz(); }, [fetchQuiz]);

  useEffect(() => {
    if (timeLeft === null || timeLeft <= 0 || submitted) return;
    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev !== null && prev <= 1) {
          clearInterval(timer);
          void handleSubmit(true);
          return 0;
        }
        return prev !== null ? prev - 1 : null;
      });
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, submitted]);

  async function saveAnswer(questionId: string, badan: { answerIndex?: number; answerText?: string }) {
    const res = await fetch(`/api/murid/quiz/${assignId}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "answer", submissionId: submissionId.current, quizQuestionId: questionId, ...badan }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || "Jawaban belum tersimpan.");
    }
  }

  const kirimJawaban = (questionId: string, badan: { answerIndex?: number; answerText?: string }) => {
    if (submitLock.current) return Promise.resolve();
    drafts.current[questionId] = badan;
    // Preserve user interaction order even when network responses arrive late.
    queue.current = queue.current.then(async () => {
      try {
        await saveAnswer(questionId, badan);
        failedWrites.current.delete(questionId);
        if (!failedWrites.current.size) setError("");
      } catch (e) {
        failedWrites.current.add(questionId);
        setError(e instanceof Error ? e.message : "Jawaban belum tersimpan.");
      }
    });
    return queue.current;
  };

  const selectAnswer = async (questionId: string, answerIndex: number) => {
    if (submitLock.current) return;
    setAnswers(prev => ({ ...prev, [questionId]: answerIndex }));
    await kirimJawaban(questionId, { answerIndex });
  };

  const toggleFlag = (questionId: string) => {
    setFlagged(prev => {
      const next = new Set(prev);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      return next;
    });
  };

  const handleSubmit = async (timedOut = false) => {
    if (submitLock.current || !submissionId.current) return;
    submitLock.current = true;
    setSubmitting(true);
    setError("");
    try {
      await queue.current;
      if (!timedOut) for (const id of [...failedWrites.current]) {
        const draft = drafts.current[id];
        if (draft) {
          try { await saveAnswer(id, draft); failedWrites.current.delete(id); }
          catch { /* report below; don't silently submit unsaved answers */ }
        }
      }
      if (failedWrites.current.size && !timedOut) throw new Error("Ada jawaban yang belum tersimpan. Coba kumpulkan lagi.");
      if (failedWrites.current.size && timedOut) setFinalNotice("Beberapa jawaban belum tersimpan saat waktu habis; hanya jawaban yang sudah tersimpan dinilai.");
      const res = await fetch(`/api/murid/quiz/${assignId}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "submit", submissionId: submissionId.current }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.submission) throw new Error(data.error || "Jawaban belum dikumpulkan. Coba lagi.");
      setResult(data); setSubmitted(true);
    } catch(e) {
      setError(e instanceof Error ? e.message : "Jawaban belum dikumpulkan. Coba lagi.");
      submitLock.current = false;
    } finally { setSubmitting(false); setShowConfirm(false); }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-violet-600 dark:text-violet-400" />
      </div>
    );
  }

  if (!quizData) {
    return (
      <div className="p-6 max-w-4xl mx-auto text-center py-20">
        <AlertTriangle className="w-16 h-16 text-red-300 mx-auto mb-4" />
        <h3 className="font-bold text-slate-600 dark:text-slate-300 mb-2">{error || "Kuis tidak ditemukan"}</h3>
        <Link href={tugasHref}><Button variant="outline">Kembali ke Tugasku</Button></Link>
      </div>
    );
  }

  if (submitted && result) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <Card className="p-8 text-center">
          <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <Check className="w-10 h-10 text-green-600 dark:text-green-400" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">Kuis Selesai!</h2>
          <p className="text-slate-500 dark:text-slate-400 mb-6">{quizData.quiz.title}</p>
          {finalNotice && <p role="status" className="mb-3 text-sm text-amber-700">{finalNotice}</p>}
          <div className="grid grid-cols-3 gap-2 mb-6">
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3">
              <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{result.score == null ? "Menunggu nilai" : `${Math.round(result.score)}%`}</p>
              <p className="text-xs whitespace-nowrap text-slate-500 dark:text-slate-400">Nilai</p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3">
              <p className="text-2xl font-bold whitespace-nowrap text-green-600 dark:text-green-400">{result.correctCount}</p>
              <p className="text-xs whitespace-nowrap text-slate-500 dark:text-slate-400">Benar</p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3">
              <p className="text-2xl font-bold whitespace-nowrap text-red-600 dark:text-red-400">{result.wrongCount}</p>
              <p className="text-xs whitespace-nowrap text-slate-500 dark:text-slate-400">Salah</p>
            </div>
          </div>
          {quizData.quiz.showResults && (
            <Link href={`${tugasHref}/${result.submission?.id ?? assignId}/result`}>
              <Button className="bg-violet-600 hover:bg-violet-700 text-white w-full">Lihat Detail Jawaban</Button>
            </Link>
          )}
          <Link href={tugasHref} className="block mt-3 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700">
            ← Kembali ke Tugasku
          </Link>
        </Card>
      </div>
    );
  }

  const question = quizData.questions[currentQ];
  const soal = question?.soal;
  const optionList: string[] = Array.isArray(soal?.options) ? soal.options : Array.isArray(question?.customOptions) ? question.customOptions : [];
  const customText = question?.sourceType === "CUSTOM" && optionList.length === 0;
  const belum = (q: { id: string; sourceType?: string; customOptions?: string[] | null; soal?: { type?: string; options?: string[]; kanan?: string[] } | null }) => {
    const jenis = q.soal?.type;
    if (jenis === "ISIAN_SINGKAT" || (q.sourceType === "CUSTOM" && !q.customOptions?.length)) return !(teksJawaban[q.id] ?? "").trim();
    if (jenis === "MENJODOHKAN") {
      const perlu = q.soal?.options?.length ?? 0;
      const isi = jodoh[q.id] ?? [];
      return perlu === 0 || isi.length < perlu || isi.some((item) => !item);
    }
    return answers[q.id] === undefined || answers[q.id] === null;
  };
  const unanswered = quizData.questions.filter(belum).length;

  return (
    <div className="px-4 py-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <Link aria-label="Kembali ke Tugasku" href={tugasHref} className="p-2 hover:bg-slate-100 dark:bg-slate-800/70 rounded-lg">
          <ChevronLeft className="w-5 h-5 text-slate-600 dark:text-slate-300" />
        </Link>
        <div className="text-center">
          <h1 className="font-bold text-slate-900 dark:text-slate-100">{quizData.quiz.title}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{quizData.assignment.group.name}</p>
        </div>
        {timeLeft !== null && (
          <div className={`flex items-center gap-2 px-4 py-2 rounded-xl font-mono font-bold ${timeLeft < 60 ? "bg-red-100 text-red-700" : "bg-violet-100 text-violet-700 dark:text-violet-300"}`}>
            <Clock className="w-4 h-4" />
            {formatTime(timeLeft)}
          </div>
        )}
      </div>

      {error && <p role="alert" className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
      {/* Question Navigation */}
      <div className="flex flex-wrap gap-2 mb-6">
        {quizData.questions.map((q, i) => (
          <button
            key={q.id}
            onClick={() => setCurrentQ(i)}
            className={`w-10 h-10 rounded-lg text-sm font-medium transition-all ${
              i === currentQ ? "bg-violet-600 text-white" :
              answers[q.id] !== undefined && answers[q.id] !== null ? "bg-green-100 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-800" :
              flagged.has(q.id) ? "bg-amber-100 text-amber-700 dark:text-amber-300 border border-amber-200" :
              "bg-slate-100 dark:bg-slate-800/70 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {i + 1}
            {flagged.has(q.id) && <Flag className="w-3 h-3 absolute -top-1 -right-1" />}
          </button>
        ))}
      </div>

      {/* Question */}
      {question && (
        <Card className="p-6 mb-6">
          <div className="flex items-start justify-between mb-4">
            <span className="text-sm text-slate-500 dark:text-slate-400">Soal {currentQ + 1} dari {quizData.questions.length}</span>
            <button
              onClick={() => toggleFlag(question.id)}
              className={`p-2 rounded-lg transition-colors ${flagged.has(question.id) ? "bg-amber-100 text-amber-600" : "hover:bg-slate-100 dark:bg-slate-800/70 text-slate-400"}`}
            >
              <Flag className="w-4 h-4" />
            </button>
          </div>
          <p className="text-lg font-medium text-slate-900 dark:text-slate-100 mb-6">{soal?.text || question.customText}</p>
          {soal?.type === "ISIAN_SINGKAT" || customText ? (
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              {customText ? "Jawaban (dinilai guru)" : "Jawaban singkat"}
              <input
                className="mt-2 w-full rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-base text-slate-900 dark:text-slate-100"
                value={teksJawaban[question.id] ?? ""}
                onChange={(event) => {
                  const nilai = event.target.value;
                  setTeksJawaban((prev) => ({ ...prev, [question.id]: nilai }));
                  void kirimJawaban(question.id, { answerText: nilai });
                }}
              />
            </label>
          ) : null}
          {soal?.type === "MENJODOHKAN" && Array.isArray(soal.options) ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">Pilih pasangan kanan untuk setiap istilah kiri. Semua pasangan harus tepat.</p>
              {soal.options.map((kiri: string, i: number) => (
                <label key={i} className="block">
                  <span className="mb-1 block text-sm font-semibold text-slate-800 dark:text-slate-100 break-words">{kiri}</span>
                  <select
                    className="box-border w-full max-w-full rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-3 text-sm"
                    value={(jodoh[question.id] ?? [])[i] ?? ""}
                    onChange={(event) => {
                      const berikut = [...(jodoh[question.id] ?? [])];
                      berikut[i] = event.target.value;
                      setJodoh((prev) => ({ ...prev, [question.id]: berikut }));
                      void kirimJawaban(question.id, { answerText: JSON.stringify(berikut) });
                    }}
                  >
                    <option value="">Pilih pasangan</option>
                    {(soal.kanan ?? []).map((kanan: string) => (
                      <option key={kanan} value={kanan}>{kanan}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          ) : null}
          {soal?.type !== "ISIAN_SINGKAT" && soal?.type !== "MENJODOHKAN" && optionList.length > 0 && (
            <div className="space-y-3">
              {optionList.map((opt: string, i: number) => (
                <button
                  key={i}
                  onClick={() => selectAnswer(question.id, i)}
                  className={`w-full text-left p-4 rounded-xl border-2 transition-all ${
                    answers[question.id] === i
                      ? "border-violet-500 bg-violet-50 dark:bg-violet-950/40"
                      : "border-slate-200 dark:border-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:bg-slate-800/50"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                      answers[question.id] === i ? "bg-violet-600 text-white" : "bg-slate-100 dark:bg-slate-800/70 text-slate-600"
                    }`}>
                      {String.fromCharCode(65 + i)}
                    </div>
                    <span className="text-sm">{opt}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={() => setCurrentQ(Math.max(0, currentQ - 1))}
          disabled={currentQ === 0}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 dark:bg-slate-800/70 disabled:opacity-50"
        >
          <ChevronLeft className="w-4 h-4" /> Sebelumnya
        </button>
        <span className="text-sm text-slate-400">{unanswered} belum dijawab</span>
        {currentQ < quizData.questions.length - 1 ? (
          <button
            onClick={() => setCurrentQ(currentQ + 1)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-violet-600 dark:text-violet-400 hover:bg-violet-50 dark:bg-violet-950/40"
          >
            Selanjutnya <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <Button onClick={() => setShowConfirm(true)} className="bg-violet-600 hover:bg-violet-700 text-white">
            <Check className="w-4 h-4 mr-2" /> Kumpulkan
          </Button>
        )}
      </div>

      {/* Confirm Submit Modal */}
      {showConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowConfirm(false)}>
          <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-6 max-w-sm w-full" onClick={e => e.stopPropagation()}>
            <div className="text-center mb-4">
              <AlertTriangle className="w-12 h-12 text-amber-500 dark:text-amber-400 mx-auto mb-3" />
              <h3 className="font-bold text-slate-900 dark:text-slate-100">Kumpulkan Jawaban?</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
                {unanswered > 0 ? `Masih ada ${unanswered} soal belum dijawab. ` : ""}
                Pastikan semua jawaban sudah benar.
              </p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setShowConfirm(false)} className="flex-1 py-2.5 border-2 border-slate-200 dark:border-slate-700 text-slate-600 font-bold rounded-xl">
                Periksa Lagi
              </button>
              <button onClick={() => handleSubmit(false)} disabled={submitting} className="flex-1 py-2.5 bg-violet-600 text-white font-bold rounded-xl hover:bg-violet-700 disabled:opacity-50">
                {submitting ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Ya, Kumpulkan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
