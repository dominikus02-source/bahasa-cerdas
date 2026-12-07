"use client";

import { useState, useEffect, useCallback, useRef, use, Component } from "react";
import { useRouter } from "next/navigation";
import { useKompetisiHref } from "@/lib/arena-scope";
import { ChevronLeft, ChevronRight, Flag, XCircle, MicOff, VolumeX, CircleAlert } from "lucide-react";
import { getCachedCompetition, clearCompetitionCache } from "@/lib/competition-cache";
import TestShell from "@/components/kompetensi/TestShell";
import TestHeader from "@/components/kompetensi/TestHeader";
import QuestionCard from "@/components/kompetensi/QuestionCard";
import QuestionNavigator from "@/components/kompetensi/QuestionNavigator";
import SectionProgress from "@/components/kompetensi/SectionProgress";
import SubmitConfirmModal from "@/components/kompetensi/SubmitConfirmModal";
import SimulationStart from "@/components/kompetensi/SimulationStart";
import WritingAnswer from "@/components/kompetensi/WritingAnswer";
import SpeakingRecorder from "@/components/kompetensi/SpeakingRecorder";

interface Question {
  id: string;
  text: string;
  passage?: string;
  audioUrl?: string;
  imageUrl?: string;
  type: string;
  options: any[];
  difficulty?: string;
  seksi?: string;
  kompetensi?: string;
  wordCount?: number;
}

interface SectionData {
  sectionIndex: number;
  sectionName: string;
  seksi?: string;
  timeLimit: number;
  questions: Question[];
}

interface PacketData {
  session: any;
  paket: any;
  questions: SectionData[];
}

interface SimulationLimitError {
  plan: string;
  used: number;
  limit: number;
  message: string;
}

export default function KompetisiPage({ params, searchParams: sp }: { params: Promise<{ paketId: string }>; searchParams?: Promise<{ mic?: string; speaker?: string }> }) {
  const resolvedParams = use(params);
  const router = useRouter();
  const kompetisiHref = useKompetisiHref();
  const [micAvailable, setMicAvailable] = useState(false);
  const [speakerAvailable, setSpeakerAvailable] = useState(false);
  const [deviceChecked, setDeviceChecked] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const mic = p.get("mic");
    const speaker = p.get("speaker");
    if (mic !== null && speaker !== null) {
      setMicAvailable(mic === "1");
      setSpeakerAvailable(speaker === "1");
      setDeviceChecked(true);
    }
  }, []);
  const [data, setData] = useState<PacketData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [limitError, setLimitError] = useState<SimulationLimitError | null>(null);
  // Separate from `error`: a submit failure must NOT route through the
  // full-page error view below, because its only recovery action is
  // "Coba Lagi" -> fetchTest(), which re-fetches the test and re-hydrates
  // `answers` from the server. That is correct for a load failure, but for a
  // submit failure the student's real, complete answers are still sitting in
  // memory — replacing them with whatever was last autosaved would be a second
  // way to lose them right when the student is trying to recover.
  const [submitError, setSubmitError] = useState("");
  const [currentSection, setCurrentSection] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<number[]>([]);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [timeUp, setTimeUp] = useState(false);
  const [started, setStarted] = useState(false);
  const [fontScale, setFontScale] = useState<"sm" | "md" | "lg">("md");
  const [mode, setMode] = useState<"full" | "noDevice">("full");

  const expiresAtRef = useRef<number | null>(null);
  const retriedRef = useRef(false);
  const timerStartedRef = useRef(false);
  const submittedRef = useRef(false);
  const lastSavedJsonRef = useRef("{}");
  const didAutoStart = useRef(false);

  const applyTestData = useCallback((body: any) => {
    setData(body);
    if (body.session?.answers) setAnswers(body.session.answers);
    if (body.session?.flagged) setFlagged(body.session.flagged);
    if (Number.isInteger(body.session?.currentSection)) setCurrentSection(body.session.currentSection);
    if (Number.isInteger(body.session?.currentQuestion)) setCurrentQuestion(body.session.currentQuestion);
    const savedCount = body.session?.answers ? Object.keys(body.session.answers).length : 0;
    if (body.session?.expired || savedCount > 0) setStarted(true);
    if (body.session?.expired) setTimeUp(true);

    let expiresMs: number;
    if (body.session?.expiresAt) expiresMs = new Date(body.session.expiresAt).getTime();
    else if (body.paket?.duration) expiresMs = Date.now() + body.paket.duration * 60 * 1000;
    else expiresMs = Date.now() + 30 * 60 * 1000;
    expiresAtRef.current = expiresMs;
    setTimeLeft(Math.max(0, Math.floor((expiresMs - Date.now()) / 1000)));
  }, []);

  const fetchTest = useCallback(async () => {
    setLoading(true);
    setError("");
    setLimitError(null);

    // Coba pakai cache dari pre-load (device-check page)
    const cached = getCachedCompetition(resolvedParams.paketId);
    if (cached) {
      clearCompetitionCache(resolvedParams.paketId);
      applyTestData(cached);
      setLoading(false);
      return;
    }

    try {
      // Preload soal. Jika sesi sebelumnya SUDAH SELESAI, mulai percobaan baru
      // (retry=1) satu kali — riwayat lama tetap tersimpan di halaman Hasil.
      let useRetry = false;
      for (let attempt = 0; attempt < 2; attempt++) {
        const url = `/api/kompetensi/${resolvedParams.paketId}${useRetry ? "?retry=1" : ""}`;
        const res = await fetch(url);
        const result = await res.json();

        // Premium Economy mengembalikan 403 dengan code khusus. Jangan
        // menafsirkannya sebagai payload sukses tanpa questions, karena itu
        // menghasilkan pesan palsu "Tidak ada soal tersedia".
        if (result.code === "FEATURE_LIMIT_REACHED") {
          const used = Number(result.used ?? 0);
          const limit = Number(result.limit ?? 0);
          setLimitError({
            plan: String(result.plan ?? "FREE"),
            used,
            limit,
            message:
              result.message ||
              (limit > 0
                ? `Anda telah menggunakan ${used} dari ${limit} kesempatan simulasi bulan ini.`
                : "Kuota simulasi bulan ini telah digunakan."),
          });
          return;
        }

        if (!res.ok || result.error) {
          const apiError = result.error || result.message || "Gagal memuat soal";
          const canRetry =
            result.session?.status === "COMPLETED" ||
            /sudah selesai/i.test(apiError) ||
            /sudah menyelesaikan/i.test(result.message || "");
          if (canRetry && !useRetry) {
            useRetry = true;
            retriedRef.current = true;
            continue;
          }
          if (canRetry) {
            router.push(`${kompetisiHref}/${resolvedParams.paketId}/hasil`);
            return;
          }
          setError(apiError);
          return;
        }

        // Respons sukses dibungkus helper ok() → { success, data }. Payload
        // (session/paket/questions) ada di result.data. Fallback ke result
        // untuk kompatibilitas bila suatu saat dikembalikan flat.
        const body = result.data ?? result;

        const hasQuestions =
          Array.isArray(body.questions) &&
          body.questions.some((s: any) => s.questions && s.questions.length > 0);
        if (!hasQuestions) {
          setError("Tidak ada soal tersedia untuk paket ini.");
          return;
        }

        applyTestData(body);
        return;
      }
    } catch {
      setError("Gagal memuat soal");
    } finally {
      setLoading(false);
    }
  }, [resolvedParams.paketId, router, kompetisiHref, applyTestData]);

  // Fetch test data on mount
  useEffect(() => {
    fetchTest();
  }, [fetchTest]);

  // Timer interval — runs based on expiresAtRef
  useEffect(() => {
    if (!expiresAtRef.current) return;

    timerStartedRef.current = true;

    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.floor((expiresAtRef.current! - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        setTimeUp(true);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [data?.session?.id]); // Re-run only when session changes (new test)

  // Auto-submit when time is up
  const handleSubmitRef = useRef<(auto?: boolean) => Promise<void>>(() => Promise.resolve());

  useEffect(() => {
    handleSubmitRef.current = handleSubmit;
  });

  useEffect(() => {
    if (timeUp && started && !submittedRef.current) {
      void handleSubmitRef.current(true);
    }
  }, [timeUp, started]);

  // Simpan jawaban, ragu-ragu, dan posisi. Debounce 1,5 dtk setelah berubah
  // plus setiap 15 dtk, dan saat tab ditutup. Bukan debounce yang tertunda
  // terus selama murid masih menjawab.
  const answersRef = useRef(answers);
  const flaggedRef = useRef(flagged);
  const sectionRef = useRef(currentSection);
  const questionRef = useRef(currentQuestion);
  useEffect(() => { answersRef.current = answers; }, [answers]);
  useEffect(() => { flaggedRef.current = flagged; }, [flagged]);
  useEffect(() => { sectionRef.current = currentSection; }, [currentSection]);
  useEffect(() => { questionRef.current = currentQuestion; }, [currentQuestion]);

  const saveNow = useCallback(async () => {
    const payload = {
      answers: answersRef.current,
      flagged: flaggedRef.current,
      currentSection: sectionRef.current,
      currentQuestion: questionRef.current,
    };
    const currentJson = JSON.stringify(payload);
    if (currentJson === lastSavedJsonRef.current) return;
    try {
      const res = await fetch(`/api/kompetensi/${resolvedParams.paketId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      });
      if (res.ok) lastSavedJsonRef.current = currentJson;
      if (res.status === 409) setTimeUp(true);
    } catch { /* silent — next tick retries */ }
  }, [resolvedParams.paketId]);

  useEffect(() => {
    if (!started || timeUp) return;
    const timer = setTimeout(() => { void saveNow(); }, 1500);
    return () => clearTimeout(timer);
  }, [answers, flagged, currentSection, currentQuestion, started, timeUp, saveNow]);

  useEffect(() => {
    if (!started) return;
    const interval = setInterval(() => { void saveNow(); }, 15000);
    const saveOnHide = () => { if (document.visibilityState === "hidden") void saveNow(); };
    document.addEventListener("visibilitychange", saveOnHide);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", saveOnHide);
      if (!submittedRef.current) void saveNow();
    };
  }, [started, resolvedParams.paketId, saveNow]);

  // Auto-start jika datang dari device-check (query params mic=&speaker=).
  // DILETAKKAN SEBELUM EARLY RETURN — menjaga hooks order.
  useEffect(() => {
    if (data && deviceChecked && !started && !didAutoStart.current) {
      didAutoStart.current = true;
      setStarted(true);
    }
  }, [data, deviceChecked, started]);

  const allSections = data?.questions || [];
  const sections = (() => {
    let filtered = allSections;
    if (mode === "noDevice") {
      filtered = filtered.filter((s) => !["MENDENGARKAN", "BERBICARA"].includes((s.seksi || "").toUpperCase()));
    }
    if (deviceChecked) {
      if (!micAvailable) {
        filtered = filtered.filter((s) => (s.seksi || "").toUpperCase() !== "BERBICARA");
      }
      if (!speakerAvailable) {
        filtered = filtered.filter((s) => (s.seksi || "").toUpperCase() !== "MENDENGARKAN");
      }
    }
    return filtered;
  })();
  const currentSectionData = sections[currentSection];
  const questions = currentSectionData?.questions || [];
  const currentQ = questions[currentQuestion];

  const curSeksi = (currentSectionData?.seksi || "").toUpperCase();
  // Metadata konstruktif (rubrik/batas) disimpan di field `options` untuk soal esai/lisan.
  const cmeta: any =
    currentQ?.options && typeof currentQ.options === "object" && !Array.isArray(currentQ.options)
      ? currentQ.options
      : {};

  const getAbsoluteIndex = (sIdx: number, qIdx: number) => {
    let idx = 0;
    for (let s = 0; s < sIdx; s++) {
      idx += sections[s]?.questions.length || 0;
    }
    return idx + qIdx;
  };
  const absoluteIdx = getAbsoluteIndex(currentSection, currentQuestion);
  const isFlagged = flagged.includes(absoluteIdx);

  const selectAnswer = (questionId: string, optionId: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: optionId }));
  };

  const toggleFlag = () => {
    setFlagged((prev) =>
      prev.includes(absoluteIdx)
        ? prev.filter((f) => f !== absoluteIdx)
        : [...prev, absoluteIdx]
    );
  };

  const goToQuestion = (sectionIdx: number, qIdx: number) => {
    setCurrentSection(sectionIdx);
    setCurrentQuestion(qIdx);
  };

  const goNext = () => {
    if (currentQuestion < questions.length - 1) {
      setCurrentQuestion((q) => q + 1);
    } else if (currentSection < sections.length - 1) {
      setCurrentSection((s) => s + 1);
      setCurrentQuestion(0);
    }
  };

  const goPrev = () => {
    if (currentQuestion > 0) {
      setCurrentQuestion((q) => q - 1);
    } else if (currentSection > 0) {
      const prevSection = sections[currentSection - 1];
      setCurrentSection((s) => s - 1);
      setCurrentQuestion((prevSection?.questions?.length || 1) - 1);
    }
  };

  const handleSubmit = async (autoSubmit = false) => {
    if (!autoSubmit) {
      setShowConfirm(true);
      return;
    }
    if (submitting || submittedRef.current) return;
    submittedRef.current = true;
    await saveNow();

    setSubmitting(true);
    setSubmitError("");
    try {
      const res = await fetch(`/api/kompetensi/${resolvedParams.paketId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, timeSpent: (data?.paket?.duration || 30) * 60 - timeLeft }),
      });
      const result = await res.json();
      if (result.success) {
        const sbody = result.data ?? result;
        router.push(`${kompetisiHref}/${resolvedParams.paketId}/hasil?attempt=${sbody.attemptNumber}`);
      } else {
        setSubmitError(result.error || "Submit gagal. Jawaban Anda masih tersimpan — coba kirim lagi.");
        submittedRef.current = false;
      }
    } catch {
      setSubmitError("Tidak dapat terhubung ke server. Jawaban Anda masih tersimpan — coba kirim lagi.");
      submittedRef.current = false;
    } finally {
      setSubmitting(false);
      setShowConfirm(false);
    }
  };

  const answeredCount = sections.reduce((s, sec) => s + sec.questions.filter((q) => answers[q.id]).length, 0);
  const totalQuestions = sections.reduce((s, sec) => s + sec.questions.length, 0);
  const flaggedCount = flagged.length;

  if (loading) {
    return (
      <TestShell>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center">
            <div className="w-10 h-10 border-3 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm text-slate-500">Memuat soal...</p>
          </div>
        </div>
      </TestShell>
    );
  }

  if (limitError) {
    return (
      <TestShell>
        <div className="flex items-center justify-center min-h-[60vh] px-4">
          <div className="text-center bg-white rounded-2xl p-8 shadow-sm max-w-md border border-amber-200">
            <CircleAlert className="w-14 h-14 text-amber-500 mx-auto mb-4" />
            <h2 className="font-bold text-lg mb-2 text-slate-800">Kuota simulasi bulan ini sudah digunakan</h2>
            <p className="text-sm text-slate-600">{limitError.message}</p>
            <p className="text-xs text-slate-400 mt-2 mb-5">
              Kuota akan tersedia kembali pada awal bulan berikutnya.
            </p>
            <button
              onClick={() => router.back()}
              className="w-full px-6 py-2.5 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-colors"
            >
              Kembali
            </button>
          </div>
        </div>
      </TestShell>
    );
  }

  if (error) {
    return (
      <TestShell>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center bg-white rounded-2xl p-8 shadow-sm max-w-md border border-slate-200">
            <XCircle className="w-14 h-14 text-red-400 mx-auto mb-4" />
            <h2 className="font-bold text-lg mb-2 text-slate-800">{error}</h2>
            <p className="text-sm text-slate-500 mb-4">Paket simulasi tidak dapat dimuat. Silakan coba lagi.</p>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => { setError(""); fetchTest(); }}
                className="px-6 py-2.5 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-colors"
              >
                Coba Lagi
              </button>
              <button
                onClick={() => router.back()}
                className="px-6 py-2.5 border-2 border-slate-200 text-slate-600 rounded-xl font-bold hover:bg-slate-50 transition-colors"
              >
                Kembali
              </button>
            </div>
          </div>
        </div>
      </TestShell>
    );
  }

  // Layar mulai simulasi: pilih mode perangkat (dengan/tanpa).
  // Tidak muncul jika dari device-check (auto-start).
  if (data && !started) {
    return (
      <ErrorBoundary>
        <SimulationStart
          paketId={resolvedParams.paketId}
          title={data.paket?.title || "Simulasi"}
          sections={allSections}
          ready={!!data}
          onStart={(m) => {
            setMode(m);
            setCurrentSection(0);
            setCurrentQuestion(0);
            setStarted(true);
          }}
          onExit={() => router.back()}
        />
      </ErrorBoundary>
    );
  }

  if (!currentQ) {
    // Check if any section has questions
    const hasAnyQuestion = sections.some(s => s.questions.length > 0);
    if (!hasAnyQuestion) {
      return (
        <TestShell>
          <div className="flex items-center justify-center min-h-[60vh]">
            <div className="text-center bg-white rounded-2xl p-8 shadow-sm max-w-md border border-slate-200">
              <XCircle className="w-14 h-14 text-slate-300 mx-auto mb-4" />
              <p className="text-slate-500 mb-4">Tidak ada soal tersedia untuk paket ini.</p>
              <button
                onClick={() => router.back()}
                className="mt-4 px-6 py-2.5 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-colors"
              >
                Kembali
              </button>
            </div>
          </div>
        </TestShell>
      );
    }
    // Skip sections with 0 questions (e.g., listening without audio)
    const nextSectionWithQuestions = sections.find(s => s.questions.length > 0);
    if (nextSectionWithQuestions) {
      setCurrentSection(nextSectionWithQuestions.sectionIndex);
      setCurrentQuestion(0);
    }
  }

  return (
    <ErrorBoundary>
    <div className="min-h-screen bg-gradient-to-br from-zinc-50 via-white to-zinc-100">
      <TestHeader
        title={data?.paket?.title || "Latihan"}
        type={data?.paket?.type || ""}
        currentSection={currentSection}
        totalSections={sections.length}
        currentQuestion={currentQuestion}
        totalInSection={questions.length}
        timeLeft={timeLeft}
        answeredCount={answeredCount}
        totalQuestions={totalQuestions}
        onExit={() => {
          void saveNow();
          if (answeredCount > 0 && !timeUp) {
            if (confirm("Jawaban sudah tersimpan. Anda bisa melanjutkan selama waktu belum habis. Keluar sekarang?")) {
              router.back();
            }
          } else {
            router.back();
          }
        }}
        fontScale={fontScale}
        onFontScale={(scale) => {
          setFontScale(scale);
          try { localStorage.setItem("bc.exam.font", scale); } catch { /* abaikan */ }
        }}
      />

      <div className="max-w-5xl mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-6">
        {submitError && (
          <div className="mb-4 flex items-start gap-3 rounded-xl border-2 border-red-200 bg-red-50 p-4">
            <XCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-bold text-red-700">Gagal mengirim jawaban</p>
              <p className="text-sm text-red-600 mt-0.5">{submitError}</p>
            </div>
            <button
              onClick={() => setSubmitError("")}
              className="text-red-400 hover:text-red-600 shrink-0"
              aria-label="Tutup"
            >
              <XCircle className="w-5 h-5" />
            </button>
          </div>
        )}
        <div className="flex gap-4 sm:gap-6">
          {/* Side section progress (desktop) */}
          <aside className="hidden lg:block w-56 shrink-0">
            <div className="sticky top-24">
              <SectionProgress
                sections={sections}
                currentSection={currentSection}
                answers={answers}
                flagged={flagged}
                onGoToSection={(sIdx) => {
                  setCurrentSection(sIdx);
                  setCurrentQuestion(0);
                }}
              />
            </div>
          </aside>

          {/* Main content */}
          <div className="flex-1 min-w-0 space-y-4 sm:space-y-5">
            {/* Section progress (mobile) */}
            <div className="lg:hidden">
              <SectionProgress
                sections={sections}
                currentSection={currentSection}
                answers={answers}
                flagged={flagged}
                onGoToSection={(sIdx) => {
                  setCurrentSection(sIdx);
                  setCurrentQuestion(0);
                }}
              />
            </div>

            {/* Device notice */}
            {deviceChecked && (!micAvailable || !speakerAvailable) && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2">
                {!micAvailable ? <MicOff className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" /> : null}
                {!speakerAvailable && micAvailable ? <VolumeX className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" /> : null}
                <p className="text-xs text-amber-700">
                  {
                    !micAvailable && !speakerAvailable
                      ? "Mikrofon dan speaker tidak terdeteksi. Soal Mendengarkan dan Berbicara dilewati."
                      : !micAvailable
                      ? "Mikrofon tidak terdeteksi. Soal Berbicara dilewati."
                      : "Speaker/headset tidak terdeteksi. Soal Mendengarkan dilewati."
                  }
                </p>
              </div>
            )}

            {/* Time up banner */}
            {timeUp && (
              <div className="bg-bc-danger-soft border-2 border-bc-line rounded-bc-tile p-4 text-center" role="status">
                <p className="text-sm font-bold text-bc-danger mb-2">Waktu habis. Jawaban dikirim otomatis.</p>
                {submitError && (
                  <button
                    type="button"
                    onClick={() => handleSubmit(true)}
                    disabled={submitting}
                    className="px-6 py-2.5 bg-bc-danger text-bc-bg rounded-bc-ctl font-bold disabled:opacity-50 text-sm min-h-11"
                  >
                    {submitting ? "Mengirim..." : "Kirim Jawaban"}
                  </button>
                )}
              </div>
            )}

            {curSeksi === "MENULIS" ? (
              <WritingAnswer
                key={currentQ.id}
                questionId={currentQ.id}
                questionNumber={currentQuestion + 1}
                sectionName={currentSectionData?.sectionName || "Menulis"}
                prompt={currentQ.text}
                instruction={cmeta.instruction}
                passage={currentQ.passage}
                imageUrl={currentQ.imageUrl}
                minWords={cmeta?.constraints?.minWords}
                maxWords={cmeta?.constraints?.maxWords || currentQ.wordCount || undefined}
                value={answers[currentQ.id] || ""}
                onChange={selectAnswer}
              />
            ) : curSeksi === "BERBICARA" ? (
              <SpeakingRecorder
                key={currentQ.id}
                questionId={currentQ.id}
                questionNumber={currentQuestion + 1}
                sectionName={currentSectionData?.sectionName || "Berbicara"}
                prompt={currentQ.text}
                instruction={cmeta.instruction}
                passage={currentQ.passage}
                imageUrl={currentQ.imageUrl}
                prepSec={cmeta?.constraints?.preparationTimeSec ?? 30}
                recordSec={cmeta?.constraints?.responseTimeSec ?? 60}
                value={answers[currentQ.id] || ""}
                onChange={selectAnswer}
              />
            ) : (
              <QuestionCard
                key={currentQ.id}
                questionNumber={currentQuestion + 1}
                totalInSection={questions.length}
                sectionName={currentSectionData?.sectionName || ""}
                question={currentQ}
                selectedAnswer={answers[currentQ.id] || null}
                isFlagged={isFlagged}
                onSelectAnswer={selectAnswer}
                onToggleFlag={toggleFlag}
                locked={timeUp}
                fontScale={fontScale}
                isListening={curSeksi === "MENDENGARKAN" || currentQ.type?.toLowerCase() === "listening" || currentQ.type?.toLowerCase() === "mendengarkan"}
              />
            )}

            {/* Navigation buttons */}
            <div className="flex items-center justify-between gap-3">
              <button
                onClick={goPrev}
                disabled={currentSection === 0 && currentQuestion === 0}
                className="flex items-center gap-1.5 px-4 py-3 bg-white border border-zinc-200 text-zinc-600 rounded-2xl text-sm font-medium hover:bg-zinc-50 hover:border-zinc-300 disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-sm"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Sebelumnya</span>
                <span className="sm:hidden">Sebelum</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={toggleFlag}
                  className={`flex items-center gap-1.5 px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-medium transition-colors border ${
                    isFlagged
                      ? "bg-amber-50 text-amber-600 border-amber-200"
                      : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50"
                  } shadow-sm`}
                >
                  <Flag className={`w-3.5 h-3.5 ${isFlagged ? "fill-amber-500" : ""}`} />
                  <span className="hidden sm:inline">{isFlagged ? "Sudah ditandai" : "Tandai"}</span>
                  <span className="sm:hidden">{isFlagged ? "Ditandai" : "Tandai"}</span>
                </button>
              </div>

              <button
                onClick={goNext}
                disabled={currentQuestion === questions.length - 1 && currentSection === sections.length - 1}
                className="flex items-center gap-1.5 px-5 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-2xl text-sm font-bold hover:from-emerald-700 hover:to-teal-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-md"
              >
                <span className="hidden sm:inline">Selanjutnya</span>
                <span className="sm:hidden">Lanjut</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Bottom bar */}
            <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/70 shadow-sm p-3 sm:p-4">
              <div className="flex items-center justify-between gap-3">
                <QuestionNavigator
                  sections={sections}
                  currentSection={currentSection}
                  currentQuestion={currentQuestion}
                  answers={answers}
                  flagged={flagged}
                  onGoToQuestion={goToQuestion}
                />

                <div className="flex items-center gap-2">
                  <div className="hidden sm:flex items-center gap-1.5 text-[10px] sm:text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-emerald-100 border border-emerald-300" />
                      Dijawab
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-amber-100 border border-amber-300" />
                      Ragu
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-slate-50 border border-slate-200" />
                      Kosong
                    </span>
                  </div>

                  <button
                    onClick={() => setShowConfirm(true)}
                    disabled={submitting || timeUp}
                    className="px-4 sm:px-6 py-2.5 sm:py-3 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 transition-colors text-xs sm:text-sm shadow-sm disabled:opacity-50"
                  >
                    Kirim Jawaban
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <SubmitConfirmModal
        open={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={() => handleSubmit(true)}
        submitting={submitting}
        answeredCount={answeredCount}
        totalQuestions={totalQuestions}
        flaggedCount={flaggedCount}
        sections={sections}
        answers={answers}
        timeUp={timeUp}
      />
    </div>
    </ErrorBoundary>
  );
}

class ErrorBoundary extends Component<{ children: any }, { hasError: boolean; error: string }> {
  constructor(props: { children: any }) {
    super(props);
    this.state = { hasError: false, error: "" };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: Error) {
    this.setState({ error: error.message || "Terjadi kesalahan" });
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center bg-white rounded-2xl p-8 shadow-sm max-w-md border border-slate-200">
            <h2 className="font-bold text-lg mb-2 text-slate-800">
              {this.state.error || "Terjadi kesalahan"}
            </h2>
            <p className="text-sm text-slate-500 mb-4">Coba muat ulang halaman.</p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-colors"
            >
              Muat Ulang
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
