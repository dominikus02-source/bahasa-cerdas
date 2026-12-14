"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

interface Item {
  id: string;
  paketId: string;
  judul: string;
  jenis: string;
  percobaan: number;
  persentase: number | null;
  predikat: string | null;
  selesaiPada: string | null;
}

export default function RiwayatSimulasiPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/murid/simulasi/riwayat")
      .then((res) => res.json())
      .then((body) => {
        const data = body.data ?? body;
        setItems(Array.isArray(data.items) ? data.items : []);
      })
      .catch(() => setError("Gagal memuat riwayat"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <Link href="/murid/simulasi/tka" className="mb-4 inline-flex min-h-11 items-center gap-1 text-bc-small text-bc-text-2">
        <ArrowLeft className="h-4 w-4" />
        Kembali
      </Link>
      <h1 className="text-bc-h2 font-bold text-bc-text">Riwayat hasil</h1>
      <p className="mt-1 text-bc-small text-bc-text-2">Simulasi TKA dan UKBI yang sudah kamu selesaikan.</p>

      {loading && <p className="mt-6 text-bc-small text-bc-text-3">Memuat...</p>}
      {error && <p className="mt-6 text-bc-small text-bc-danger">{error}</p>}
      {!loading && !error && items.length === 0 && (
        <p className="mt-6 text-bc-small text-bc-text-2">Belum ada hasil.</p>
      )}
      <ul className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item.id} className="rounded-bc-card border border-bc-line bg-bc-surface p-4">
            <p className="text-bc-small text-bc-text-3">{item.jenis.includes("UKBI") ? "UKBI" : "TKA"} · Percobaan {item.percobaan}</p>
            <p className="font-semibold text-bc-text">{item.judul}</p>
            <p className="mt-1 text-bc-small text-bc-text-2">
              {item.predikat || (item.persentase != null ? `Nilai ${Math.round(item.persentase)}` : "Selesai")}
              {item.selesaiPada ? ` · ${new Date(item.selesaiPada).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}` : ""}
            </p>
            <Link href={`/kompetisi/${item.paketId}/hasil`} className="mt-2 inline-flex min-h-11 items-center text-bc-small font-semibold text-bc-accent-strong">
              Lihat hasil
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
