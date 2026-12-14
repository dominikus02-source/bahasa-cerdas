"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";

interface ReviewItem {
  questionId: string;
  section: string;
  prompt: string;
  options: { id: string; text: string }[];
  selected: string;
  correct: string;
  isCorrect: boolean | null;
  explanation: string | null;
  constructed: boolean;
}

interface Payload {
  murid: { id: string; nama: string };
  paket: { id: string; title: string; type: string } | null;
  attemptNumber: number;
  percentage: number | null;
  sectionScores: Record<string, { benar?: number; total?: number; constructed?: boolean }> | null;
  review: ReviewItem[];
}

export default function TinjauanMuridPage() {
  const params = useSearchParams();
  const murid = params.get("murid") || "";
  const paket = params.get("paket") || "";
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!murid || !paket) {
      setError("Tautan tinjauan tidak lengkap.");
      setLoading(false);
      return;
    }
    let active = true;
    fetch(`/api/guru/simulasi/tinjauan?murid=${encodeURIComponent(murid)}&paket=${encodeURIComponent(paket)}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || "Gagal memuat");
        return body as Payload;
      })
      .then((body) => {
        if (active) setData(body);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [murid, paket]);

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-3 py-4 sm:px-4">
      <Link href="/guru/evaluasi-simulasi" className="inline-flex items-center gap-1.5 text-sm text-bc-text-2">
        <ArrowLeft className="h-4 w-4" />
        Kembali ke evaluasi
      </Link>
      {loading && <p className="text-sm text-bc-text-2">Memuat tinjauan...</p>}
      {error && (
        <p className="rounded-bc-tile border border-bc-line bg-bc-danger-soft p-4 text-sm text-bc-danger" role="alert">
          {error}
        </p>
      )}
      {data && (
        <>
          <header>
            <p className="text-bc-small font-semibold text-bc-text-3">Tinjauan jawaban murid</p>
            <h1 className="text-bc-h3 text-bc-text">{data.murid.nama}</h1>
            <p className="text-sm text-bc-text-2">
              {data.paket?.title || "Latihan"} · percobaan {data.attemptNumber}
              {data.percentage != null ? ` · ${data.percentage.toFixed(0)}%` : ""}
            </p>
          </header>
          {data.sectionScores && (
            <section className="rounded-bc-card border border-bc-line bg-bc-surface p-4 shadow-bc-1">
              <h2 className="mb-2 text-sm font-bold text-bc-text">Skor per bagian</h2>
              <ul className="space-y-1">
                {Object.entries(data.sectionScores).map(([name, score]) => (
                  <li key={name} className="flex justify-between text-sm text-bc-text-2">
                    <span>{name}</span>
                    <span className="font-semibold text-bc-text">
                      {score.constructed ? "Uraian" : `${score.benar ?? 0}/${score.total ?? 0}`}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="space-y-4">
            {data.review.map((item, index) => (
              <article key={item.questionId} className="rounded-bc-card border border-bc-line bg-bc-surface p-4">
                <p className="text-bc-small font-semibold text-bc-text-3">{item.section} · Soal {index + 1}</p>
                <p className="mt-1 text-sm text-bc-text">{item.prompt}</p>
                {item.constructed ? (
                  <p className="mt-2 text-sm text-bc-text-2">Jawaban uraian dinilai terpisah.</p>
                ) : (
                  <p className={`mt-2 text-sm font-semibold ${item.isCorrect ? "text-bc-accent-strong" : "text-bc-danger"}`}>
                    {item.isCorrect ? "Benar" : "Belum tepat"}
                  </p>
                )}
                {item.options.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {item.options.map((option) => {
                      const picked = item.selected.split(/[,|]/).map((p) => p.trim()).includes(option.id);
                      const key = item.correct.split(/[,|]/).map((p) => p.trim()).includes(option.id);
                      return (
                        <li key={option.id} className={`rounded-bc-sm px-2 py-1 text-sm ${key ? "bg-bc-accent-soft text-bc-accent-strong" : picked ? "bg-bc-danger-soft text-bc-danger" : "text-bc-text-2"}`}>
                          {option.text}
                          {key ? " · kunci" : ""}
                          {picked ? " · pilihan murid" : ""}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {item.explanation && <p className="mt-2 text-sm text-bc-text-2">{item.explanation}</p>}
              </article>
            ))}
            {data.review.length === 0 && (
              <p className="text-sm text-bc-text-2">Rincian butir belum tersimpan pada percobaan ini.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
