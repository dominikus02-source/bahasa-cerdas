"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Headphones, Mic } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface IntroSection {
  name: string;
  seksi?: string;
  count: number;
}

export interface SimulationIntro {
  title: string;
  type: string;
  duration: number;
  questionCount: number;
  sections: IntroSection[];
  hasListening: boolean;
  hasSpeaking: boolean;
  alreadyDone: boolean;
  waktuHabis?: boolean;
}

interface Props {
  intro: SimulationIntro;
  starting: boolean;
  onStart: (device: { speaker: boolean; mic: boolean }) => void;
  onExit: () => void;
  onLihatHasil?: () => void;
}

function tingkat(type: string): string {
  const t = type.toUpperCase();
  if (t.includes("UTBK")) return "UTBK";
  if (t.includes("GURU")) return "Guru";
  if (t.includes("SMA")) return "SMA";
  if (t.includes("SMP")) return "SMP";
  if (t.includes("SD")) return "SD";
  return t.includes("UKBI") ? "UKBI" : "TKA";
}

function namaTes(type: string): string {
  return type.toUpperCase().includes("UKBI") ? "UKBI" : "TKA";
}

export default function SimulationStart({ intro, starting, onStart, onExit, onLihatHasil }: Props) {
  const [siap, setSiap] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [nada, setNada] = useState(false);
  const [catatan, setCatatan] = useState("");
  const oscRef = useRef<OscillatorNode | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    return () => {
      oscRef.current?.stop();
      void ctxRef.current?.close();
    };
  }, []);

  const putarNada = async () => {
    setCatatan("");
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      ctxRef.current = ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.25;
      osc.frequency.value = 440;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      oscRef.current = osc;
      setNada(true);
      window.setTimeout(() => {
        osc.stop();
        oscRef.current = null;
        setNada(false);
      }, 1200);
    } catch {
      setCatatan("Nada uji tidak bisa diputar. Periksa pengeras suara, lalu coba lagi.");
    }
  };

  const ujiMikrofon = async () => {
    setCatatan("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setMicOn(true);
    } catch {
      setCatatan("Mikrofon belum diizinkan. Soal berbicara nanti tidak bisa direkam.");
      setMicOn(false);
    }
  };

  return (
    <div className="min-h-screen bg-bc-bg text-bc-text">
      <div className="mx-auto max-w-lg px-4 py-6">
        <button type="button" onClick={onExit} className="mb-4 inline-flex min-h-11 items-center gap-1 text-bc-small text-bc-text-2">
          <ArrowLeft className="h-4 w-4" />
          Kembali
        </button>

        <p className="text-bc-eyebrow uppercase tracking-wide text-bc-text-3">{namaTes(intro.type)} · {tingkat(intro.type)}</p>
        <h1 className="mt-1 text-bc-h2 font-bold">{intro.title}</h1>
        <p className="mt-2 text-bc-body text-bc-text-2">
          {intro.questionCount} soal · {intro.duration} menit
        </p>

        {intro.sections.length > 0 && (
          <ul className="mt-4 space-y-2">
            {intro.sections.filter((section) => section.count > 0).map((section) => (
              <li key={`${section.name}-${section.seksi}`} className="flex items-center justify-between rounded-bc-sm border border-bc-line bg-bc-surface px-3 py-2 text-bc-small">
                <span>{section.name}</span>
                <span className="text-bc-text-3">{section.count} soal</span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 space-y-2 rounded-bc-card border border-bc-line bg-bc-surface p-4 text-bc-small text-bc-text-2">
          <p>Waktu tidak bisa dijeda. Saat waktu habis, jawaban terkirim sendiri.</p>
          {intro.waktuHabis && (
            <p>Waktu percobaan sebelumnya sudah habis. Mulai membuka soal baru dengan waktu penuh.</p>
          )}
          <p>Sebelum kamu menekan Mulai, memuat ulang halaman tidak memulai waktu.</p>
          <p>Sesudah Mulai, waktu tetap berjalan meski kamu keluar atau memuat ulang. Jawaban yang sudah tersimpan ikut kembali.</p>
          {intro.hasListening && <p>Setiap audio mendengarkan hanya diputar satu kali.</p>}
          {intro.hasSpeaking && <p>Bagian berbicara membutuhkan mikrofon.</p>}
        </div>

        {intro.hasListening && (
          <div className="mt-4 rounded-bc-card border border-bc-line bg-bc-surface p-4">
            <div className="mb-2 flex items-center gap-2 text-bc-small font-semibold">
              <Headphones className="h-4 w-4" />
              Cek pengeras suara
            </div>
            <Button type="button" variant="secondary" onClick={putarNada} disabled={nada}>
              {nada ? "Memutar nada..." : "Putar nada uji"}
            </Button>
            <label className="mt-3 flex items-start gap-2 text-bc-small">
              <input type="checkbox" className="mt-1" checked={speakerOn} onChange={(e) => setSpeakerOn(e.target.checked)} />
              Saya mendengar nada uji
            </label>
          </div>
        )}

        {intro.hasSpeaking && (
          <div className="mt-4 rounded-bc-card border border-bc-line bg-bc-surface p-4">
            <div className="mb-2 flex items-center gap-2 text-bc-small font-semibold">
              <Mic className="h-4 w-4" />
              Cek mikrofon
            </div>
            <Button type="button" variant="secondary" onClick={ujiMikrofon}>
              {micOn ? "Mikrofon siap" : "Uji mikrofon"}
            </Button>
          </div>
        )}

        {catatan && <p className="mt-3 text-bc-small text-bc-danger">{catatan}</p>}

        {intro.alreadyDone && onLihatHasil && (
          <Button type="button" variant="secondary" block className="mt-4" onClick={onLihatHasil}>
            Lihat hasil sebelumnya
          </Button>
        )}

        <label className="mt-4 flex items-start gap-2 text-bc-small">
          <input type="checkbox" className="mt-1" checked={siap} onChange={(e) => setSiap(e.target.checked)} />
          Saya sudah membaca petunjuk dan siap memulai
        </label>

        <Button
          type="button"
          variant="primary"
          block
          className="mt-4"
          disabled={!siap || starting}
          loading={starting}
          onClick={() => onStart({ speaker: !intro.hasListening || speakerOn, mic: !intro.hasSpeaking || micOn })}
        >
          {intro.alreadyDone ? "Mulai lagi" : "Mulai"}
        </Button>
      </div>
    </div>
  );
}
