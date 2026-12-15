"use client";

import { useCallback, useState } from "react";
import { AlertCircle, Copy, Loader2, Send } from "lucide-react";
import { paymentErrorMessage } from "@/lib/billing/messages";

/**
 * "Minta orang tua bayar" — memakai checkout yang SAMA (POST
 * /api/billing/checkout) dari akun murid, lalu membagikan redirectUrl
 * Midtrans lewat WhatsApp alih-alih membuka popup. Orang tua membayar di
 * HP-nya tanpa akun; status tampil di /payment/finish dan Premium aktif di
 * akun murid lewat webhook. Tidak ada logika pembayaran baru.
 *
 * Tautan disimpan sebentar di perangkat agar klik ulang tidak membuat
 * pesanan ganda. Pesanan lama yang tetap dibayar masih diaktifkan
 * (lihat Step 5 di app/api/billing/checkout/route.ts).
 */
const KUNCI = "bc-ortu-bayar";
const SIMPAN_MS = 3 * 60 * 60 * 1000;

interface Tersimpan { planId: string; url: string; at: number }

function bacaTersimpan(planId: string): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KUNCI) || "null") as Tersimpan | null;
    if (v && v.planId === planId && typeof v.url === "string" && v.url.startsWith("https://") && Date.now() - v.at < SIMPAN_MS) return v.url;
  } catch {
    // abaikan data rusak
  }
  return null;
}

export function pesanOrangTua(harga: string, url: string): string {
  return "Halo Ma/Pa, aku mau pakai BahasaCerdas Premium (" + harga + ") buat latihan Bahasa Indonesia. Bisa bantu bayar lewat tautan ini? " + url + " Sekali bayar, tanpa tagihan otomatis.";
}

export default function MintaOrangTuaBayar({ planId, harga, className = "" }: { planId: string; harga: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [info, setInfo] = useState("");

  const buat = useCallback(async () => {
    setGalat(null);
    setInfo("");
    const lama = bacaTersimpan(planId);
    if (lama) { setUrl(lama); return; }
    setMemuat(true);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || d.ok === false) { setGalat(paymentErrorMessage(d.error || "CHECKOUT_FAILED", d.message)); return; }
      if (d.bypass) { setInfo(d.message || "Premium sudah aktif tanpa pembayaran."); return; }
      if (typeof d.redirectUrl === "string" && d.redirectUrl.startsWith("https://")) {
        try { localStorage.setItem(KUNCI, JSON.stringify({ planId, url: d.redirectUrl, at: Date.now() })); } catch { /* penuh */ }
        setUrl(d.redirectUrl);
        return;
      }
      setGalat(paymentErrorMessage("SNAP_UNAVAILABLE"));
    } catch {
      setGalat(paymentErrorMessage("NETWORK"));
    } finally {
      setMemuat(false);
    }
  }, [planId]);

  const salin = useCallback(async () => {
    if (!url) return;
    try { await navigator.clipboard.writeText(url); setInfo("Tautan disalin."); } catch { setInfo("Salin tautan secara manual."); }
  }, [url]);

  return (
    <div className={"pp-ortu " + className}>
      {!url ? (
        <button type="button" className="pp-btn pp-btn--ghost" onClick={buat} disabled={memuat} aria-busy={memuat}>
          {memuat ? <Loader2 size={18} className="pp-spin" aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}
          {memuat ? "Menyiapkan tautan…" : "Minta orang tua bayar"}
        </button>
      ) : (
        <div className="pp-ortu__siap" role="status">
          <p className="pp-ortu__judul">Tautan bayar siap</p>
          <p className="pp-small">Kirim ke orang tua. Premium aktif di akunmu setelah lunas.</p>
          <div className="pp-ortu__aksi">
            <a className="pp-btn pp-btn--wa" href={"https://wa.me/?text=" + encodeURIComponent(pesanOrangTua(harga, url))} target="_blank" rel="noopener noreferrer">
              <Send size={18} aria-hidden="true" /> Kirim lewat WhatsApp
            </a>
            <button type="button" className="pp-btn pp-btn--ghost" onClick={salin}>
              <Copy size={18} aria-hidden="true" /> Salin tautan
            </button>
          </div>
        </div>
      )}
      {galat && (
        <p className="pp-alert" role="alert"><AlertCircle size={18} aria-hidden="true" />{galat}</p>
      )}
      {info && <p className="pp-small" role="status">{info}</p>}
    </div>
  );
}
