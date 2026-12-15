"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { ChevronDown, Mail, RefreshCw } from "lucide-react";
import MintaOrangTuaBayar from "@/components/premium/MintaOrangTuaBayar";
import { AUDIENS, AUDIENS_LABEL, formatRupiah, type Audiens, type KartuPaket, type Penawaran } from "@/lib/premium/penawaran";
import "./premium.css";

type Akun =
  | { status: "memuat" }
  | { status: "tamu" }
  | { status: "galat" }
  | { status: "masuk"; role: string; isFounder: boolean; aktif: boolean; sampai: string | null };

const PERAN_LABEL: Record<string, string> = { MURID: "Murid", GURU: "Guru", UMUM: "Umum", ADMIN: "Admin" };
const DASBOR: Record<string, string> = { MURID: "/murid/beranda", GURU: "/guru/beranda", UMUM: "/umum" };
const AUD_DARI_PERAN: Record<string, Audiens> = { MURID: "murid", GURU: "guru", UMUM: "umum" };

function tanggal(v: string | null): string {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

function Centang({ i }: { i: number }) {
  return (
    <svg className="pp-check" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" style={{ ["--d" as string]: i * 60 + "ms" }}>
      <circle cx="10" cy="10" r="10" className="pp-check__bg" />
      <path d="M5.5 10.5l3 3 6-7" className="pp-check__tick" />
    </svg>
  );
}

function Segmen<T extends string>({ label, opsi, nilai, onPilih, kelas }: { label: string; opsi: Array<{ v: T; t: string; extra?: string }>; nilai: T; onPilih: (v: T) => void; kelas?: string }) {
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

export interface PremiumPublikProps {
  penawaran: Record<Audiens, Penawaran>;
  awal: Audiens;
  awalEksplisit: boolean;
  tahunanAwal: boolean;
  umumDibuka: boolean;
  kontak: string;
  jumpa: { gratis: string; premium: string; kamera: string };
  bukti: { pengguna: string; sekolah: string };
}

export default function PremiumPublik({ penawaran, awal, awalEksplisit, tahunanAwal, umumDibuka, kontak, jumpa, bukti }: PremiumPublikProps) {
  const [aud, setAud] = useState<Audiens>(awal);
  const [tahunan, setTahunan] = useState(tahunanAwal);
  const [akun, setAkun] = useState<Akun>({ status: "memuat" });
  const dipilihUser = useRef(awalEksplisit);

  const muatAkun = useCallback(async () => {
    setAkun({ status: "memuat" });
    try {
      const res = await fetch("/api/user/me", { cache: "no-store" });
      if (res.status === 401) { setAkun({ status: "tamu" }); return; }
      if (!res.ok) { setAkun({ status: "galat" }); return; }
      const d = await res.json();
      const u = d?.user ?? d?.data?.user ?? null;
      if (!u) { setAkun({ status: "tamu" }); return; }
      const sampai: string | null = u.premiumUntil ?? null;
      const aktif = Boolean(u.isPremium) && (!sampai || new Date(sampai).getTime() > Date.now());
      setAkun({ status: "masuk", role: String(u.role || ""), isFounder: Boolean(u.isFounder), aktif, sampai });
      const a = AUD_DARI_PERAN[String(u.role || "")];
      if (a && !dipilihUser.current) setAud(a);
    } catch {
      setAkun({ status: "galat" });
    }
  }, []);

  useEffect(() => { void muatAkun(); }, [muatAkun]);

  const pilihAud = (a: Audiens) => {
    dipilihUser.current = true;
    setAud(a);
    const u = new URL(window.location.href);
    u.searchParams.set("untuk", a);
    window.history.replaceState(null, "", u.pathname + "?" + u.searchParams.toString());
  };

  const p = penawaran[aud];
  const premium = p.kartu.find((k) => k.kind === "premium");
  const hematPersen = premium?.harga?.hematPersen ?? 0;
  const masuk = akun.status === "masuk" ? akun : null;
  const cocok = masuk ? masuk.isFounder || masuk.role === p.peran : false;
  const beda = masuk && !cocok;

  const bayarHref = (h: KartuPaket["harga"]) => p.bayarPath + (h && !tahunan ? "?plan=monthly" : "");
  const masukHref = (path: string) => "/login?next=" + encodeURIComponent(path);
  const daftarHref = (path: string) => "/register?next=" + encodeURIComponent(path);

  function ctaPremium(k: KartuPaket) {
    if (p.audiens === "umum" && !umumDibuka) {
      return <button type="button" className="pp-btn pp-btn--primary" disabled>Segera dibuka</button>;
    }
    const href = bayarHref(k.harga);
    if (masuk && cocok && masuk.aktif) {
      return <Link href={p.bayarPath} className="pp-btn pp-btn--primary">Tambah masa aktif</Link>;
    }
    if (masuk && cocok) return <Link href={href} className="pp-btn pp-btn--primary">{"Ambil " + k.nama}</Link>;
    if (beda) return null;
    return <Link href={daftarHref(href)} className="pp-btn pp-btn--primary">{"Daftar dan ambil " + k.nama}</Link>;
  }

  function ctaGratis() {
    if (masuk && cocok && !masuk.aktif) return <span className="pp-btn pp-btn--now">Paket kamu sekarang</span>;
    if (masuk) return <Link href={DASBOR[masuk.role] || "/"} className="pp-btn pp-btn--ghost">Buka dasbor</Link>;
    return <Link href={daftarHref(DASBOR[p.peran])} className="pp-btn pp-btn--ghost">Mulai gratis</Link>;
  }

  function statusBaris() {
    if (akun.status === "memuat") return <span className="pp-skel" aria-hidden="true" />;
    if (akun.status === "galat") {
      return (
        <span className="pp-status__err">
          Status akun belum termuat.
          <button type="button" className="pp-linkbtn" onClick={() => void muatAkun()}><RefreshCw size={14} aria-hidden="true" /> Coba lagi</button>
        </span>
      );
    }
    if (masuk && beda) return <span>{"Kamu masuk sebagai " + (PERAN_LABEL[masuk.role] || masuk.role) + ". Paket ini untuk akun " + AUDIENS_LABEL[aud] + "."}</span>;
    if (masuk && cocok && masuk.aktif) return <span className="pp-status__ok">{"Premium aktif" + (masuk.sampai ? " sampai " + tanggal(masuk.sampai) : "")}</span>;
    if (akun.status === "tamu") return <span>{"Sudah punya akun? "}<Link className="pp-link" href={masukHref(bayarHref(premium?.harga))}>Masuk</Link></span>;
    return <span>{"Masuk sebagai " + (PERAN_LABEL[masuk?.role || ""] || "") + "."}</span>;
  }

  const muridBisaMinta = p.audiens === "murid" && premium?.harga && !(masuk && (masuk.role !== "MURID" || masuk.aktif));

  return (
    <div className="pp" data-aud={aud}>
      <section className="pp-hero pp-wrap" aria-labelledby="pp-judul">
        <p className="pp-eyebrow">Paket BahasaCerdas</p>
        <h1 id="pp-judul" className="pp-h1">Mulai gratis. <span className="pp-grad-text">Naik level saat siap.</span></h1>
        <p className="pp-lead">Sekali bayar, tanpa tagihan otomatis.</p>
        <Segmen<Audiens>
          label="Paket untuk"
          kelas="pp-seg--aud"
          opsi={AUDIENS.map((a) => ({ v: a, t: AUDIENS_LABEL[a] }))}
          nilai={aud}
          onPilih={pilihAud}
        />
        <p className="pp-bukti"><strong>{bukti.pengguna}</strong> pengguna<span aria-hidden="true">·</span><strong>{bukti.sekolah}</strong> sekolah</p>
      </section>

      <section className="pp-wrap pp-paket" aria-labelledby="pp-aud-judul">
        <div key={aud} className="pp-swap">
          <div className="pp-paket__head">
            <div>
              <h2 id="pp-aud-judul" className="pp-h2">{p.judul}</h2>
              <p className="pp-sub">{p.sub}</p>
            </div>
            <Segmen<"bulanan" | "tahunan">
              label="Periode bayar"
              kelas="pp-seg--periode"
              opsi={[{ v: "bulanan", t: "Bulanan" }, { v: "tahunan", t: "Tahunan", extra: hematPersen > 0 ? "−" + hematPersen + "%" : undefined }]}
              nilai={tahunan ? "tahunan" : "bulanan"}
              onPilih={(v) => setTahunan(v === "tahunan")}
            />
          </div>

          <p className="pp-status" aria-live="polite" aria-busy={akun.status === "memuat"}>{statusBaris()}</p>

          <div className={"pp-grid pp-grid--" + p.kartu.length}>
            {p.kartu.map((k) => {
              const h = k.harga;
              return (
                <article key={k.kind} className={"pp-card pp-card--" + k.kind} aria-labelledby={"pp-k-" + k.kind}>
                  {k.kind === "premium" && <span className="pp-card__tag">Paling lengkap</span>}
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
                    {k.manfaat.map((m, i) => (<li key={m}><Centang i={i} /><span>{m}</span></li>))}
                  </ul>

                  {(k.detail.length > 0 || (k.kind === "premium" && p.audiens === "umum" && umumDibuka)) && (
                    <details className="pp-more">
                      <summary>Lihat detail <ChevronDown size={16} aria-hidden="true" /></summary>
                      <ul>
                        {k.kind === "premium" && p.audiens === "umum" && umumDibuka && <li>Coba gratis 1 bulan, tanpa kartu</li>}
                        {k.detail.map((d) => <li key={d}>{d}</li>)}
                      </ul>
                    </details>
                  )}

                  <div className="pp-cta">
                    {k.kind === "gratis" && ctaGratis()}
                    {k.kind === "premium" && ctaPremium(k)}
                    {k.kind === "premium" && muridBisaMinta && h && (
                      masuk ? (
                        <MintaOrangTuaBayar planId={tahunan ? h.tahunanId : h.bulananId} harga={formatRupiah(tahunan ? h.tahunan : h.bulanan) + (tahunan ? "/tahun" : "/bulan")} />
                      ) : (
                        <Link href={masukHref("/murid/premium?ortu=1")} className="pp-btn pp-btn--ghost">Minta orang tua bayar</Link>
                      )
                    )}
                    {k.kind === "sekolah" && (
                      <>
                        <a className="pp-btn pp-btn--ghost" href={"mailto:" + kontak + "?subject=" + encodeURIComponent("Paket Sekolah/MGMP BahasaCerdas") + "&body=" + encodeURIComponent("Nama:\nSekolah/MGMP:\nJumlah guru:\nNomor WhatsApp:\n")}>
                          <Mail size={18} aria-hidden="true" /> Hubungi kami
                        </a>
                        <span className="pp-small">{kontak}</span>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <p className="pp-trust">Sekali bayar · Tanpa tagihan otomatis · QRIS, GoPay, ShopeePay, transfer bank, kartu</p>
        </div>
      </section>

      <section className="pp-wrap pp-reveal" aria-labelledby="pp-banding">
        <details className="pp-banding">
          <summary><h2 id="pp-banding" className="pp-h3">Bandingkan semua fitur</h2><ChevronDown size={18} aria-hidden="true" /></summary>
          <div className="pp-table-wrap">
            <table className="pp-table">
              <caption className="pp-sr">{"Perbandingan paket " + AUDIENS_LABEL[aud]}</caption>
              <thead><tr><th scope="col">Fitur</th><th scope="col">Gratis</th><th scope="col">{premium?.nama}</th></tr></thead>
              <tbody>
                {p.banding.map(([f, g, pr]) => (
                  <tr key={f}>
                    <th scope="row">{f}</th>
                    <td>{g === "Ya" ? "✓" : g || <span aria-label="Tidak">–</span>}</td>
                    <td>{pr === "Ya" ? "✓" : pr || <span aria-label="Tidak">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="pp-small">{"Kamera JUMPA hingga " + jumpa.kamera + ". Tanpa aplikasi tambahan."}</p>
        </details>
      </section>

      <section className="pp-wrap pp-reveal" aria-labelledby="pp-cara">
        <h2 id="pp-cara" className="pp-h2 pp-center">Cara beli</h2>
        <ol className="pp-steps">
          <li><span className="pp-steps__n">1</span><div><p className="pp-steps__t">Pilih paket</p><p className="pp-small">Bulanan atau tahunan.</p></div></li>
          <li><span className="pp-steps__n">2</span><div><p className="pp-steps__t">Masuk ke akunmu</p><p className="pp-small">Atau daftar gratis dulu.</p></div></li>
          <li><span className="pp-steps__n">3</span><div><p className="pp-steps__t">Bayar sekali</p><p className="pp-small">Premium langsung aktif setelah lunas.</p></div></li>
        </ol>
      </section>

      <section className="pp-wrap pp-reveal" aria-labelledby="pp-faq">
        <h2 id="pp-faq" className="pp-h2 pp-center">Pertanyaan umum</h2>
        <div className="pp-faq">
          {[
            ["Apakah ada tagihan otomatis?", "Tidak. Semua paket sekali bayar. Setelah masa aktif habis, akun kembali ke Gratis dan datamu tetap tersimpan."],
            ["Bisakah orang tua yang membayar?", "Bisa. Murid menekan \u201cMinta orang tua bayar\u201d, lalu tautannya dikirim lewat WhatsApp. Orang tua tidak perlu akun."],
            ["Kalau bayar saat Premium masih aktif?", "Masa aktif bertambah, tidak hangus."],
            ["Apa yang tetap gratis?", "Jalur Cerdas, gim 1v1, papan peringkat, misi harian, runtunan, serta kelas dan laporan kelas untuk guru."],
            ["Ada paket untuk sekolah atau MGMP?", "Ada. Kirim email ke " + kontak + " dan tim kami akan menyusun penawaran."],
          ].map(([q, a]) => (
            <details key={q} className="pp-q">
              <summary>{q}<ChevronDown size={18} aria-hidden="true" /></summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="pp-wrap pp-reveal">
        <div className="pp-akhir">
          <h2 className="pp-h2">Mulai gratis hari ini</h2>
          <p className="pp-sub">Naik ke Premium kapan saja dari akunmu.</p>
          {masuk ? (
            <Link href={DASBOR[masuk.role] || "/"} className="pp-btn pp-btn--primary pp-btn--auto">Buka dasbor</Link>
          ) : (
            <Link href={daftarHref(DASBOR[p.peran])} className="pp-btn pp-btn--primary pp-btn--auto">Daftar gratis</Link>
          )}
        </div>
      </section>
    </div>
  );
}
