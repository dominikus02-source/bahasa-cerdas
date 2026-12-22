import RuangBaca from "@/components/shared/RuangBaca";
import { hitungKata } from "@/lib/artikel/hitung-kata";
import { db } from "@/lib/db";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, Calendar, Clock, User } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import PageNavbar from "@/components/public/PageNavbar";
import PageFooter from "@/components/public/PageFooter";
import ShareButton from "@/components/shared/ShareButton";
import ArticleCoverLightbox from "@/components/shared/ArticleCoverLightbox";
import { isKaryaBerbaris, preserveLeadingIndentation } from "@/lib/artikel/preserve-indentation";

export const revalidate = 600;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    const artikel = await db.artikel.findUnique({
      where: { slug, isPublished: true },
      select: { title: true, excerpt: true, coverImage: true, tags: true, coverImageCredit: true },
    });
    if (!artikel) return { title: "Artikel Tidak Ditemukan", robots: { index: false } };
    const url = `/artikel/${encodeURIComponent(slug)}`;
    return {
      title: artikel.title,
      description: artikel.excerpt || `Baca artikel ${artikel.title} di BahasaCerdas.`,
      alternates: { canonical: url },
      keywords: [...(artikel.tags || []), "Bahasa Indonesia", "pendidikan", "artikel"],
      openGraph: {
        title: artikel.title,
        description: artikel.excerpt || undefined,
        type: "article",
        url,
        images: artikel.coverImage ? [{ url: artikel.coverImage, width: 1200, height: 630 }] : undefined,
      },
      twitter: {
        card: "summary_large_image",
        title: artikel.title,
        description: artikel.excerpt || undefined,
        images: artikel.coverImage ? [artikel.coverImage] : undefined,
      },
    };
  } catch {
    return { title: "Artikel — BahasaCerdas" };
  }
}

export default async function ArtikelDetailPage({ params }: Props) {
  const { slug } = await params;
  let artikel: any = null;
  try {
    artikel = await db.artikel.findUnique({
      where: { slug, isPublished: true },
      select: {
        id: true, title: true, slug: true, content: true, excerpt: true,
        coverImage: true, coverImageCredit: true, tags: true, articleType: true, readCount: true, createdAt: true, updatedAt: true, publishedAt: true,
        author: { select: { id: true, fullName: true, avatar: true } },
      },
    });
  } catch {}

  if (!artikel) {
    return (
      <div className="min-h-screen bg-bc-bg">
        <PageNavbar />
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-bc-text">Artikel tidak ditemukan</h1>
            <Link href="/artikel" className="mt-4 inline-block text-red-600 dark:text-red-400 font-semibold hover:underline">Lihat semua artikel →</Link>
          </div>
        </div>
      </div>
    );
  }

  try { await db.artikel.update({ where: { id: artikel.id }, data: { readCount: { increment: 1 } } }); } catch {}

  return (
    <div className="min-h-screen bg-bc-bg">
      <PageNavbar />
      {/* PageNavbar is fixed, so the page owns the offset. py-12 was not enough
          to clear it: the back link landed underneath the header and could not
          be clicked, and the cover image sat cramped against it. Matches the
          spacing the other public pages already use. */}
      <div className="max-w-3xl mx-auto w-full min-w-0 px-4 pt-28 pb-12">
        <Link href="/artikel" className="inline-flex items-center gap-1 text-sm text-bc-text-3 hover:text-red-600 mb-8 transition-colors">
          <ArrowLeft size={16} /> Kembali ke AKSARA
        </Link>

        <article className="min-w-0">
          <ArticleCoverLightbox
            src={artikel.coverImage}
            title={artikel.title}
          />
          {artikel.coverImageCredit && (
            <p className="text-xs text-bc-text-3 mt-1 mb-8">Foto: {artikel.coverImageCredit}</p>
          )}

          <div className="flex flex-wrap items-center gap-3 text-xs text-bc-text-3 mb-4">
            {artikel.author?.fullName && (
              <Link href={`/profile/${artikel.author.id}`} className="flex items-center gap-1.5 bg-bc-surface-2 px-3 py-1 rounded-full hover:bg-bc-line-strong transition-colors">
                <User size={12} /> {artikel.author.fullName}
              </Link>
            )}
            <span className="flex items-center gap-1"><Calendar size={12} /> {new Date(artikel.publishedAt ?? artikel.createdAt).toLocaleDateString("id", { day: "numeric", month: "long", year: "numeric" })}</span>
            <span className="flex items-center gap-1"><Clock size={12} /> {artikel.readCount} dibaca</span>
          </div>

          <h1 className="[overflow-wrap:anywhere] text-3xl md:text-4xl font-extrabold text-bc-text leading-tight mb-6">{artikel.title}</h1>

          {artikel.tags?.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-8">
              {artikel.tags.map((t: string) => (
                <span key={t} className="text-xs px-3 py-1 bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300 rounded-full font-medium">{t}</span>
              ))}
            </div>
          )}

          {/* Indentasi baris dipertahankan sebagai teks (NBSP), bukan blok kode — lihat
              lib/artikel/preserve-indentation.ts. HTML mentah tetap tidak dirender (tanpa plugin raw). */}
          <RuangBaca words={hitungKata(artikel.content)}>
          <div className={`w-full min-w-0 bg-bc-surface rounded-2xl p-4 sm:p-6 md:p-8 border border-bc-line shadow-sm artikel-content${isKaryaBerbaris(artikel.articleType, artikel.tags) ? " artikel-content--berbaris" : ""}`}>
            <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>{preserveLeadingIndentation(artikel.content)}</ReactMarkdown>
          </div>
          </RuangBaca>

          <div className="mt-8 pt-6 border-t border-bc-line flex flex-wrap gap-3 items-center justify-between">
            <Link href="/artikel" className="text-sm text-red-600 dark:text-red-400 font-semibold hover:underline flex items-center gap-1">
              <ArrowLeft size={14} /> Bacaan lain
            </Link>
            <div className="flex items-center gap-4">
              <ShareButton url={`/artikel/${artikel.slug}`} title={artikel.title} />
              <span className="text-xs text-bc-text-3">{artikel.readCount} kali dibaca</span>
            </div>
          </div>
        </article>
      </div>
      <PageFooter />
    </div>
  );
}
