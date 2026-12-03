"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { ChevronRight, ExternalLink, Gamepad2, Play } from "lucide-react";

/**
 * Banner slide bergantian (karousel ringan) untuk banner gambar.
 *
 * Semua slide dirender dalam satu sel grid yang sama (col-start-1 row-start-1)
 * sehingga kontainer setinggi slide tertinggi — tidak ada lompatan layout saat
 * ganti banner dan gambar tidak di-crop (memakai `object-contain`).
 *
 * - Autoplay 5 detik, jeda saat hover/fokus, geser (swipe) di layar sentuh.
 * - Titik navigasi di bawah, tanpa menutupi gambar atau tombol aksi.
 * - Bila salah satu gambar gagal dimuat, slide itu menampilkan kartu fallback
 *   bertuliskan judul gim (bukan kotak kosong/404).
 */

export interface BannerSlide {
  src: string;
  alt: string;
  href: string;
  ctaLabel?: string;
  external?: boolean;
  /** Judul cadangan bila gambar gagal dimuat. */
  fallbackTitle: string;
  fallbackDesc?: string;
}

const AUTOPLAY_MS = 5000;

export default function BannerSlideshow({
  slides,
  className = "",
}: {
  slides: BannerSlide[];
  className?: string;
}) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  const [broken, setBroken] = useState<Record<number, boolean>>({});
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const swipeTime = useRef(-Infinity);

  const next = useCallback(() => setIndex((i) => (i + 1) % slides.length), [slides.length]);
  const prev = useCallback(() => setIndex((i) => (i - 1 + slides.length) % slides.length), [slides.length]);

  useEffect(() => {
    if (paused || slides.length < 2) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      setIndex((i) => (i + 1) % slides.length);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(id);
  }, [paused, slides.length]);

  if (slides.length === 0) return null;

  return (
    <div
      className={`group relative w-full touch-pan-y overflow-hidden rounded-bc-tile ${className}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}
      onTouchStart={(e) => {
        const touch = e.touches[0];
        touchStart.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
      }}
      onTouchCancel={() => { touchStart.current = null; }}
      onTouchEnd={(e) => {
        const start = touchStart.current;
        touchStart.current = null;
        if (!start || slides.length < 2) return;
        const dx = e.changedTouches[0].clientX - start.x;
        const dy = e.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
          swipeTime.current = performance.now();
          (dx < 0 ? next() : prev());
        }
      }}
      onClickCapture={(e) => {
        if (e.detail > 0 && performance.now() - swipeTime.current < 350) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          e.currentTarget.focus();
        }
        if (e.key === "ArrowLeft") prev();
        if (e.key === "ArrowRight") next();
      }}
      role="region"
      aria-roledescription="karousel"
      aria-label="Banner gim"
      aria-live={paused ? "polite" : "off"}
      tabIndex={0}
    >
      <div className="grid">
        {slides.map((s, i) => {
          const SlideLink = s.external ? "a" : Link;
          const ActionIcon = s.external ? ExternalLink : Play;
          return (
            <SlideLink
              key={`${s.href}-${i}`}
              href={s.href}
              target={s.external ? "_blank" : undefined}
              rel={s.external ? "noopener noreferrer" : undefined}
              aria-label={s.ctaLabel ? `${s.ctaLabel}${s.external ? " (terbuka di tab baru)" : ""}` : s.alt}
              tabIndex={i === index ? 0 : -1}
              aria-hidden={i !== index}
              className={`col-start-1 row-start-1 block relative w-full rounded-bc-tile bg-bc-surface-2 motion-safe:transition-opacity motion-safe:duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-bc-focus ${
                i === index ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
            >
              {!broken[i] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={s.src}
                  alt={s.alt}
                  className="block aspect-[3/2] w-full object-contain"
                  loading="lazy"
                  onError={() => setBroken((b) => ({ ...b, [i]: true }))}
                />
              ) : (
                <div
                  className="flex aspect-[3/2] w-full items-center gap-3 bg-bc-surface p-5 text-bc-text"
                >
                  <div className="w-11 h-11 rounded-xl bg-bc-violet-soft flex items-center justify-center shrink-0">
                    <Gamepad2 size={22} className="text-bc-text" aria-hidden="true" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-extrabold text-bc-text">{s.fallbackTitle}</p>
                    <p className="text-[11px] text-bc-text-2 mt-0.5">
                      {s.fallbackDesc || "Main sekarang dan tambah XP!"}
                    </p>
                  </div>
                  {!s.ctaLabel && (
                    <span className="flex shrink-0 items-center gap-1 text-xs font-bold">
                      Main <ChevronRight size={14} aria-hidden="true" />
                    </span>
                  )}
                </div>
              )}
              {s.ctaLabel && (
                <span className="block p-3">
                  <span className={buttonClass({ variant: "primary", block: true })}>
                    {s.ctaLabel} <ActionIcon size={16} aria-hidden="true" />
                  </span>
                </span>
              )}
            </SlideLink>
          );
        })}
      </div>

      {slides.length > 1 && (
        <div className="relative flex justify-center bg-bc-surface">
          {slides.map((s, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Tampilkan ${s.fallbackTitle}`}
              aria-current={i === index ? "true" : undefined}
              className="grid h-11 w-11 place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-bc-focus"
            >
              <span aria-hidden="true" className={`h-1.5 rounded-full ${i === index ? "w-5 bg-bc-accent-strong" : "w-1.5 bg-bc-text-3"}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
