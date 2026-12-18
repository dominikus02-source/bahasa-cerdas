/**
 * Gambar sederhana Level 1. Tidak memakai berkas yang belum ada.
 */
export function PraBacaGambar({
  nama,
  className = "h-16 w-16",
}: {
  nama: string
  className?: string
}) {
  if (nama.startsWith("/")) {
    return <img src={nama} alt="" className={`${className} object-contain`} />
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
      return <circle cx="40" cy="42" r="22" className="fill-bc-danger" />
    case "buku":
    case "buku-biru":
      return <rect x="18" y="16" width="44" height="50" rx="4" className="fill-bc-info" />
    case "mata":
      return (
        <>
          <ellipse cx="28" cy="40" rx="12" ry="8" className="fill-bc-surface stroke-bc-text" strokeWidth="3" />
          <ellipse cx="52" cy="40" rx="12" ry="8" className="fill-bc-surface stroke-bc-text" strokeWidth="3" />
          <circle cx="28" cy="40" r="3" className="fill-bc-text" />
          <circle cx="52" cy="40" r="3" className="fill-bc-text" />
        </>
      )
    case "susu":
      return <rect x="28" y="16" width="24" height="46" rx="8" className="fill-bc-surface stroke-bc-info" strokeWidth="4" />
    case "ibu":
    case "ibu-baca":
      return (
        <>
          <circle cx="40" cy="24" r="12" className="fill-bc-warning" />
          <path d="M22 68c2-16 12-24 18-24s16 8 18 24" className="fill-bc-violet" />
          {nama === "ibu-baca" && <rect x="34" y="46" width="16" height="12" rx="2" className="fill-bc-info" />}
        </>
      )
    case "kaki":
      return (
        <>
          <ellipse cx="28" cy="48" rx="12" ry="16" className="fill-bc-warning" />
          <ellipse cx="52" cy="48" rx="12" ry="16" className="fill-bc-warning" />
        </>
      )
    case "apel":
    case "dua-apel":
      return (
        <>
          <circle cx={nama === "dua-apel" ? 28 : 40} cy="44" r="16" className="fill-bc-danger" />
          {nama === "dua-apel" && <circle cx="50" cy="46" r="14" className="fill-bc-danger" />}
        </>
      )
    case "bintang":
    case "tiga-bintang":
      return (
        <>
          <Bintang cx={40} cy={40} />
          {nama === "tiga-bintang" && (
            <>
              <Bintang cx={18} cy={48} />
              <Bintang cx={62} cy={48} />
            </>
          )}
        </>
      )
    case "kucing-tidur":
      return (
        <>
          <ellipse cx="40" cy="48" rx="22" ry="14" className="fill-bc-warning" />
          <circle cx="24" cy="38" r="6" className="fill-bc-warning" />
          <text x="50" y="28" className="fill-bc-text text-[14px] font-bold">
            z
          </text>
        </>
      )
    default:
      return <circle cx="40" cy="40" r="18" className="fill-bc-accent" />
  }
}

function Bintang({ cx, cy }: { cx: number; cy: number }) {
  return (
    <polygon
      transform={`translate(${cx - 40} ${cy - 40})`}
      points="40,18 46,32 62,34 50,44 54,60 40,52 26,60 30,44 18,34 34,32"
      className="fill-bc-warning"
    />
  )
}
