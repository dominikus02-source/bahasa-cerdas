"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { Calendar, ArrowRight, User, BookOpen, Search, X } from "lucide-react";
import PageNavbar from "@/components/public/PageNavbar";
import PageFooter from "@/components/public/PageFooter";
import SafeMediaImage from "@/components/shared/safe-media-image";

type Article = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  coverImage: string | null;
  coverImageUrl: string | null;
  tags: string[];
  readCount: number;
  createdAt: string;
  publishedAt: string | null;
  authorName: string | null;
  authorRole: string | null;
  author: { id: string; fullName: string; avatar: string | null } | null;
};

export default function ArtikelPage() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");

  const requestId = useRef(0);
  const [failed, setFailed] = useState(false);
  const LIMIT = 12;

  const fetchArticles = useCallback(async (p: number, q: string) => {
    const current = ++requestId.current;
    setFailed(false);
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(p), limit: String(LIMIT) });
      if (q) params.set("q", q);

      const res = await fetch(`/api/artikel?${params}`);
      const json = await res.json();
      if (current !== requestId.current) return;
      if (!res.ok || !Array.isArray(json.items)) throw new Error();
      setArticles(json.items);
      setTotalPages(json.totalPages || 1);
      setTotal(json.total || 0);
    } catch {
      if (current !== requestId.current) return;
      setFailed(true);
      setArticles([]);
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchArticles(page, submittedQuery);
  }, [page, submittedQuery, fetchArticles]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedQuery(searchQuery.trim());
    setPage(1);
  };

  const handleReset = () => {
    setSearchQuery("");
    setSubmittedQuery("");
    setPage(1);
  };

  return (
    <div className="min-h-screen bg-bc-surface-2">
      <PageNavbar />
      <div className="max-w-5xl mx-auto px-4 py-10">
        <header className="mb-7 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-3xl font-extrabold tracking-tight text-bc-text sm:text-4xl">AKSARA</h1>
            <p className="mt-2 max-w-xl text-base text-bc-text-2">Baca cerita, esai, dan gagasan untuk mengajar bahasa Indonesia.</p>
          </div>
          <img src="/brand/dunia-aksi/aksara.webp" width={110} height={110} alt="" className="hidden sm:block" />
        </header>
        <div className="mb-8">
          <label htmlFor="aksara-query" className="mb-2 block text-sm font-semibold text-bc-text">
            Cari berdasarkan penulis, judul, atau isi ringkasan
          </label>
          <form onSubmit={handleSearch} role="search" className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-bc-text-3" size={18} />
              <input
                id="aksara-query" type="search"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Ketik nama penulis atau topik"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-bc-line text-sm focus:border-bc-info focus:ring-2 focus:ring-bc-info bg-bc-surface"
              />
            </div>
            <button
              type="submit"
              className="ui-btn ui-btn--primary min-h-11"
            >
              Cari Artikel
            </button>
          </form>
          {submittedQuery && (
            <div className="flex flex-wrap items-center gap-2 mt-3 [overflow-wrap:anywhere]">
              <span className="text-sm text-bc-text-3">
                Hasil pencarian <strong>{submittedQuery}</strong>
              </span>
              <button
                onClick={handleReset}
                className="text-xs text-bc-info font-semibold hover:underline flex items-center gap-1"
              >
                <X size={14} /> Tampilkan Semua
              </button>
            </div>
          )}
        </div>

        {/* Articles */}
        {loading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin w-8 h-8 border-2 border-bc-info border-t-transparent rounded-full" />
          </div>
        ) : failed ? (
          <div role="alert" className="py-10 text-center text-bc-text">
            <p>Artikel belum bisa dimuat. Periksa koneksi lalu coba lagi.</p>
            <button type="button" className="ui-btn ui-btn--secondary mt-3" onClick={() => fetchArticles(page, submittedQuery)}>Coba lagi</button>
          </div>
        ) : articles.length === 0 ? (
          <div className="text-center py-20 text-bc-text-3">
            <BookOpen size={48} className="mx-auto mb-3 text-slate-200" />
            <p>{submittedQuery ? "Tidak ada artikel yang cocok. Coba kata lain." : "Belum ada artikel."}</p>
          </div>
        ) : (
          <>
            <p className="text-sm text-bc-text-3 mb-6">{total} artikel ditemukan</p>
            <div className="flex flex-col gap-10">
              {articles.map((a, idx) => {
                const thumbnail = a.coverImageUrl || a.coverImage;
                const authorName = a.authorName || a.author?.fullName || "";
                const authorRoleStr = a.authorRole || "";
                return (
                  <Link key={a.id} href={`/artikel/${a.slug}`} className="block">
                    <article className={`bg-bc-surface rounded-2xl shadow-sm border border-bc-line hover:shadow-xl hover:border-bc-info transition-all ${idx === 0 ? "md:grid md:grid-cols-2" : ""}`}>
                      {thumbnail ? (
                        <div className={`${idx === 0 ? "aspect-video md:aspect-auto md:h-full md:min-h-[280px]" : "aspect-video"} bg-bc-surface-2 overflow-hidden`}>
                          <SafeMediaImage
                            src={thumbnail}
                            alt={a.title}
                            fallbackType="article"
                            className="hover:scale-105 transition-transform duration-500"
                            containerClassName="w-full h-full"
                          />
                        </div>
                      ) : (
                        <div className={`${idx === 0 ? "aspect-video md:aspect-auto md:h-full md:min-h-[280px]" : "aspect-video"} overflow-hidden`}>
                          <SafeMediaImage
                            src={null}
                            alt={a.title}
                            fallbackType="article"
                            containerClassName="w-full h-full"
                          />
                        </div>
                      )}
                      <div className="p-7 flex flex-col justify-center">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-bc-text-3 mb-3">
                          {a.tags?.slice(0, 2).map(t => (
                            <span key={t} className="px-2 py-0.5 bg-bc-tint text-bc-info rounded-full font-medium">{t}</span>
                          ))}
                          <span className="flex items-center gap-1"><Calendar size={12} /> {new Date(a.publishedAt ?? a.createdAt).toLocaleDateString("id")}</span>
                          <span className="flex items-center gap-1">{a.readCount} dibaca</span>
                        </div>
                        <h2 className={`font-bold text-bc-text hover:text-bc-info transition-colors ${idx === 0 ? "text-2xl" : "text-lg"} line-clamp-2`}>
                          {a.title}
                        </h2>
                        {a.excerpt && <p className="text-sm text-bc-text-3 mt-2 line-clamp-2">{a.excerpt}</p>}
                        <div className="flex items-center gap-2 mt-4 text-sm text-bc-text-3">
                          {authorName && (
                            <span className="flex items-center gap-1.5"><User size={14} /> {authorName}</span>
                          )}
                          {authorRoleStr && (
                            <span className="text-xs text-bc-text-3">{authorRoleStr}</span>
                          )}
                          <span className="ml-auto shrink-0 whitespace-nowrap text-bc-info font-semibold text-xs flex items-center gap-1">
                            Baca Artikel <ArrowRight size={12} />
                          </span>
                        </div>
                      </div>
                    </article>
                  </Link>
                );
              })}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-12">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                    page === 1
                      ? "bg-bc-surface-2 text-bc-text-3 cursor-not-allowed"
                      : "bg-bc-surface border border-bc-line text-bc-text-2 hover:border-bc-info"
                  }`}
                >
                  Sebelumnya
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    className={`w-10 h-10 rounded-xl text-sm font-medium transition-all ${
                      page === p
                        ? "bg-[var(--bc-aksi-cta)] text-[var(--bc-aksi-cta-text)]"
                        : "bg-bc-surface border border-bc-line text-bc-text-2 hover:border-bc-info"
                    }`}
                  >
                    {p}
                  </button>
                ))}
                <button
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                    page === totalPages
                      ? "bg-bc-surface-2 text-bc-text-3 cursor-not-allowed"
                      : "bg-bc-surface border border-bc-line text-bc-text-2 hover:border-bc-info"
                  }`}
                >
                  Berikutnya
                </button>
              </div>
            )}
          </>
        )}
      </div>
      <PageFooter />
    </div>
  );
}
