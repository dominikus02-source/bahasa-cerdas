"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { setQuiet } from "@/lib/notif-quiet"
import { motion, AnimatePresence, useAnimationControls } from "framer-motion";
import {
  Check, X, Zap, Flame, Trophy, Timer, RotateCcw, Loader2,
  Sparkles, Volume2, VolumeX, Lock, Star, ChevronRight, Play, Heart
} from "lucide-react";
import Burst from "@/components/game/Burst";
import ComboFlash from "@/components/game/ComboFlash";
import { sfx, haptic, isSoundOn, toggleSound, startBGM, stopBGM } from "@/lib/game/sound";
import GameBackButton from "@/components/game/GameBackButton";

interface Q {
  id: string;
  soal: string;
  opsi: string[];
  jawaban: number;
  penjelasan: string;
}

type Screen = "start" | "levels" | "playing" | "result";

/* ---------- LEVELS ---------- */
type Level = {
  id: number;
  name: string;
  count: number;
  time: number;
  color: string;
  topic: string;
};

const LEVELS: Level[] = [
  { id: 1, name: "Pemula", count: 8, time: 60, color: "#FF6B6B", topic: "Dasar" },
  { id: 2, name: "Siaga", count: 10, time: 55, color: "#F59E0B", topic: "Dasar" },
  { id: 3, name: "Petarung", count: 12, time: 55, color: "#10B981", topic: "Menengah" },
  { id: 4, name: "Jawara", count: 14, time: 50, color: "#38BDF8", topic: "Menengah" },
  { id: 5, name: "Pahlawan", count: 15, time: 50, color: "#8B5CF6", topic: "Sulit" },
  { id: 6, name: "Legenda", count: 18, time: 45, color: "#EC4899", topic: "Sulit" },
  { id: 7, name: "Dewa", count: 20, time: 45, color: "#F43F5E", topic: "Expert" },
  { id: 8, name: "Naga", count: 20, time: 40, color: "#14B8A6", topic: "Expert" },
  { id: 9, name: "Maha Guru", count: 20, time: 40, color: "#6366F1", topic: "Master" },
];

/* ---------- SAVE SYSTEM ---------- */
type Saved = {
  unlocked: number[];
  best: Record<number, number>;
  stars: Record<number, number>;
};

function loadSaved(): Saved {
  try {
    const raw = localStorage.getItem("benar-salah-progress");
    if (raw) {
      const d = JSON.parse(raw);
      return {
        unlocked: d.unlocked || [1],
        best: d.best || {},
        stars: d.stars || {},
      };
    }
  } catch { /* abaikan */ }
  return { unlocked: [1], best: {}, stars: {} };
}

function saveSaved(s: Saved) {
  try {
    localStorage.setItem("benar-salah-progress", JSON.stringify(s));
  } catch { /* abaikan */ }
}

function starsFor(acc: number, gameOver: boolean): number {
  if (gameOver) return 0;
  if (acc >= 90) return 3;
  if (acc >= 70) return 2;
  if (acc >= 40) return 1;
  return 0;
}

/* ---------- COMPONENT ---------- */
export default function BenarSalah({ backHref = "/arena/game" }: { backHref?: string }) {
  // Dari dasbor Guru tombol kembali menuju menu gim Guru, bukan Arena.
  const backLabel = backHref === "/arena/game" ? "Kembali ke Arena" : "Menu Gim";
  const [screen, setScreen] = useState<Screen>("start");
  const [saved, setSaved] = useState<Saved>({ unlocked: [1], best: {}, stars: {} });
  const [levelId, setLevelId] = useState(1);
  const [questions, setQuestions] = useState<Q[]>([]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(60);
  const [lives, setLives] = useState(3);
  const [flash, setFlash] = useState<null | "ok" | "no">(null);
  const [result, setResult] = useState<null | {
    score: number; correct: number; wrong: number;
    accuracy: number; stars: number; maxCombo: number;
    gameOver: boolean; timeUp: boolean;
  }>(null);
  const [burst, setBurst] = useState(0);
  const [soundOn, setSoundOn] = useState(true);
  const [loading, setLoading] = useState(false);

  const controls = useAnimationControls();
  const lockRef = useRef(false);
  const finished = useRef(false);
  const transition = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<AbortController | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [reward, setReward] = useState("");
  const [mistakes, setMistakes] = useState<Array<{ question: Q; shown: number }>>([]);

  const level = LEVELS.find((l) => l.id === levelId) || LEVELS[0];
  const current = questions[idx];

  const candidateIdx = useMemo(() => {
    if (!current) return 0;
    if (Math.random() < 0.5) return current.jawaban;
    const wrong = current.opsi.map((_, i) => i).filter((i) => i !== current.jawaban);
    return wrong[Math.floor(Math.random() * wrong.length)] ?? current.jawaban;
  }, [idx, current]);

  /* Init */
  // NOTIFICATION 1.0 — game quiet mode: reward global tidak menutupi gameplay;
  // reset otomatis saat keluar game/unmount (tidak ada quiet tersisa).
  useEffect(() => {
    setQuiet(screen === "playing")
    return () => setQuiet(false)
  }, [screen]);

  useEffect(() => {
    setSaved(loadSaved());
    try { setSoundOn(isSoundOn()); } catch { /* abaikan */ }
  }, []);

  /* Reset on unmount */
  useEffect(() => () => {
    stopBGM();
    pending.current?.abort();
    if (transition.current) clearTimeout(transition.current);
  }, []);

  /* Timer */
  useEffect(() => {
    if (screen !== "playing") return;
    if (timeLeft <= 0) {
      finish(score, correctCount, wrongCount, bestCombo, lives <= 0, true);
      return;
    }
    if (timeLeft <= 5) sfx.tick?.();
    const t = setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [screen, timeLeft]);

  /* Keyboard */
  useEffect(() => {
    if (screen !== "playing") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || timeLeft <= 0) return;
      if (e.key === "ArrowLeft") answer(true);
      if (e.key === "ArrowRight") answer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen, idx, questions, candidateIdx, score, combo, correctCount, wrongCount, lives, bestCombo, timeLeft]);

  const gameSessionIdRef = useRef("");

  const startLevel = useCallback(async (id: number) => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    gameSessionIdRef.current = crypto.randomUUID();
    if (transition.current) clearTimeout(transition.current);
    setLoadError(false);
    setMistakes([]);
    setReward("");
    sfx.start();
    setSoundOn(isSoundOn());
    startBGM();
    setLoading(true);
    setLevelId(id);
    setIdx(0);
    setScore(0);
    setCombo(0);
    setBestCombo(0);
    setCorrectCount(0);
    setWrongCount(0);
    setLives(3);
    setFlash(null);
    setResult(null);
    finished.current = false;
    lockRef.current = false;

    const lv = LEVELS.find((l) => l.id === id) || LEVELS[0];
    try {
      const res = await fetch(`/api/game/menara?count=${lv.count}`, { cache: "no-store", signal: controller.signal });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error();
      }
      if (controller.signal.aborted) throw new Error();
      setQuestions(data.questions);
      setTimeLeft(lv.time);
      setScreen("playing");
    } catch {
      stopBGM();
      setLoadError(true);
      setScreen("levels");
    } finally {
      clearTimeout(timeout);
      pending.current = null;
      setLoading(false);
    }
  }, []);

  const finish = useCallback((
    finalScore: number, finalCorrect: number, finalWrong: number,
    finalMaxCombo: number, gameOver: boolean, timeUp: boolean
  ) => {
    if (finished.current) return;
    finished.current = true;
    if (transition.current) clearTimeout(transition.current);
    stopBGM();
    const total = finalCorrect + finalWrong;
    const accuracy = total === 0 ? 0 : Math.round((finalCorrect / total) * 100);
    const stars = starsFor(accuracy, gameOver);


    if (!gameOver && finalScore > 0) {
      sfx.win();
      haptic([40, 40, 80]);
      setBurst((b) => b + 1);
    } else if (gameOver) {
      sfx.gameover?.();
      haptic(120);
    }

    setResult({ score: finalScore, correct: finalCorrect, wrong: finalWrong, accuracy, stars, maxCombo: finalMaxCombo, gameOver, timeUp });
    setScreen("result");

    /* Save progress */
    setSaved((prev) => {
      const next = { ...prev, best: { ...prev.best }, stars: { ...prev.stars }, unlocked: [...prev.unlocked] };
      if (!gameOver && stars >= 1) {
        if (!next.best[levelId] || finalScore > next.best[levelId]) next.best[levelId] = finalScore;
        if (!next.stars[levelId] || stars > next.stars[levelId]) next.stars[levelId] = stars;
        const nid = levelId + 1;
        if (nid <= LEVELS.length && !next.unlocked.includes(nid)) next.unlocked.push(nid);
      }
      saveSaved(next);
      return next;
    });

    /* XP */
    if (finalScore > 0) {
      const session = gameSessionIdRef.current;
      setReward("Memeriksa XP…");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      fetch("/api/game/xp", {
        signal: controller.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          score: finalScore,
          correct: finalCorrect,
          wrong: finalWrong,
          maxStreak: finalMaxCombo,
          gameType: "BENAR_SALAH",
          gameSessionId: session,
        }),
      }).then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!Number.isFinite(data.xpEarned)) throw new Error();
        if (session !== gameSessionIdRef.current) return;
        const coins = Number.isFinite(data.koin) && data.koin > 0 ? ` · +${data.koin} koin` : "";
        setReward(data.kuotaHarianHabis && data.xpEarned === 0
          ? "Batas XP hari ini tercapai."
          : `+${data.xpEarned} XP${coins}`);
      }).catch(() => {
        if (session === gameSessionIdRef.current) setReward("XP belum terkonfirmasi. Periksa profilmu nanti.");
      }).finally(() => clearTimeout(timeout));
    }
  }, [levelId]);

  const answer = (saidBenar: boolean) => {
    if (lockRef.current || finished.current || timeLeft <= 0 || screen !== "playing") return;
    lockRef.current = true;

    const isCorrect = (candidateIdx === current.jawaban) === saidBenar;
    const newCorrect = isCorrect ? correctCount + 1 : correctCount;
    const newWrong = isCorrect ? wrongCount : wrongCount + 1;
    const newLives = isCorrect ? lives : lives - 1;

    if (isCorrect) {
      const newScore = score + 1;
      const newCombo = combo + 1;
      setScore(newScore);
      setCombo(newCombo);
      setBestCombo((b) => Math.max(b, newCombo));
      setCorrectCount(newCorrect);
      if (newCombo >= 3) sfx.combo?.(newCombo);
      else sfx.correct?.();
      haptic(25);
      setBurst((b) => b + 1);
      setFlash("ok");
    } else {
      setMistakes(prev => [...prev, { question: current, shown: candidateIdx }]);
      setCombo(0);
      setWrongCount(newWrong);
      setLives(newLives);
      sfx.wrong?.();
      haptic([60, 40, 60]);
      setFlash("no");
      controls.start({ x: [0, -10, 10, -7, 7, 0], transition: { duration: 0.4 } });
    }

    const delay = isCorrect ? 320 : 620;
    transition.current = setTimeout(() => {
      setFlash(null);
      lockRef.current = false;

      if (newLives <= 0) {
        finish(score + (isCorrect ? 1 : 0), newCorrect, newWrong, bestCombo, true, false);
        return;
      }

      const next = idx + 1;
      if (next >= questions.length) {
        finish(score + (isCorrect ? 1 : 0), newCorrect, newWrong, Math.max(bestCombo, isCorrect ? combo + 1 : 0), false, false);
        return;
      }

      setIdx(next);
    }, delay);
  };

  /* ---------- RENDER HELPERS ---------- */
  const timePct = (timeLeft / level.time) * 100;
  const chunky = "border-4 border-[#161B3A] dark:border-white/25 shadow-[6px_6px_0_#059669]";
  const btnBase = `inline-flex items-center justify-center gap-2 font-extrabold rounded-2xl ${chunky} transition-transform active:translate-x-1.5 active:translate-y-1.5 active:shadow-none hover:-translate-x-0.5 hover:-translate-y-0.5`;

  if (loading || loadError) {
    return (
      <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-bc-bg p-6 text-center text-bc-text">
        {loading ? <p role="status">Menyiapkan soal…</p> : <>
          <p role="alert">Soal belum bisa dimuat. Periksa koneksimu.</p>
          <Button variant="accent" onClick={() => startLevel(levelId)}>Coba lagi</Button>
          <Button variant="secondary" onClick={() => setLoadError(false)}>Pilih tingkat lain</Button>
        </>}
        <GameBackButton href={backHref} label={backLabel} title={backLabel} />
      </div>
    );
  }

  /* ---------- START SCREEN ---------- */
  if (screen === "start") {
    return (
      <div className="game-env game-env-benar fixed inset-0 z-[60] overflow-y-auto game-env-bg bg-gradient-to-b from-[#FFF6E0] to-[#FFE2C7] dark:from-[#071510] dark:to-[#0D2018] text-[#161B3A] dark:text-[#F1EDFF]">
        <style>{`@keyframes bs-float1{0%,100%{transform:translate(0,0) rotate(6deg)}50%{transform:translate(16px,-22px) rotate(18deg)}}
        @keyframes bs-float2{0%,100%{transform:translate(0,0) rotate(0)}50%{transform:translate(-18px,16px) rotate(-12deg)}}
        @keyframes bs-pop{0%{transform:scale(0) rotate(-30deg)}60%{transform:scale(1.3) rotate(8deg)}100%{transform:scale(1) rotate(0)}}
        @keyframes bs-fade{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        @keyframes bs-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
        .bs-screen{animation:bs-fade .35s ease}
        .bs-star{animation:bs-pop .5s ease}
        .bs-logo{animation:bs-pulse 1.4s ease-in-out infinite}`}</style>
        {/* Dekorasi Melayang */}
        <div className="pointer-events-none fixed top-[8%] left-[3%] w-16 h-16 bg-[#FF6B6B] border-4 border-[#161B3A] dark:border-white/25 rounded-3xl" style={{ animation: "bs-float1 9s ease-in-out infinite" }} />
        <div className="pointer-events-none fixed top-[16%] right-[5%] w-12 h-12 bg-[#38BDF8] border-4 border-[#161B3A] dark:border-white/25 rounded-full" style={{ animation: "bs-float2 10s ease-in-out infinite" }} />
        <div className="pointer-events-none fixed bottom-[14%] left-[2%] w-14 h-14 bg-[#FBBF24] border-4 border-[#161B3A] dark:border-white/25 rounded-2xl" style={{ animation: "bs-float1 11s ease-in-out infinite" }} />
        <div className="pointer-events-none fixed bottom-[10%] right-[4%] w-11 h-11 bg-[#4ADE80] border-4 border-[#161B3A] dark:border-white/25 rounded-[30%_70%_70%_30%]" style={{ animation: "bs-float2 8s ease-in-out infinite" }} />

        <div className="relative max-w-xl mx-auto px-4 py-5 min-h-full flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <GameBackButton href={backHref} label={backLabel} title={backLabel} />
              <div className={`bs-logo w-11 h-11 bg-[#10B981] rounded-2xl ${chunky} !shadow-[4px_4px_0_#059669] flex items-center justify-center`}>
                <Zap className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="font-extrabold text-xl leading-none">Benar Salah</div>
                <div className="text-[11px] font-semibold opacity-60 mt-0.5">Tes kecepatan & ketepatan</div>
              </div>
            </div>
            <button onClick={() => setSoundOn((m) => { toggleSound(); return !m; })} className={`${btnBase} game-sound-btn w-11 h-11 text-[#161B3A] dark:text-[#F1EDFF] hover:bg-slate-50 dark:hover:bg-slate-700`} aria-label={soundOn ? "Matikan suara" : "Nyalakan suara"}>
              {soundOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
          </div>

          <div className="bs-screen game-env-card bg-white dark:bg-gradient-to-br dark:from-[#0E2820] dark:to-[#16342C] rounded-3xl p-6 text-center flex-1 flex flex-col items-center justify-center">
            <span className="inline-block px-4 py-1.5 bg-[#FBBF24] border-[3px] border-[#161B3A] dark:border-white/25 rounded-full font-extrabold text-xs shadow-[3px_3px_0_#059669] mb-4">9 tingkat · 3 nyawa</span>
            <h1 className="font-extrabold text-4xl mb-2">Benar atau <span className="text-[#FF6B6B]">Salah?</span></h1>
            <p className="opacity-70 text-sm max-w-sm mb-1">Baca soal dan jawaban yang muncul. Apakah jawabannya <b>benar</b> atau <b>salah</b>?</p>
            <p className="text-xs opacity-50 mb-6">Jawaban benar berturut-turut membentuk rentetan.</p>

            <div className="grid grid-cols-3 gap-2.5 mb-6 w-full max-w-xs">
              <div className="bg-[#4ADE80] border-[3px] border-[#161B3A] dark:border-white/25 rounded-xl p-2 shadow-[3px_3px_0_#059669]">
                <div className="text-[10px] font-extrabold uppercase opacity-70">Benar</div>
                <div className="font-extrabold text-lg">+1</div>
              </div>
              <div className="bg-[#FBBF24] border-[3px] border-[#161B3A] dark:border-white/25 rounded-xl p-2 shadow-[3px_3px_0_#059669]">
                <div className="text-[10px] font-extrabold uppercase opacity-70">Rentetan</div>
                <div className="font-extrabold text-lg">Kombo</div>
              </div>
              <div className="bg-[#FF6B6B] text-white border-[3px] border-[#161B3A] dark:border-white/25 rounded-xl p-2 shadow-[3px_3px_0_#059669]">
                <div className="text-[10px] font-extrabold uppercase opacity-70">Salah</div>
                <div className="font-extrabold text-lg">-1 ❤️</div>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-3 mb-2">
              <button className={`${btnBase} px-6 py-3.5 bg-[#FF6B6B] text-white text-lg`} onClick={() => setScreen("levels")}>
                <Play className="w-5 h-5" /> Pilih Tingkat
              </button>
              <Button variant="secondary" onClick={() => startLevel(1)}>
                Mulai tingkat 1
              </Button>
            </div>
          </div>
          <p className="text-center text-[11px] opacity-50 mt-4 pb-4">Raih satu bintang untuk membuka tingkat berikutnya.</p>
        </div>
      </div>
    );
  }

  /* ---------- LEVELS SCREEN ---------- */
  if (screen === "levels") {
    return (
      <div className="game-env game-env-benar fixed inset-0 z-[60] overflow-y-auto bg-gradient-to-b from-[#FFF6E0] to-[#FFE2C7] dark:from-[#071510] dark:to-[#0D2018] text-[#161B3A] dark:text-[#F1EDFF]">
        <style>{`.bs-screen{animation:bs-fade .35s ease}`}</style>
        <div className="relative max-w-xl mx-auto px-4 py-5 min-h-full flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <GameBackButton onClick={() => setScreen("start")} label="Kembali ke Benar/Salah" title="Kembali ke menu Benar/Salah" />
            <h2 className="font-extrabold text-2xl">Pilih Tingkat</h2>
            <div className="w-11 sm:w-[110px]" />
          </div>
          <section aria-label="Perjalanan level Benar atau Salah" className="mb-5 rounded-3xl border-2 border-emerald-300/60 bg-gradient-to-br from-lime-100 via-cyan-50 to-fuchsia-100 p-4 shadow-lg dark:border-emerald-500/30 dark:from-emerald-950 dark:via-slate-900 dark:to-violet-950">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Misi Penakluk Fakta</p>
                <h3 className="text-xl font-black">Buktikan Ketelitianmu!</h3>
                <p className="text-xs opacity-75">Kuasai tantangan, kumpulkan bintang, dan buka level baru.</p>
              </div>
              <div className="shrink-0 rounded-2xl bg-white/80 px-3 py-2 text-center shadow-sm dark:bg-white/10">
                <span className="block text-2xl font-black tabular-nums">{LEVELS.filter((lv) => saved.unlocked.includes(lv.id)).length}/{LEVELS.length}</span>
                <span className="text-[10px] font-bold uppercase">Terbuka</span>
              </div>
            </div>
            <div role="progressbar" aria-label="Level terbuka" aria-valuemin={0} aria-valuemax={LEVELS.length} aria-valuenow={LEVELS.filter((lv) => saved.unlocked.includes(lv.id)).length} className="mt-4 h-3 overflow-hidden rounded-full bg-white/70 ring-1 ring-emerald-200 dark:bg-white/15 dark:ring-emerald-400/20">
              <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-fuchsia-500 transition-all duration-500" style={{ width: `${(LEVELS.filter((lv) => saved.unlocked.includes(lv.id)).length / LEVELS.length) * 100}%` }} />
            </div>
            <p className="mt-2 text-xs font-semibold">⭐ {LEVELS.reduce((sum, lv) => sum + (saved.stars[lv.id] || 0), 0)} dari {LEVELS.length * 3} bintang terkumpul</p>
          </section>
          <div className="bs-screen bg-white dark:bg-gradient-to-br dark:from-[#0E2820] dark:to-[#16342C] rounded-3xl p-5 shadow-[6px_6px_0_#059669] border-4 border-[#161B3A] dark:border-white/25">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {LEVELS.map((lv) => {
                const unlocked = saved.unlocked.includes(lv.id);
                const best = saved.best[lv.id] || 0;
                const st = saved.stars[lv.id] || 0;
                return (
                  <button
                    key={lv.id}
                    disabled={!unlocked || loading}
                    onClick={() => unlocked && !loading && startLevel(lv.id)}
                    className={`text-left rounded-2xl border-4 border-[#161B3A] dark:border-white/25 p-3.5 transition-transform ${
                      unlocked ? "shadow-[5px_5px_0_#059669] hover:-translate-x-0.5 hover:-translate-y-0.5 cursor-pointer" : "bg-gray-200 text-gray-400 cursor-not-allowed shadow-[5px_5px_0_#9CA3AF] dark:bg-slate-700/60 dark:text-[#1A4A38]"
                    }`}
                    style={unlocked ? { background: lv.color, color: ["#FBBF24", "#F59E0B", "#4ADE80", "#38BDF8"].includes(lv.color) ? "#161B3A" : "#fff" } : undefined}
                  >
                    <div className="flex items-start justify-between mb-1.5">
                      <span className="font-extrabold text-2xl leading-none">#{lv.id}</span>
                      {unlocked ? <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-black/15">{lv.topic}</span> : <Lock className="w-4 h-4" />}
                    </div>
                    <div className="font-extrabold text-sm leading-tight mb-0.5">{lv.name}</div>
                    <div className="text-[10px] font-semibold opacity-75 mb-1.5">{lv.count} soal • {lv.time} dtk</div>
                    {unlocked ? (
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3].map((i) => (
                          <Star key={i} className="w-4 h-4" fill={i <= st ? "currentColor" : "none"} style={{ opacity: i <= st ? 1 : 0.35 }} />
                        ))}
                        {best > 0 && <span className="text-[10px] font-extrabold ml-1.5 opacity-80">{best}</span>}
                      </div>
                    ) : (
                      <div className="text-[10px] font-bold">Selesaikan tingkat sebelumnya</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- PLAYING SCREEN ---------- */
  if (screen === "playing") {
    return (
      <div className="game-env game-env-benar fixed inset-0 z-[60] overflow-y-auto bg-gradient-to-b from-[#FFF6E0] to-[#FFE2C7] dark:from-[#071510] dark:to-[#0D2018] text-[#161B3A] dark:text-[#F1EDFF]">
        <style>{`@keyframes bs-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-8px)}40%{transform:translateX(8px)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}`}</style>
        <AnimatePresence>
          {flash && (
            <motion.div key={flash} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
              <div className={`w-28 h-28 rounded-full border-[6px] flex items-center justify-center backdrop-blur-sm ${flash === "ok" ? "border-emerald-400 text-emerald-300 bg-emerald-500/10" : "border-rose-400 text-rose-300 bg-rose-500/10"}`}>
                {flash === "ok" ? <Check className="w-16 h-16" strokeWidth={3} /> : <X className="w-16 h-16" strokeWidth={3} />}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <Burst trigger={burst} x={50} y={38} count={28} />
        <ComboFlash combo={combo} />

        <motion.div animate={controls} className="relative z-10 flex flex-col min-h-full max-w-md mx-auto px-5 pt-4 pb-6">
          {/* HUD */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/80 dark:bg-white/10 border-2 border-[#161B3A] dark:border-white/25">
              <Check className="w-4 h-4 text-emerald-500" />
              <span className="text-sm font-bold">{score}</span>
            </div>
            <AnimatePresence>
              {combo >= 2 && (
                <motion.div key={combo} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-500/20 text-orange-600 text-sm font-extrabold border border-orange-500/30">
                  <Flame className="w-4 h-4 fill-orange-500 text-orange-500" /> {combo}x
                </motion.div>
              )}
            </AnimatePresence>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/80 dark:bg-white/10 border-2 border-[#161B3A] dark:border-white/25">
              <Heart className="w-4 h-4 text-rose-500" fill="currentColor" />
              <span className="text-sm font-bold">{lives}</span>
            </div>
            <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border-2 ${timeLeft <= 10 ? "bg-rose-500/25 text-rose-700 dark:text-rose-300 border-rose-400" : "bg-white/80 dark:bg-white/10 border-[#161B3A] dark:border-white/25"}`}>
              <Timer className="w-4 h-4" />
              <span className="text-sm font-bold tabular-nums">{timeLeft}s</span>
            </div>
            <button onClick={() => { const on = toggleSound(); setSoundOn(on); }} className="w-9 h-9 rounded-xl bg-white/80 dark:bg-white/10 border-2 border-[#161B3A] dark:border-white/25 flex items-center justify-center text-[#161B3A] dark:text-[#F1EDFF]/70 active:scale-90 transition-all" aria-label={soundOn ? "Matikan suara" : "Nyalakan suara"}>
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>

          {/* Timer bar */}
          <div className="mb-5">
            <div className="h-2.5 rounded-full bg-white/60 border-2 border-[#161B3A] dark:border-white/25 overflow-hidden">
              <motion.div className={`h-full rounded-full ${timeLeft <= 10 ? "bg-rose-500" : "bg-gradient-to-r from-emerald-400 to-teal-500"}`} animate={{ width: `${timePct}%` }} transition={{ ease: "linear", duration: 1 }} />
            </div>
          </div>

          {/* Question */}
          <div className="flex-1 flex flex-col justify-center pb-6">
            <AnimatePresence mode="wait">
              <motion.div key={idx} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.18 }} className="rounded-3xl bg-white/[0.07] border border-white/10 p-6 text-center mb-6">
                <p className="text-xs font-bold uppercase tracking-wider text-[#161B3A] dark:text-[#F1EDFF]/60 mb-3">Soal {idx + 1} / {questions.length}</p>
                <h2 className="text-lg font-bold text-[#161B3A] dark:text-[#F1EDFF] leading-snug mb-5">{current?.soal}</h2>
                <div className="inline-block px-5 py-3 rounded-2xl bg-white/10 border border-white/15">
                  <span className="text-[11px] text-[#161B3A] dark:text-[#F1EDFF]/50 block mb-0.5">Jawabannya:</span>
                  <span className="text-xl font-extrabold text-[#161B3A] dark:text-[#F1EDFF]">{current?.opsi[candidateIdx]}</span>
                </div>
              </motion.div>
            </AnimatePresence>

            <div className="grid grid-cols-2 gap-3">
              <button onClick={() => answer(true)} className={`py-5 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-extrabold text-lg shadow-lg shadow-emerald-600/30 active:scale-95 transition-all flex flex-col items-center gap-1 border-4 border-[#161B3A] dark:border-white/25`}>
                <Check className="w-7 h-7" /> BENAR
              </button>
              <button onClick={() => answer(false)} className={`py-5 rounded-3xl bg-gradient-to-br from-rose-500 to-red-600 text-white font-extrabold text-lg shadow-lg shadow-rose-600/30 active:scale-95 transition-all flex flex-col items-center gap-1 border-4 border-[#161B3A] dark:border-white/25`}>
                <X className="w-7 h-7" /> SALAH
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <GameBackButton onClick={() => {
              if (transition.current) clearTimeout(transition.current);
              finished.current = true;
              stopBGM();
              setScreen("levels");
            }} label="Kembali ke Pilih Level" title="Kembali ke pilihan level" />
            <div className="hidden md:block text-xs font-semibold opacity-60">Tombol keyboard: ← Benar • → Salah</div>
            <div className="w-11" />
          </div>
        </motion.div>
      </div>
    );
  }

  /* ---------- RESULT SCREEN ---------- */
  if (screen === "result" && result) {
    return (
      <div className="game-env game-env-benar fixed inset-0 z-[60] overflow-y-auto bg-gradient-to-b from-[#FFF6E0] to-[#FFE2C7] dark:from-[#071510] dark:to-[#0D2018] text-[#161B3A] dark:text-[#F1EDFF]">
        <style>{`.bs-screen{animation:bs-fade .35s ease}`}</style>
        <Burst trigger={burst} x={50} y={38} count={28} />
        <div className="relative max-w-xl mx-auto px-4 py-5 min-h-full flex flex-col items-center justify-center text-center">
          <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 180 }} className={`w-24 h-24 rounded-[28px] bg-gradient-to-br ${result.gameOver ? "from-rose-400 to-red-600" : result.stars >= 2 ? "from-emerald-400 to-teal-600" : "from-amber-400 to-orange-600"} flex items-center justify-center shadow-2xl shadow-teal-500/40 mb-5`}>
            {result.gameOver ? <X className="w-12 h-12 text-white" /> : <Trophy className="w-12 h-12 text-white" />}
          </motion.div>
          <h1 className="text-2xl font-extrabold mb-1">
            {result.gameOver ? "Nyawa habis" : result.timeUp ? "Waktu habis" : result.accuracy === 100 ? "Semua benar!" : "Ronde selesai"}
          </h1>
          <p className="text-sm mb-5">
            {`${result.correct} jawaban benar dari ${result.correct + result.wrong} soal yang kamu coba.`}
          </p>

          <div className="flex justify-center gap-1.5 mb-4">
            {[1, 2, 3].map((i) => (
              <Star key={i} className={`w-12 h-12 ${i <= result.stars ? "bs-star" : ""}`} style={{ animationDelay: `${i * 0.15}s` }} fill={i <= result.stars ? "#FBBF24" : "none"} stroke={i <= result.stars ? "#F59E0B" : "#D1D5DB"} strokeWidth={2} />
            ))}
          </div>

          <div className="inline-block bg-[#161B3A] text-white rounded-2xl px-7 py-3 mb-4 shadow-[5px_5px_0_#FF6B6B]">
            <div className="text-[10px] font-extrabold uppercase tracking-wider opacity-70">Skor Akhir</div>
            <div className="font-extrabold text-4xl leading-none">{result.score}</div>
          </div>

          <div className="grid grid-cols-4 gap-2 max-w-sm mx-auto mb-6 text-center">
            <div className="bg-[#4ADE80] border-[3px] border-[#161B3A] dark:border-white/25 rounded-xl p-2 shadow-[2px_2px_0_#059669]">
              <div className="text-[9px] font-extrabold uppercase opacity-70">Benar</div>
              <div className="font-extrabold text-lg">{result.correct}</div>
            </div>
            <div className="bg-[#FBBF24] border-[3px] border-[#161B3A] dark:border-white/25 rounded-xl p-2 shadow-[2px_2px_0_#059669]">
              <div className="text-[9px] font-extrabold uppercase opacity-70">Salah</div>
              <div className="font-extrabold text-lg">{result.wrong}</div>
            </div>
            <div className="bg-[#FF6B6B] text-white border-[3px] border-[#161B3A] dark:border-white/25 rounded-xl p-2 shadow-[2px_2px_0_#059669]">
              <div className="text-[9px] font-extrabold uppercase">Akurasi</div>
              <div className="font-extrabold text-lg">{result.accuracy}%</div>
            </div>
            <div className="bg-white dark:bg-[#0E2820] border-[3px] border-[#161B3A] dark:border-white/25 rounded-xl p-2 shadow-[2px_2px_0_#059669]">
              <div className="text-[9px] font-extrabold uppercase opacity-70">Rentetan</div>
              <div className="font-extrabold text-lg">{result.maxCombo}</div>
            </div>
          </div>

          {reward && <p role="status" className="mb-4 flex items-center gap-2 text-sm font-semibold">
            <Sparkles size={16} aria-hidden />{reward}
          </p>}

          {mistakes.length > 0 && (
            <section className="mb-5 w-full min-w-0 rounded-2xl border border-bc-line bg-bc-surface p-4 text-left text-bc-text" aria-label="Pembahasan">
              <h2 className="font-bold">Coba pikirkan lagi</h2>
              <p className="mt-1 text-sm text-bc-text-2">Ingat jawabanmu, lalu buka pembahasannya.</p>
              {mistakes.map(({ question, shown }, index) => (
                <details key={index} className="mt-3 border-t border-bc-line text-sm leading-relaxed [overflow-wrap:anywhere]">
                  <summary className="cursor-pointer py-3 font-semibold">{index + 1}. {question.soal}</summary>
                  <p>Saat bermain, pilihan <strong>“{question.opsi[shown]}”</strong> {shown === question.jawaban ? "benar." : "keliru."}</p>
                  {shown !== question.jawaban && <p className="mt-1">Jawaban yang tepat adalah <strong>“{question.opsi[question.jawaban]}”</strong>.</p>}
                  {question.penjelasan && <p className="mt-2 text-bc-text-2">{question.penjelasan}</p>}
                </details>
              ))}
            </section>
          )}

          <div className="w-full max-w-xs flex flex-col gap-2.5">
            <button onClick={() => startLevel(levelId)} className={`${btnBase} w-full py-3.5 bg-gradient-to-r from-emerald-400 to-teal-600 text-white font-bold shadow-lg shadow-teal-600/30`}>
              <RotateCcw className="w-4 h-4" /> Ulangi tingkat
            </button>
            {!result.gameOver && result.stars > 0 && levelId < LEVELS.length && (
              <button onClick={() => startLevel(levelId + 1)} className={`${btnBase} w-full py-3.5 bg-[#FF6B6B] text-white font-bold`}>
                Tingkat berikutnya <ChevronRight className="w-4 h-4" />
              </button>
            )}
            <button onClick={() => setScreen("levels")} className={`${btnBase} w-full py-3.5 bg-[#FBBF24] font-bold`}>
              Pilih Tingkat
            </button>
            <GameBackButton href={backHref} label={backLabel} title={backLabel} />
          </div>
        </div>
      </div>
    );
  }

  /* Fallback / Loading */
  return (
    <div className="game-env game-env-benar fixed inset-0 z-[60] flex items-center justify-center bg-gradient-to-b from-[#FFF6E0] to-[#FFE2C7] dark:from-[#071510] dark:to-[#0D2018] text-[#161B3A] dark:text-[#F1EDFF]">
      <Loader2 className="w-10 h-10 animate-spin text-[#161B3A] dark:text-[#F1EDFF]" />
    </div>
  );
}
