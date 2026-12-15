"use client";

/**
 * Bagian bersama halaman Premium tiap peran (murid, guru, umum): satu bentuk,
 * satu tampilan. Data paket dari lib/premium/penawaran.ts. Tanpa pustaka
 * baru; ilustrasi SVG/CSS; gerak hanya lewat premium.css.
 */
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { AlertCircle, BookOpen, Brain, ChevronDown, Info, Loader2, Rocket, Star, Trophy, Video, PenLine, Target } from "lucide-react";
import type { Audiens, KartuPaket, Penawaran } from "@/lib/premium/penawaran";
import { formatRupiah } from "@/lib/premium/penawaran";
import "./premium.css";

/* ── Ilustrasi (SVG, tanpa gambar raster) ───────────────── */
const KILAU = "M0 -8 L2.4 -2.4 L8 0 L2.4 2.4 L0 8 L-2.4 2.4 L-8 0 L-2.4 -2.4 Z";

export function Ilustrasi({ aud }: { aud: Audiens }) {
  return (
    <svg className={"pp-ilus pp-ilus--" + aud} viewBox="0 0 120 120" width="96" height="96" aria-hidden="true" focusable="false">
      <circle cx="60" cy="62" r="46" className="il-bulat" />
      {aud === "murid" && (
        <g className="il-ambang">
          <path className="il-api" d="M52 88 Q60 112 68 88 Z" />
          <path className="il-sirip" d="M44 64 L28 90 L50 80 Z" />
          <path className="il-sirip" d="M76 64 L92 90 L70 80 Z" />
          <path className="il-badan" d="M60 12 C79 28 81 58 74 88 L46 88 C39 58 41 28 60 12 Z" />
          <circle className="il-kaca" cx="60" cy="48" r="10" />
          <circle className="il-kilap" cx="57" cy="45" r="3" />
        </g>
      )}
      {aud === "guru" && (
        <g className="il-ambang">
          <path className="il-badan" d="M18 40 C36 32 50 34 60 42 C70 34 84 32 102 40 L102 88 C84 80 70 82 60 90 C50 82 36 80 18 88 Z" />
          <path className="il-sirip" d="M60 42 L60 90" />
          <path className="il-garis" d="M28 52 C38 48 46 50 52 54 M28 64 C38 60 46 62 52 66 M68 54 C74 50 82 48 92 52 M68 66 C74 62 82 60 92 64" />
        </g>
      )}
      {aud === "umum" && (
        <g className="il-ambang">
          <rect className="il-badan" x="30" y="24" width="52" height="68" rx="8" />
          <path className="il-garis" d="M40 42 H72 M40 54 H72 M40 66 H58" />
          <path className="il-api" d="M74 96 L96 54 L106 60 L84 100 L72 104 Z" />
          <path className="il-sirip" d="M96 54 L102 44 L112 50 L106 60 Z" />
        </g>
      )}
      <path className="il-kilau il-k1" d={KILAU} transform="translate(100 24)" />
      <path className="il-kilau il-k2" d={KILAU} transform="translate(18 30) scale(.7)" />
      <path className="il-kilau il-k3" d={KILAU} transform="translate(104 92) scale(.6)" />
    </svg>
  );
}

/* ── Ikon manfaat murid (ceria, tetap dalam palet merek) ── */
const IKON_MURID = [Target, Brain, Trophy, PenLine, Video, Star, Rocket, BookOpen];

export function Centang({ i, ceria }: { i: number; ceria?: boolean }) {
  if (ceria) {
    const Ikon = IKON_MURID[i % IKON_MURID.length];
    return (
      <span className={"pp-bub pp-bub--" + (i % 4)} aria-hidden="true"><Ikon size={16} strokeWidth={2.4} /></span>
    );
  }
  return (
    <svg className="pp-check" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" style={{ ["--d" as string]: i * 60 + "ms" }}>
      <circle cx="10" cy="10" r="10" className="pp-check__bg" />
      <path d="M5.5 10.5l3 3 6-7" className="pp-check__tick" />
    </svg>
  );
}

/* ── Segmen (periode bayar) ─────────────────────────────── */
export function Segmen<T extends string>({ label, opsi, nilai, onPilih, kelas }: { label: string; opsi: Array<{ v: T; t: string; extra?: string }>; nilai: T; onPilih: (v: T) => void; kelas?: string }) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const idx = Math.max(0, opsi.findIndex((o) => o.v === nilai));
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (idx + d + opsi.length) % opsi.length;
    onPilih(opsi[n].v);
    refs.current[n]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} className={"pp-seg " + (kelas || "")} style={{ ["--n" as string]: opsi.length, ["--i" as string]: idx }} onKeyDown={onKey}>
      <span className="pp-seg__pil" aria-hidden="true" />
      {opsi.map((o, i) => (
        <button
          key={o.v}
          ref={(el) => { refs.current[i] = el; }}
          type="button"
          role="radio"
          aria-checked={o.v === nilai}
          tabIndex={o.v === nilai ? 0 : -1}
          className="pp-seg__opt"
          onClick={() => onPilih(o.v)}
        >
          {o.t}
          {o.extra && <span className="pp-seg__extra">{o.extra}</span>}
        </button>
      ))}
    </div>
  );
}

/* ── Kartu paket ────────────────────────────────────────── */
export function KartuPaketView({ k, tahunan, ceria, tag, aksi, tambahanDetail }: { k: KartuPaket; tahunan: boolean; ceria?: boolean; tag?: string; aksi?: ReactNode; tambahanDetail?: string[] }) {
  const h = k.harga;
  const detail = [...(tambahanDetail || []), ...k.detail];
  return (
    <article className={"pp-card pp-card--" + k.kind} aria-labelledby={"pp-k-" + k.kind}>
      {tag && <span className="pp-card__tag">{tag}</span>}
      <h3 id={"pp-k-" + k.kind} className="pp-card__nama">{k.nama}</h3>
      <p className="pp-card__cocok">{k.cocok}</p>

      <div className="pp-price" aria-live="polite">
        {k.kind === "gratis" && (<><span className="pp-price__num">Rp0</span><span className="pp-price__per">selamanya</span></>)}
        {k.kind === "sekolah" && (<span className="pp-price__ask">Harga sesuai kebutuhan</span>)}
        {h && (
          <>
            <span key={String(tahunan)} className="pp-price__num pp-roll">{formatRupiah(tahunan ? h.tahunan : h.bulanan)}</span>
            <span className="pp-price__per">{tahunan ? "/tahun" : "/bulan"}</span>
            <span key={"n" + String(tahunan)} className="pp-price__note pp-roll">
              {tahunan ? "±" + formatRupiah(h.tahunanPerBulan) + "/bulan · hemat " + formatRupiah(h.hemat) : "Aktif 30 hari"}
            </span>
          </>
        )}
      </div>

      <ul className="pp-list">
        {k.manfaat.map((m, i) => (<li key={m}><Centang i={i} ceria={ceria && k.kind === "premium"} /><span>{m}</span></li>))}
      </ul>

      {detail.length > 0 && (
        <details className="pp-more">
          <summary>Lihat detail <ChevronDown size={16} aria-hidden="true" /></summary>
          <ul>{detail.map((d) => <li key={d}>{d}</li>)}</ul>
        </details>
      )}

      <div className="pp-cta">{aksi}</div>
    </article>
  );
}

/* ── Tabel perbandingan ─────────────────────────────────── */
export function TabelBanding({ p, catatan }: { p: Penawaran; catatan?: string }) {
  const premium = p.kartu.find((k) => k.kind === "premium");
  const sel = (v: string) => (v === "Ya" ? <span aria-label="Ya">✓</span> : v || <span aria-label="Tidak">–</span>);
  return (
    <details className="pp-banding">
      <summary><h2 id="pp-banding" className="pp-h3">Bandingkan semua fitur</h2><ChevronDown size={18} aria-hidden="true" /></summary>
      <div className="pp-table-wrap">
        <table className="pp-table">
          <caption className="pp-sr">{"Perbandingan paket " + p.peran.charAt(0) + p.peran.slice(1).toLowerCase()}</caption>
          <thead><tr><th scope="col">Fitur</th><th scope="col">Gratis</th><th scope="col">{premium?.nama}</th></tr></thead>
          <tbody>
            {p.banding.map(([f, g, pr, segera]) => (
              <tr key={f}>
                <th scope="row">{f}{segera ? <span className="pp-small"> · segera</span> : null}</th>
                <td>{sel(g)}</td>
                <td>{sel(pr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {catatan && <p className="pp-small">{catatan}</p>}
    </details>
  );
}

/* ── Status & aksi ──────────────────────────────────────── */
export function PesanGalat({ pesan, kode, bantuan }: { pesan: string; kode?: string; bantuan?: ReactNode }) {
  return (
    <div className="pp-alert" role="alert">
      <AlertCircle size={18} aria-hidden="true" />
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontWeight: 700 }}>{pesan}</p>
        {kode && <p className="pp-small" style={{ marginTop: 4 }}>{"Kode " + kode}{bantuan}</p>}
      </div>
    </div>
  );
}

export function Catatan({ children, status }: { children: ReactNode; status?: boolean }) {
  return <p className="pp-note" role={status ? "status" : undefined}><Info size={18} aria-hidden="true" /><span>{children}</span></p>;
}

export function TombolBayar({ onClick, sibuk, mati, children }: { onClick: () => void; sibuk?: boolean; mati?: boolean; children: ReactNode }) {
  return (
    <button type="button" className="pp-btn pp-btn--primary" onClick={onClick} disabled={sibuk || mati} aria-busy={sibuk || undefined}>
      {sibuk ? <Loader2 size={18} className="pp-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}
