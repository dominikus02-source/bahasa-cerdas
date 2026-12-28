"use client";

import { useRef, useState, type ReactNode } from "react";
import { Play } from "lucide-react";

const introSource = "/brand/dunia-aksi/pengenalan-v5-cinematic.mp4";
const previousIntroSource = "/brand/dunia-aksi/pengenalan-v4.mp4";

export default function LandingIntroVideo({ className, children }: {
  className: string;
  children?: ReactNode;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);

  function playIntro() {
    const player = videoRef.current;
    if (!player) return;

    setStarted(true);
    setFailed(false);
    // Keep the source entirely absent until a deliberate Play press. Invoke
    // play within the gesture so mobile browsers can start with sound.
    player.src = introSource;
    void player.play().catch(() => {
      // Native controls stay available if the browser requires another press.
    });
    requestAnimationFrame(() => player.focus({ preventScroll: true }));
  }

  return (
    <details
      id="video-pengenalan"
      className={`${className} scroll-mt-24`}
      onToggle={(event) => {
        if (event.target === event.currentTarget && !event.currentTarget.open) {
          videoRef.current?.pause();
        }
      }}
    >
      <summary>Video pengenalan BahasaCerdas</summary>
      <div className="relative mt-2 aspect-video overflow-hidden rounded-2xl border border-bc-line bg-bc-surface-2">
        <video
          ref={videoRef}
          controls={started}
          playsInline
          preload="none"
          tabIndex={started ? 0 : -1}
          aria-label="Video pengenalan BahasaCerdas"
          className={`${started ? "block" : "hidden"} absolute inset-0 h-full w-full object-contain`}
          onError={() => setFailed(true)}
        />
        {!started && (
          <button
            type="button"
            onClick={playIntro}
            aria-label="Putar video pengenalan BahasaCerdas, 27 detik"
            className="group absolute inset-0 grid h-full w-full place-items-center focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-bc-accent"
          >
            <img
              src="/brand/dunia-aksi/hero-tarikan-kata-480.webp"
              alt=""
              width={480}
              height={320}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <span className="absolute inset-0 bg-black/25" aria-hidden="true" />
            <span className="relative inline-flex items-center gap-2 rounded-full bg-bc-brand px-5 py-3 text-sm font-bold text-bc-on-brand shadow-lg motion-safe:transition-transform motion-safe:group-active:scale-95">
              <Play size={18} fill="currentColor" aria-hidden="true" />
              Putar · 27 detik
            </span>
          </button>
        )}
      </div>
      {failed && (
        <p className="mt-2" role="status">
          Video belum bisa diputar.{" "}
          <button type="button" className="font-bold text-bc-accent" onClick={playIntro}>Coba lagi</button>
          {" atau "}
          <a href={introSource} className="font-bold text-bc-accent">buka file video</a>.{" "}
          <a href={previousIntroSource} className="font-bold text-bc-accent">Putar versi sebelumnya</a>.
        </p>
      )}
      {children}
    </details>
  );
}
