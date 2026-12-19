"use client"

/**
 * Gambar Level 1. Foto webp yang sudah ada dipakai apa adanya.
 * Sisanya gambar SVG berlapis, bukan lingkaran atau kotak polos.
 */
export function PraBacaGambar({
  nama,
  className = "h-16 w-16",
}: {
  nama: string
  className?: string
}) {
  if (nama.startsWith("jumlah-")) {
    const n = Math.min(20, Number(nama.slice("jumlah-".length)) || 0)
    return (
      <svg viewBox="0 0 80 80" className={className} aria-hidden>
        <Deret n={n} />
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
    <svg viewBox="0 0 80 80" className={className} aria-hidden>
      {gambar(nama)}
    </svg>
  )
}

function gambar(nama: string) {
  switch (nama) {
    case "bola":
    case "bola-merah":
      return <Bola />
    case "buku":
    case "buku-biru":
      return <Buku />
    case "mata":
      return <Mata />
    case "susu":
      return <Susu />
    case "ibu":
    case "ibu-baca":
      return <IbuBaca />
    case "kaki":
      return <Kaki />
    case "apel":
    case "dua-apel":
      return nama === "dua-apel" ? (
        <>
          <Apel cx={28} cy={42} />
          <Apel cx={52} cy={46} />
        </>
      ) : (
        <Apel cx={40} cy={44} />
      )
    case "bintang":
    case "tiga-bintang":
      return nama === "tiga-bintang" ? (
        <>
          <Bintang cx={22} cy={42} />
          <Bintang cx={40} cy={28} />
          <Bintang cx={58} cy={42} />
        </>
      ) : (
        <Bintang cx={40} cy={40} besar />
      )
    case "kucing-tidur":
      return <KucingTidur />
    case "ikan":
      return <Ikan />
    case "ular":
      return <Ular />
    case "orang":
      return <Orang />
    case "topi":
      return <Topi />
    case "kosong":
      return <Kosong />
    default:
      return <Bintang cx={40} cy={40} besar />
  }
}

function Bola() {
  return (
    <>
      <circle cx="40" cy="42" r="24" className="fill-bc-danger" />
      <path d="M22 30c8 6 12 6 18 0M40 18c2 10 2 16 0 26M58 30c-8 6-12 6-18 0M24 52c8-4 14-4 22 0" className="stroke-bc-surface" strokeWidth="2" fill="none" />
      <ellipse cx="32" cy="32" rx="6" ry="3" className="fill-bc-surface opacity-70" />
    </>
  )
}

function Buku() {
  return (
    <>
      <path d="M16 18h22c4 0 8 2 10 6v40c-2-3-6-5-10-5H16V18z" className="fill-bc-info" />
      <path d="M64 18H42c-4 0-8 2-10 6v40c2-3 6-5 10-5h22V18z" className="fill-bc-info" />
      <path d="M28 24h8M28 32h10M46 24h8M46 32h8" className="stroke-bc-surface" strokeWidth="2" />
      <path d="M38 22v36" className="stroke-bc-text" strokeWidth="2" />
      <path d="M40 28l6 2-6 2z" className="fill-bc-warning" />
    </>
  )
}

function Mata() {
  return (
    <>
      <ellipse cx="28" cy="40" rx="12" ry="9" className="fill-bc-surface stroke-bc-text" strokeWidth="2" />
      <ellipse cx="52" cy="40" rx="12" ry="9" className="fill-bc-surface stroke-bc-text" strokeWidth="2" />
      <circle cx="28" cy="40" r="4" className="fill-bc-info" />
      <circle cx="52" cy="40" r="4" className="fill-bc-info" />
      <circle cx="26" cy="38" r="1.4" className="fill-bc-surface" />
      <circle cx="50" cy="38" r="1.4" className="fill-bc-surface" />
    </>
  )
}

function Susu() {
  return (
    <>
      <path d="M26 22h16l6 10v28a8 8 0 0 1-8 8H28a8 8 0 0 1-8-8V32l6-10z" className="fill-bc-surface stroke-bc-info" strokeWidth="2" />
      <path d="M28 22c2-6 8-8 12-4" className="stroke-bc-text" strokeWidth="2" fill="none" />
      <rect x="28" y="40" width="20" height="10" rx="2" className="fill-bc-info" />
      <path d="M32 46h12" className="stroke-bc-surface" strokeWidth="2" />
    </>
  )
}

function IbuBaca() {
  return (
    <>
      <circle cx="32" cy="22" r="8" className="fill-bc-warning" />
      <path d="M20 40c2-8 8-12 12-12s10 4 12 12v16H20V40z" className="fill-bc-violet" />
      <path d="M40 36h22c3 0 6 3 6 6v16H40V36z" className="fill-bc-surface stroke-bc-info" strokeWidth="2" />
      <path d="M51 36v22" className="stroke-bc-info" strokeWidth="2" />
      <path d="M44 42h5M54 42h6" className="stroke-bc-text" strokeWidth="1.5" />
    </>
  )
}

function Kaki() {
  return (
    <>
      <path d="M16 34c8-10 18-10 24 0l6 8c4 6 2 14-4 16-8 2-16-2-18-8l-2-6c-2-4-6-6-6-10z" className="fill-bc-warning" />
      <path d="M22 48h6M28 50h5M34 50h5" className="stroke-bc-text" strokeWidth="1.5" />
      <path d="M46 28c6 2 10 8 8 16" className="stroke-bc-text" strokeWidth="2" fill="none" />
    </>
  )
}

function Apel({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g transform={`translate(${cx - 16} ${cy - 18})`}>
      <circle cx="16" cy="18" r="14" className="fill-bc-danger" />
      <path d="M16 6c2-6 8-6 8-2" className="stroke-bc-text" strokeWidth="2" fill="none" />
      <ellipse cx="22" cy="6" rx="5" ry="3" className="fill-bc-accent" />
      <ellipse cx="11" cy="14" rx="3" ry="2" className="fill-bc-surface opacity-60" />
    </g>
  )
}

function Bintang({ cx, cy, besar = false }: { cx: number; cy: number; besar?: boolean }) {
  const s = besar ? 1.6 : 1
  return (
    <g transform={`translate(${cx} ${cy}) scale(${s})`}>
      <polygon points="0,-12 3,-4 12,-4 5,2 8,11 0,6 -8,11 -5,2 -12,-4 -3,-4" className="fill-bc-warning" />
      <circle cx="-3" cy="-3" r="1.2" className="fill-bc-surface" />
    </g>
  )
}

function KucingTidur() {
  return (
    <>
      <ellipse cx="36" cy="58" rx="22" ry="8" className="fill-bc-info" />
      <ellipse cx="34" cy="46" rx="18" ry="12" className="fill-bc-warning" />
      <circle cx="22" cy="40" r="8" className="fill-bc-warning" />
      <path d="M16 36l-2-8 8 4M24 34l6-6-2 8" className="fill-bc-warning" />
      <path d="M18 40h2M24 40h2" className="stroke-bc-text" strokeWidth="1.5" />
      <path d="M48 36c6 2 8 8 4 12" className="stroke-bc-warning" strokeWidth="3" fill="none" />
      <text x="54" y="24" className="fill-bc-info text-[12px] font-bold">z</text>
      <text x="62" y="16" className="fill-bc-info text-[9px] font-bold">z</text>
    </>
  )
}

function Ikan() {
  return (
    <>
      <ellipse cx="36" cy="42" rx="18" ry="12" className="fill-bc-info" />
      <polygon points="54,42 70,28 70,56" className="fill-bc-info" />
      <circle cx="26" cy="40" r="2.4" className="fill-bc-text" />
      <path d="M30 36c6-6 12-6 16 0" className="stroke-bc-surface" strokeWidth="2" fill="none" />
      <path d="M34 48c4 4 8 4 12 0" className="fill-bc-accent" />
    </>
  )
}

function Ular() {
  return (
    <>
      <path d="M14 50c8-16 16 8 24-8s14 16 24 0" className="stroke-bc-accent" strokeWidth="8" fill="none" strokeLinecap="round" />
      <circle cx="62" cy="40" r="6" className="fill-bc-accent" />
      <circle cx="64" cy="38" r="1.3" className="fill-bc-text" />
      <path d="M68 40h6" className="stroke-bc-danger" strokeWidth="1.5" />
    </>
  )
}

function Orang() {
  return (
    <>
      <circle cx="40" cy="20" r="9" className="fill-bc-warning" />
      <path d="M28 36c2-8 8-12 12-12s10 4 12 12v20H28V36z" className="fill-bc-info" />
      <path d="M28 56l-6 14M52 56l6 14" className="stroke-bc-text" strokeWidth="3" />
      <path d="M22 40h8M50 40h8" className="stroke-bc-warning" strokeWidth="3" />
    </>
  )
}

function Topi() {
  return (
    <>
      <ellipse cx="40" cy="50" rx="24" ry="7" className="fill-bc-info" />
      <path d="M24 48c2-16 8-26 16-26s14 10 16 26" className="fill-bc-violet" />
      <rect x="30" y="34" width="20" height="6" rx="2" className="fill-bc-warning" />
    </>
  )
}

function Deret({ n }: { n: number }) {
  const kolom = n <= 5 ? Math.max(n, 1) : 5
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const x = (i % kolom) * (76 / kolom) + 8
        const y = Math.floor(i / kolom) * 18 + 12
        return (
          <g key={i} transform={`translate(${x} ${y}) scale(0.28)`}>
            <Apel cx={16} cy={18} />
          </g>
        )
      })}
    </>
  )
}

function Kosong() {
  return (
    <>
      <circle cx="40" cy="40" r="18" className="fill-none stroke-bc-border" strokeWidth="3" strokeDasharray="4 4" />
      <path d="M30 40h20" className="stroke-bc-text-3" strokeWidth="2" />
    </>
  )
}
