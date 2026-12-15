"use client";

/**
 * Kerangka halaman Premium SATU bentuk untuk murid, guru, dan umum.
 * Hanya tampilan: logika bayar, kupon, uji coba, dan status pesanan tetap
 * di halaman masing-masing dan masuk lewat slot. Paket dari penawaran.ts.
 */
import type { ReactNode } from "react";
import { ChevronDown, RefreshCw } from "lucide-react";
import { KONTAK_SEKOLAH, type Audiens, type Penawaran } from "@/lib/premium/penawaran";
import { Ilustrasi, KartuPaketView, Segmen, TabelBanding } from "./bagian";
import "./premium.css";

export interface PremiumPeranProps {
  aud: Audiens;
  p: Penawaran;
  judul: string;
  /** Lencana status (paket gratis / aktif sampai ...). */
  lencana: ReactNode;
  info?: ReactNode;
  tahunan: boolean;
  onPeriode: (tahunan: boolean) => void;
  aktif: boolean;
  /** Status akun sedang dimuat: lencana jadi kerangka, halaman tetap tampil. */
  memuat?: boolean;
  /** Status akun gagal dimuat. */
  galat?: boolean;
  onCobaLagi?: () => void;
  /** Pemberitahuan, panel pesanan, uji coba: tampil di atas paket. */
  atas?: ReactNode;
  /** Tombol bayar dan kupon di kartu Premium. */
  aksiPremium: ReactNode;
  /** Riwayat pembayaran dan lainnya di bawah paket. */
  bawah?: ReactNode;
  ketentuan: string[];
  catatanBanding?: string;
  detailPremiumTambahan?: string[];
}

export default function PremiumPeran({ aud, p, judul, lencana, info, tahunan, onPeriode, aktif, memuat, galat, onCobaLagi, atas, aksiPremium, bawah, ketentuan, catatanBanding, detailPremiumTambahan }: PremiumPeranProps) {
  const ceria = aud === "murid";
  const premium = p.kartu.find((k) => k.kind === "premium");
  const hematPersen = premium?.harga?.hematPersen ?? 0;
  return (
    <div className="pp pp--app" data-aud={aud} data-fun={ceria ? "murid" : undefined}>
      <header className="pp-hero">
        <div className="pp-hero__txt">
          <p className="pp-eyebrow">{"Paket " + (aud === "murid" ? "murid" : aud === "guru" ? "guru" : "akun umum")}</p>
          <h1 className="pp-h1">{judul}</h1>
          <p className="pp-lead">{p.sub}</p>
          <div className="pp-badges" aria-busy={memuat || undefined}>{memuat ? <span className="pp-skel" aria-hidden="true" /> : lencana}</div>
          {info}
        </div>
        <Ilustrasi aud={aud} />
      </header>

      {galat && (
        <p className="pp-status__err" role="alert">
          Status akun belum termuat.
          <button type="button" className="pp-linkbtn" onClick={onCobaLagi}><RefreshCw size={14} aria-hidden="true" /> Coba lagi</button>
        </p>
      )}

      {atas && <div className="pp-atas">{atas}</div>}

      <section className="pp-paket" aria-labelledby="pp-judul-paket">
        <div className="pp-paket__head">
          <div>
            <h2 id="pp-judul-paket" className="pp-h2">{p.judul}</h2>
          </div>
          <Segmen<"bulanan" | "tahunan">
            label="Periode bayar"
            kelas="pp-seg--periode"
            opsi={[{ v: "bulanan", t: "Bulanan" }, { v: "tahunan", t: "Tahunan", extra: hematPersen > 0 ? "−" + hematPersen + "%" : undefined }]}
            nilai={tahunan ? "tahunan" : "bulanan"}
            onPilih={(v) => onPeriode(v === "tahunan")}
          />
        </div>

        <div className={"pp-grid pp-grid--" + p.kartu.length}>
          {p.kartu.map((k) => (
            <KartuPaketView
              key={k.kind}
              k={k}
              tahunan={tahunan}
              ceria={ceria}
              tag={k.kind === "premium" ? (aktif ? "Aktif" : ceria ? "Paling seru" : "Paling lengkap") : undefined}
              tambahanDetail={k.kind === "premium" ? detailPremiumTambahan : undefined}
              aksi={
                k.kind === "premium" ? aksiPremium :
                k.kind === "gratis" ? (!aktif ? <span className="pp-btn pp-btn--now">Paket kamu sekarang</span> : null) :
                (
                  <>
                    <a className="pp-btn pp-btn--ghost" href={"mailto:" + KONTAK_SEKOLAH + "?subject=" + encodeURIComponent("Paket Sekolah/MGMP BahasaCerdas") + "&body=" + encodeURIComponent("Nama:\nSekolah/MGMP:\nJumlah guru:\nNomor WhatsApp:\n")}>
                      Hubungi kami
                    </a>
                    <span className="pp-small">{KONTAK_SEKOLAH}</span>
                  </>
                )
              }
            />
          ))}
        </div>
        <p className="pp-trust">Sekali bayar · Tanpa tagihan otomatis · QRIS, GoPay, ShopeePay, transfer bank, kartu</p>
      </section>

      <section className="pp-bagian" aria-labelledby="pp-banding">
        <TabelBanding p={p} catatan={catatanBanding} />
      </section>

      {bawah && <section className="pp-bagian pp-bawah">{bawah}</section>}

      <section className="pp-bagian">
        <details className="pp-banding pp-ketentuan">
          <summary><h2 className="pp-h3">Ketentuan</h2><ChevronDown size={18} aria-hidden="true" /></summary>
          <ul>{ketentuan.map((t) => <li key={t}>{t}</li>)}</ul>
        </details>
      </section>
    </div>
  );
}
