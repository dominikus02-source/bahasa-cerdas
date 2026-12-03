"use client";

import { useState } from "react";
import Link from "next/link";
import { Modal } from "@/components/ui/modal";
import { buttonClass } from "@/components/ui/button";

const STEPS = [
  "Hubungkan akun Roblox kamu di BahasaCerdas.",
  "Masuk ke Kota Aksara lewat tombol di BahasaCerdas.",
  "XP dan progres dari game otomatis masuk ke akun BahasaCerdas.",
];

type Props = {
  /** Lolos gerbang usia (konfirmasi batas, atau gerbang dimatikan). */
  allowed: boolean;
  /** Hanya untuk tangkapan layar fixture. */
  initialOpen?: boolean;
};

export default function RobloxPromoBanner({ allowed, initialOpen = false }: Props) {
  const [open, setOpen] = useState(initialOpen);
  const cta = allowed ? "Main sekarang" : "Segera untuk semua umur";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label="Kota Aksara di Roblox. Cara main BahasaCerdas di Roblox."
        className="relative flex aspect-[3/2] w-full flex-col justify-between overflow-hidden rounded-[20px] bg-bc-murid p-4 text-left text-white sm:p-5"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-9 items-center overflow-hidden rounded-bc-sm bg-white px-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/bc2026-logo-light.png"
              alt=""
              className="h-7 w-auto max-w-[9.5rem] object-cover object-left"
            />
          </span>
          <span className="text-lg font-black leading-none" aria-hidden="true">x</span>
          <span className="inline-flex h-9 items-center rounded-bc-sm bg-white px-3 text-sm font-black tracking-tight text-bc-text">
            Roblox
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-lg font-extrabold leading-tight sm:text-2xl">Kota Aksara di Roblox</p>
          <p className="mt-1 line-clamp-2 text-xs leading-snug sm:text-sm">
            Main dengan akunmu. XP masuk ke BahasaCerdas.
          </p>
        </div>
        <span
          className={`inline-flex min-h-11 w-fit items-center rounded-bc-ctl px-4 text-xs font-extrabold ${
            allowed ? "bg-white text-bc-text" : "bg-white/40 text-white"
          }`}
        >
          {cta}
        </span>
      </button>

      <Modal
        variant="bc"
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Cara main BahasaCerdas di Roblox"
        description="Tiga langkah, lalu kamu bermain di Kota Aksara."
        actions={
          allowed ? (
            <Link href="/arena/game/roblox" className={buttonClass({ variant: "primary", block: true })}>
              Main sekarang
            </Link>
          ) : (
            <button type="button" disabled className={buttonClass({ variant: "secondary", block: true })}>
              Segera untuk semua umur
            </button>
          )
        }
      >
        <ol className="space-y-3 text-sm leading-relaxed text-bc-text">
          {STEPS.map((step, index) => (
            <li key={step} className="flex gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-bc-violet-soft text-xs font-extrabold text-bc-violet">
                {index + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm font-extrabold text-bc-text">Game ini hanya bisa diakses lewat BahasaCerdas.</p>
        <p className="mt-2 text-sm leading-relaxed text-bc-text-2">
          Kamu bermain dengan akun Roblox-mu sendiri. BahasaCerdas tidak pernah meminta kata sandi Roblox.
        </p>
      </Modal>
    </>
  );
}
