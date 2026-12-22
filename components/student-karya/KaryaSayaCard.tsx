"use client"

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { FileText, Heart, Eye, Star, Loader2 } from "lucide-react";

interface MyKarya {
  id: string;
  title: string;
  type: string;
  likesCount: number;
  viewsCount: number;
  isFeatured: boolean;
}

/**
 * KaryaSayaCard — ringkasan "Karya Saya" di halaman Panggung Karya.
 * Data diambil dari /api/siswa/user/karya (karya milik user, read-only).
 * Hanya presentation — tidak ada logic/API baru.
 */
export default function KaryaSayaCard() {
  const [karya, setKarya] = useState<MyKarya[] | null>(null);
  const [error, setError] = useState(false);

  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let current = true;
    fetch("/api/siswa/user/karya")
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!Array.isArray(data?.karya)) throw new Error();
        if (current) setKarya(data.karya);
      })
      .catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [attempt]);

  const [query, setQuery] = useState("");
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const words = query.trim().toLowerCase().split(/\s+/);
  const results = (karya ?? []).filter(item => (!featuredOnly || item.isFeatured) && words.every(word =>
    [item.title || "Tanpa judul", item.type].join(" ").toLowerCase().includes(word)));
  const total = karya?.length ?? 0;
  const likes = karya?.reduce((a, k) => a + (k.likesCount || 0), 0) ?? 0;
  const views = karya?.reduce((a, k) => a + (k.viewsCount || 0), 0) ?? 0;
  const featured = karya?.filter((k) => k.isFeatured).length ?? 0;

  return (
    <section
      id="karya-saya"
      className="scroll-mt-24 rounded-2xl border border-bc-line bg-bc-surface p-5 md:p-6"
    >
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-0">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-bc-text">
            <FileText size={17} className="text-violet-500 dark:text-violet-300" />
            Karya Saya
          </h2>
          {error ? (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <p role="alert" className="text-sm text-bc-text-2">Daftar karya belum bisa dimuat.</p>
              <Button type="button" variant="secondary" onClick={() => {
                setError(false);
                setAttempt(n => n + 1);
              }}>Coba lagi</Button>
            </div>
          ) : karya === null ? (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-bc-text-3">
              <Loader2 size={12} className="animate-spin" /> Memuat karya...
            </p>
          ) : total === 0 ? (
            <p className="mt-2 text-sm text-bc-text-2">Belum ada tulisan. Pilih “Buat Karya” untuk mulai menulis.</p>
          ) : (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-bc-text-3">
              <span className="inline-flex items-center gap-1 font-semibold text-bc-text-2">
                <FileText size={12} /> {total} karya terbaru
              </span>
              <span className="inline-flex items-center gap-1">
                <Heart size={12} className="text-rose-400" /> {likes} suka
              </span>
              <span className="inline-flex items-center gap-1">
                <Eye size={12} /> {views} dilihat
              </span>
              {featured > 0 && (
                <span className="inline-flex items-center gap-1 text-bc-warning">
                  <Star size={12} fill="currentColor" /> {featured} unggulan
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      {karya && total > 0 && (
        <>
          {featured > 0 && (
            <Button type="button" size="sm" className="mt-3" aria-pressed={featuredOnly}
              variant={featuredOnly ? "soft" : "secondary"} onClick={() => {
                setFeaturedOnly(value => !value); setExpanded(false);
              }}>Hanya karya unggulan</Button>
          )}
          {total > 3 && (
            <label className="mt-4 block text-sm font-semibold text-bc-text">
              Cari di {total} karya terbaru
              <input type="search" value={query} onChange={event => { setQuery(event.target.value); setExpanded(false); }}
                className="mt-2 block min-h-11 w-full rounded-xl border border-bc-line bg-bc-surface px-3 text-base font-normal focus-visible:ring-2 focus-visible:ring-bc-info"
                placeholder="Judul atau jenis tulisan" />
            </label>
          )}
          {query.trim() && <p className="mt-2 text-sm text-bc-text-2" role="status">
            {results.length ? results.length + " karya ditemukan" : "Tidak ada karya yang cocok. Coba kata lain."}
          </p>}
          <ul id="daftar-karya-saya" className="mt-4 divide-y divide-bc-line border-t border-bc-line">
            {results.slice(0, expanded ? results.length : 3).map(item => (
              <li key={item.id}>
                <Link href={`/murid/karya/${item.id}`} prefetch={false}
                  className="flex min-h-12 items-center gap-3 py-3 text-sm hover:underline">
                  <span className="min-w-0 flex-1 font-semibold text-bc-text [overflow-wrap:anywhere]">{item.title || "Tanpa judul"}
                    <span className="mt-1 block text-xs font-normal text-bc-text-2">
                      {item.type.replace(/_/g, " ").toLowerCase()} · {item.likesCount} suka{item.isFeatured ? " · Unggulan" : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-bc-text-2">{item.viewsCount ?? 0} dilihat</span>
                </Link>
              </li>
            ))}
          </ul>
          {results.length > 3 && (
            <Button type="button" variant="secondary" aria-controls="daftar-karya-saya"
              aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
              {expanded ? "Tampilkan lebih sedikit" : "Lihat " + (results.length - 3) + " karya lainnya"}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
