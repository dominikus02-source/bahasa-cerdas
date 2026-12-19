"use client"

import { useId } from "react"

/**
 * Gambar Level 1. Foto webp dipakai bila cocok.
 * Sisanya ilustrasi buku anak: bentuk utuh, bayangan, dan detail yang dikenali.
 */
export function PraBacaGambar({
  nama,
  className = "h-24 w-24",
}: {
  nama: string
  className?: string
}) {
  const uid = useId().replace(/:/g, "")

  if (nama === "ibu" || nama === "ibu-baca") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src="/junior/karakter/hazel_reading.webp" alt="" className={`${className} object-contain`} />
    )
  }

  if (nama.startsWith("jumlah-")) {
    const n = Math.min(20, Number(nama.slice("jumlah-".length)) || 0)
    return (
      <svg viewBox="0 0 120 120" className={className} aria-hidden>
        <Deret n={n} uid={uid} />
      </svg>
    )
  }

  if (nama.startsWith("/")) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={nama} alt="" className={`${className} object-contain`} />
    )
  }

  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      {gambar(nama, uid)}
    </svg>
  )
}

function gambar(nama: string, uid: string) {
  switch (nama) {
    case "bola":
    case "bola-merah":
      return <Bola uid={uid} />
    case "buku":
    case "buku-biru":
      return <Buku uid={uid} />
    case "mata":
      return <Mata />
    case "susu":
      return <Susu uid={uid} />
    case "kaki":
      return <Kaki />
    case "apel":
    case "dua-apel":
      return nama === "dua-apel" ? (
        <>
          <Apel cx={42} cy={64} uid={`${uid}a`} />
          <Apel cx={78} cy={70} uid={`${uid}b`} />
        </>
      ) : (
        <Apel cx={60} cy={66} uid={uid} besar />
      )
    case "bintang":
    case "tiga-bintang":
      return nama === "tiga-bintang" ? (
        <>
          <Bintang cx={34} cy={68} uid={`${uid}a`} />
          <Bintang cx={60} cy={42} uid={`${uid}b`} besar />
          <Bintang cx={86} cy={68} uid={`${uid}c`} />
        </>
      ) : (
        <Bintang cx={60} cy={60} uid={uid} besar />
      )
    case "kucing-tidur":
      return <KucingTidur uid={uid} />
    case "ikan":
      return <Ikan uid={uid} />
    case "ular":
      return <Ular uid={uid} />
    case "orang":
      return <Orang uid={uid} />
    case "topi":
      return <Topi uid={uid} />
    case "kosong":
      return <Kosong />
    default:
      return <Bintang cx={60} cy={60} uid={uid} besar />
  }
}

function Gradien({ id, dari, ke }: { id: string; dari: string; ke: string }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stopColor={`var(${dari})`} />
      <stop offset="100%" stopColor={`var(${ke})`} />
    </linearGradient>
  )
}

function Bola({ uid }: { uid: string }) {
  return (
    <>
      <defs>
        <Gradien id={`${uid}-bola`} dari="--clr-danger" ke="--clr-warning-strong" />
      </defs>
      <ellipse cx="60" cy="104" rx="28" ry="6" className="fill-bc-text opacity-10" />
      <circle cx="60" cy="60" r="38" fill={`url(#${uid}-bola)`} />
      <path d="M28 42c14 10 22 10 32 0s18-10 32 0M60 22c4 16 4 28 0 44M32 78c12-8 22-8 36 0" className="stroke-bc-surface" strokeWidth="3" fill="none" />
      <path d="M60 22c-8 12-8 24 0 38 8-14 8-26 0-38z" className="fill-bc-surface opacity-25" />
      <ellipse cx="46" cy="44" rx="10" ry="6" className="fill-bc-surface opacity-70" />
    </>
  )
}

function Buku({ uid }: { uid: string }) {
  return (
    <>
      <defs>
        <Gradien id={`${uid}-buku`} dari="--clr-info" ke="--clr-violet" />
      </defs>
      <ellipse cx="60" cy="104" rx="34" ry="6" className="fill-bc-text opacity-10" />
      <path d="M18 28h36c8 0 14 4 16 12v58c-4-6-10-8-16-8H18V28z" fill={`url(#${uid}-buku)`} />
      <path d="M102 28H66c-8 0-14 4-16 12v58c4-6 10-8 16-8h36V28z" fill={`url(#${uid}-buku)`} />
      <path d="M28 42h18M28 54h22M74 42h18M74 54h16" className="stroke-bc-surface" strokeWidth="3" />
      <path d="M58 34v62" className="stroke-bc-text" strokeWidth="3" />
      <path d="M60 40l12 4-12 5z" className="fill-bc-warning" />
      <circle cx="86" cy="72" r="8" className="fill-bc-warning" />
    </>
  )
}

function Mata() {
  return (
    <>
      <ellipse cx="40" cy="62" rx="22" ry="16" className="fill-bc-surface stroke-bc-text" strokeWidth="3" />
      <ellipse cx="80" cy="62" rx="22" ry="16" className="fill-bc-surface stroke-bc-text" strokeWidth="3" />
      <circle cx="40" cy="62" r="8" className="fill-bc-info" />
      <circle cx="80" cy="62" r="8" className="fill-bc-info" />
      <circle cx="37" cy="59" r="2.5" className="fill-bc-surface" />
      <circle cx="77" cy="59" r="2.5" className="fill-bc-surface" />
      <path d="M22 48c8-8 18-8 28 0M70 48c8-8 18-8 28 0" className="stroke-bc-text" strokeWidth="3" fill="none" />
    </>
  )
}

function Susu({ uid }: { uid: string }) {
  return (
    <>
      <defs>
        <Gradien id={`${uid}-susu`} dari="--clr-surface" ke="--clr-info-soft" />
      </defs>
      <ellipse cx="60" cy="106" rx="24" ry="5" className="fill-bc-text opacity-10" />
      <path d="M38 30h28l10 16v42a12 12 0 0 1-12 12H44a12 12 0 0 1-12-12V46l6-16z" fill={`url(#${uid}-susu)`} className="stroke-bc-info" strokeWidth="3" />
      <path d="M42 30c4-10 14-12 20-4" className="stroke-bc-text" strokeWidth="3" fill="none" />
      <rect x="42" y="58" width="32" height="18" rx="4" className="fill-bc-info" />
      <path d="M48 67h20" className="stroke-bc-surface" strokeWidth="3" />
      <ellipse cx="50" cy="46" rx="6" ry="3" className="fill-bc-surface opacity-80" />
    </>
  )
}

function Kaki() {
  return (
    <>
      <ellipse cx="58" cy="104" rx="30" ry="5" className="fill-bc-text opacity-10" />
      <path d="M28 48c10-16 28-16 38 0l10 14c6 10 2 22-8 26-12 4-26-2-30-12l-4-10c-4-6-10-10-6-18z" className="fill-bc-warning" />
      <path d="M40 72h10M50 76h8M60 76h8" className="stroke-bc-text" strokeWidth="2.5" />
      <path d="M78 40c10 4 16 14 12 26" className="stroke-bc-warning-strong" strokeWidth="4" fill="none" />
      <ellipse cx="48" cy="56" rx="8" ry="4" className="fill-bc-surface opacity-40" />
    </>
  )
}

function Apel({ cx, cy, uid, besar = false }: { cx: number; cy: number; uid: string; besar?: boolean }) {
  const s = besar ? 1.7 : 1
  return (
    <g transform={`translate(${cx} ${cy}) scale(${s})`}>
      <defs>
        <Gradien id={`${uid}-apel`} dari="--clr-danger" ke="--clr-warning-strong" />
      </defs>
      <circle cx="0" cy="4" r="16" fill={`url(#${uid}-apel)`} />
      <path d="M0 -12c2-8 10-8 10-2" className="stroke-bc-text" strokeWidth="2" fill="none" />
      <ellipse cx="8" cy="-14" rx="7" ry="4" className="fill-bc-accent" />
      <ellipse cx="-6" cy="-2" rx="4" ry="2.5" className="fill-bc-surface opacity-70" />
    </g>
  )
}

function Bintang({ cx, cy, uid, besar = false }: { cx: number; cy: number; uid: string; besar?: boolean }) {
  const s = besar ? 1.8 : 1.15
  return (
    <g transform={`translate(${cx} ${cy}) scale(${s})`}>
      <defs>
        <Gradien id={`${uid}-bintang`} dari="--clr-warning" ke="--clr-warning-strong" />
      </defs>
      <polygon points="0,-16 4,-5 16,-5 7,3 10,15 0,8 -10,15 -7,3 -16,-5 -4,-5" fill={`url(#${uid}-bintang)`} />
      <circle cx="-4" cy="-4" r="2" className="fill-bc-surface" />
    </g>
  )
}

function KucingTidur({ uid }: { uid: string }) {
  return (
    <>
      <defs>
        <Gradien id={`${uid}-kucing`} dari="--clr-warning" ke="--clr-warning-strong" />
      </defs>
      <ellipse cx="58" cy="92" rx="36" ry="12" className="fill-bc-info" />
      <ellipse cx="54" cy="72" rx="30" ry="18" fill={`url(#${uid}-kucing)`} />
      <circle cx="34" cy="62" r="14" fill={`url(#${uid}-kucing)`} />
      <path d="M24 54l-4-14 12 8M40 50l10-12-2 14" fill={`url(#${uid}-kucing)`} />
      <path d="M28 62h4M38 62h4" className="stroke-bc-text" strokeWidth="2" />
      <path d="M22 68c4 3 8 3 12 0" className="stroke-bc-text" strokeWidth="1.5" fill="none" />
      <path d="M78 58c10 4 14 14 6 22" className="stroke-bc-warning-strong" strokeWidth="5" fill="none" />
      <text x="84" y="40" className="fill-bc-info text-[16px] font-bold">z</text>
      <text x="96" y="28" className="fill-bc-info text-[12px] font-bold">z</text>
    </>
  )
}

function Ikan({ uid }: { uid: string }) {
  return (
    <>
      <defs>
        <Gradien id={`${uid}-ikan`} dari="--clr-info" ke="--clr-accent" />
      </defs>
      <ellipse cx="60" cy="104" rx="26" ry="5" className="fill-bc-text opacity-10" />
      <ellipse cx="54" cy="62" rx="30" ry="20" fill={`url(#${uid}-ikan)`} />
      <polygon points="82,62 108,40 108,84" fill={`url(#${uid}-ikan)`} />
      <path d="M48 46c8-10 18-10 26 0" className="fill-bc-accent" />
      <circle cx="38" cy="58" r="4" className="fill-bc-text" />
      <circle cx="36.5" cy="56.5" r="1.4" className="fill-bc-surface" />
      <path d="M46 72c6 6 14 6 20 0" className="fill-bc-warning" />
      <ellipse cx="50" cy="54" rx="8" ry="4" className="fill-bc-surface opacity-35" />
    </>
  )
}

function Ular({ uid }: { uid: string }) {
  return (
    <>
      <defs>
        <Gradien id={`${uid}-ular`} dari="--clr-accent" ke="--clr-accent-strong" />
      </defs>
      <path d="M18 78c14-28 28 16 42-12s24 28 40-4" stroke={`url(#${uid}-ular)`} strokeWidth="14" fill="none" strokeLinecap="round" />
      <circle cx="98" cy="58" r="12" fill={`url(#${uid}-ular)`} />
      <circle cx="102" cy="54" r="2.2" className="fill-bc-text" />
      <path d="M108 60h10" className="stroke-bc-danger" strokeWidth="2.5" />
      <circle cx="40" cy="70" r="3" className="fill-bc-warning" />
      <circle cx="62" cy="62" r="3" className="fill-bc-warning" />
    </>
  )
}

function Orang({ uid }: { uid: string }) {
  return (
    <>
      <defs>
        <Gradien id={`${uid}-baju`} dari="--clr-info" ke="--clr-violet" />
      </defs>
      <ellipse cx="60" cy="108" rx="26" ry="5" className="fill-bc-text opacity-10" />
      <circle cx="60" cy="32" r="16" className="fill-bc-warning" />
      <path d="M46 28c4-12 24-12 28 0" className="fill-bc-text" />
      <circle cx="54" cy="34" r="1.8" className="fill-bc-text" />
      <circle cx="66" cy="34" r="1.8" className="fill-bc-text" />
      <path d="M54 42c4 3 8 3 12 0" className="stroke-bc-text" strokeWidth="1.5" fill="none" />
      <path d="M40 54c4-12 12-16 20-16s16 4 20 16v32H40V54z" fill={`url(#${uid}-baju)`} />
      <path d="M40 86l-8 18M80 86l8 18" className="stroke-bc-text" strokeWidth="4" />
      <path d="M28 62h14M78 62h14" className="stroke-bc-warning" strokeWidth="5" strokeLinecap="round" />
    </>
  )
}

function Topi({ uid }: { uid: string }) {
  return (
    <>
      <defs>
        <Gradien id={`${uid}-topi`} dari="--clr-violet" ke="--clr-info" />
      </defs>
      <ellipse cx="60" cy="78" rx="40" ry="12" className="fill-bc-info" />
      <path d="M34 74c4-28 14-44 26-44s22 16 26 44" fill={`url(#${uid}-topi)`} />
      <rect x="42" y="52" width="36" height="10" rx="3" className="fill-bc-warning" />
      <ellipse cx="52" cy="42" rx="8" ry="4" className="fill-bc-surface opacity-35" />
    </>
  )
}

function Deret({ n, uid }: { n: number; uid: string }) {
  const kolom = n <= 5 ? Math.max(n, 1) : 5
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const x = (i % kolom) * (108 / kolom) + 14
        const y = Math.floor(i / kolom) * 26 + 22
        return <Apel key={i} cx={x} cy={y} uid={`${uid}${i}`} />
      })}
    </>
  )
}

function Kosong() {
  return (
    <>
      <ellipse cx="60" cy="78" rx="34" ry="12" className="fill-bc-info-soft stroke-bc-info" strokeWidth="3" />
      <path d="M40 62c8-16 32-16 40 0" className="stroke-bc-info" strokeWidth="3" fill="none" />
      <circle cx="48" cy="74" r="3" className="fill-bc-info" />
      <circle cx="72" cy="74" r="3" className="fill-bc-info" />
    </>
  )
}
