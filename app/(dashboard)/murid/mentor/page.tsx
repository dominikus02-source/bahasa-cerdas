"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, Lightbulb, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { lessonPath, mentorPractice } from "@/lib/mentor-practice";
import type { LearningGuidance } from "@/lib/learning-guidance";
import { validFocus } from "@/lib/learning-focus";

type MentorResult = {
  practiceSkill?: string | null;
  headline: string;
  diagnosis: string;
  reason: string;
  action: string;
  doNow: string;
  makeThis: string;
  ctaLabel?: string | null;
  ctaHref?: string | null;
  encouragement: string;
};


type Access = "loading" | "free" | "ready" | "error";

function Practice({ skill }: { skill?: string | null }) {
  const { title, question, hint, check, transfer } = mentorPractice(skill);
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <Card as="section" variant="tint" className="min-w-0 self-start space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <BookOpen size={20} aria-hidden /> Latihan singkat
        </h2>
        <Badge tone="aud">{title}</Badge>
      </div>
      <p className="leading-relaxed">{question}</p>
      <details>
        <summary className="cursor-pointer py-3 font-semibold">Beri aku petunjuk</summary>
        <p className="pb-2 text-bc-text-2">{hint}</p>
      </details>
      <details>
        <summary className="cursor-pointer py-3 font-semibold">Periksa jawabanku sendiri</summary>
        <p className="pb-2 text-bc-text-2">{check}</p>
      </details>
      <div className="space-y-3 border-t border-bc-line pt-4">
        <h3 className="font-bold">Coba contoh lain</h3>
        <p>{transfer.prompt}</p>
        {transfer.options.map((option, index) => (
          <Button key={option} type="button" variant={picked === index ? "soft" : "secondary"}
            block className="!h-auto min-h-11 !justify-start !whitespace-normal py-3 text-left"
            aria-pressed={picked === index} onClick={() => setPicked(index)}>{option}</Button>
        ))}
        {picked !== null && <div role="status" className="rounded-bc-sm bg-bc-surface p-3">
          <p className="font-semibold">{picked === transfer.answer ? "Tepat!" : "Coba periksa lagi."}</p>
          <p className="mt-1 text-sm">{transfer.reason}</p>
        </div>}
        <p className="text-xs text-bc-text-2">Latihan mandiri ini tidak dicatat sebagai nilai dan tidak memakai kuota AI.</p>
      </div>
    </Card>
  );
}

export default function MentorPage() {
  const [access, setAccess] = useState<Access>("loading");
  const [attempt, setAttempt] = useState(0);
  const [guidance, setGuidance] = useState<LearningGuidance | null>(null);
  const [guidanceFailed, setGuidanceFailed] = useState(false);
  const [guidanceAttempt, setGuidanceAttempt] = useState(0);
  const [result, setResult] = useState<MentorResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [exhausted, setExhausted] = useState(false);
  const active = useRef<AbortController | null>(null);

  useEffect(() => {
    const status = new AbortController();
    const timer = setTimeout(() => status.abort(), 15000);
    let mounted = true;
    async function loadAccess() {
      try {
        const response = await fetch("/api/player/premium/status", { signal: status.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (typeof data?.plan !== "string") throw new Error();
        if (mounted) setAccess(["PRO", "FOUNDER", "MURID_PREMIUM"].includes(data.plan) ? "ready" : "free");
      } catch {
        if (mounted) setAccess("error");
      } finally {
        clearTimeout(timer);
      }
    }
    void loadAccess();
    return () => {
      mounted = false;
      clearTimeout(timer);
      status.abort();
      active.current?.abort();
    };
  }, [attempt]);

  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 15000);
    let active = true;
    void fetch("/api/player/mentor", { signal: abort.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error();
        const { data } = await response.json();
        if (!["START", "PRACTICE", "REVIEW", "EXTEND"].includes(data?.kind)
            || typeof data.title !== "string" || typeof data.explanation !== "string" || typeof data.action !== "string"
            || (data.kind !== "START" && !validFocus(data.skill))) throw new Error();
        if (active) setGuidance(data);
      }).catch(() => { if (active) setGuidanceFailed(true); })
      .finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); abort.abort(); };
  }, [guidanceAttempt]);

  async function askMentor() {
    if (active.current || exhausted || access !== "ready") return;
    const request = new AbortController();
    active.current = request;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/player/mentor", {
        method: "POST", signal: request.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "analyze" }),
      });
      const payload = await response.json();
      if (request.signal.aborted) return;
      if (!response.ok) {
        const limited = payload?.code === "QUOTA_EXCEEDED";
        setExhausted(limited);
        setError(limited ? "Kuota analisis hari ini habis. Coba lagi besok atau lanjutkan latihan mandiri."
          : "NARA belum bisa membuat rencana. Coba lagi sebentar.");
        return;
      }
      if (!["headline", "diagnosis", "doNow", "makeThis", "reason"].every(key =>
        typeof payload?.data?.[key] === "string" && payload.data[key].trim())) throw new Error();
      setResult(payload.data);
    } catch {
      if (!request.signal.aborted) setError("Rencana belum bisa dimuat. Periksa koneksimu dan coba lagi.");
    } finally {
      active.current = null;
      if (!request.signal.aborted) setLoading(false);
    }
  }

  const target = lessonPath(result?.ctaHref);
  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-20 text-bc-text [overflow-wrap:anywhere]">
      <Card as="section" variant="surface" accent className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-bc-aud">
          <Sparkles aria-hidden size={18} /> NARA Mentor
        </div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Rencana belajarku</h1>
        <p className="max-w-prose text-bc-text-2">Temukan satu kemampuan yang perlu kamu latih dari hasil belajarmu. Coba latihan singkatnya, lalu periksa jawabanmu.</p>
        {access === "loading" && <p role="status">Memeriksa akses…</p>}
        {access === "error" && <>
          <p role="alert">Status paket belum bisa dimuat.</p>
          <Button variant="secondary" onClick={() => { setAccess("loading"); setAttempt(n => n + 1); }}>Coba lagi</Button>
        </>}
        {access === "free" && <div className="flex flex-wrap items-center gap-2">
          <Link href="/murid/premium" className={buttonClass({ variant: "secondary" })}>Lihat paket Premium <ArrowRight size={16} aria-hidden /></Link>
          <span className="text-sm text-bc-text-2">Analisis mendalam dengan AI tersedia untuk Premium.</span>
        </div>}
        {access === "ready" && <div className="flex flex-wrap items-center gap-3">
          <Button variant={result ? "secondary" : "accent"} loading={loading} disabled={exhausted} onClick={askMentor}>
            {loading ? "Menyusun rencana…" : result ? "Perbarui rencana" : "Buat rencana"}
          </Button>
          <span className="text-sm text-bc-text-2">Setiap permintaan memakai kuota analisis harian.</span>
        </div>}
        {error && <p role="alert" className="text-bc-text">{error}</p>}
      </Card>
      <Card as="section" variant="surface" className="space-y-3">
        <h2 className="text-lg font-bold">Langkah berikutnya</h2>
        {guidance ? <div aria-live="polite" className="space-y-2">
          <h3 className="font-semibold">{guidance.title}</h3>
          <p className="text-sm leading-relaxed text-bc-text-2">{guidance.explanation}</p>
          <p className="text-sm">{guidance.action}</p>
          <p className="text-xs text-bc-text-2">Saran latihan otomatis dari jawaban yang dinilai. Tidak menggunakan kuota AI.</p>
          <Link href="/arena/jalur-cerdas" className={buttonClass({ variant: "secondary" })}>Mulai di Jalur Cerdas</Link>
        </div> : guidanceFailed ? <>
          <p role="alert">Saran latihan belum tersedia. Kamu tetap bisa berlatih.</p>
          <Button variant="secondary" onClick={() => { setGuidanceFailed(false); setGuidanceAttempt(n => n + 1); }}>Muat ulang saran</Button>
        </> : <p role="status" className="text-sm text-bc-text-2">Memuat saran latihan…</p>}
      </Card>
      <div className="grid min-w-0 gap-5 lg:grid-cols-[1.2fr_1fr]">
        {result && <Card variant="surface" as="section" className="min-w-0 space-y-4" aria-live="polite">
          <h2 className="text-xl font-bold">{result.headline}</h2>
          <p>{result.diagnosis}</p>
          <details>
            <summary className="cursor-pointer py-3 font-semibold">Mengapa ini dipilih?</summary>
            <p className="text-bc-text-2">{result.reason}</p>
          </details>
          <ol className="list-decimal space-y-4 pl-5 marker:font-bold">
            <li><h3 className="font-bold">Coba sekarang</h3><p>{result.doNow}</p></li>
            <li><h3 className="font-bold">Hasil yang kamu buat</h3><p>{result.makeThis}</p></li>
          </ol>
          <Link href={target} className={buttonClass({ variant: "accent", className: "max-w-full !h-auto min-h-11 !whitespace-normal py-2" })}>
            {target === result.ctaHref && result.ctaLabel || "Buka Jalur Cerdas"} <ArrowRight size={16} aria-hidden />
          </Link>
          <p className="text-sm text-bc-text-2">{result.encouragement}</p>
        </Card>}
        <Practice key={result?.practiceSkill ?? guidance?.skill ?? "default"} skill={result?.practiceSkill ?? guidance?.skill} />
        {!result && <Card as="section" variant="flat" className="space-y-3 self-start">
          <h2 className="flex items-center gap-2 text-lg font-bold"><Lightbulb aria-hidden size={20} /> Belajar bersama NARA</h2>
          <p className="text-bc-text-2">Masih ragu dengan jawabanmu? Ceritakan langkah yang sudah kamu coba dan minta satu petunjuk.</p>
          <Link href={validFocus(guidance?.skill) ? `/arena/ai?fokus=${guidance?.skill}` : "/arena/ai"} className={buttonClass({ variant: "secondary" })}>Tanya NARA</Link>
        </Card>}
      </div>
    </div>
  );
}
