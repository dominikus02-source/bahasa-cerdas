"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { Search, ShoppingBag, Download, ChevronRight, BookOpen, FileText, Presentation, ClipboardList, Video, File } from "lucide-react";

const TYPES = [
  { value: "", label: "Semua" },
  { value: "RPP", label: "RPP & Perangkat" },
  { value: "MODUL", label: "Modul & Materi" },
  { value: "SOAL", label: "Bank Soal" },
  { value: "PPT", label: "PPT & Presentasi" },
  { value: "MEDIA", label: "Media Pembelajaran" },
];

const SORT_OPTIONS = [
  { value: "popular", label: "Paling relevan" },
  { value: "newest", label: "Terbaru" },
  { value: "price_asc", label: "Harga terendah" },
];

const TYPE_ICONS: Record<string, any> = { RPP: BookOpen, MODUL: FileText, PPT: Presentation, SOAL: ClipboardList, VIDEO: Video, EBOOK: BookOpen, ADMINISTRASI: File, LAINNYA: File };

type Item = {
  id: string;
  title: string;
  type: string;
  price: number;
  description?: string | null;
  images?: string;
  downloads: number;
  seller?: { fullName: string } | null;
};

export default function MarketplaceClient({ initialItems }: { initialItems: Item[] }) {
  useEffect(() => {
    // Alihkan tautan Publikasi lama, tanpa mengalihkan pengunjung Toko Karya.
    const redirectLegacyPublications = () => {
      if (window.location.hash === "#publikasi") {
        window.location.replace("https://publikasi.bahasacerdas.com/");
      }
    };

    redirectLegacyPublications();
    window.addEventListener("hashchange", redirectLegacyPublications);
    return () => window.removeEventListener("hashchange", redirectLegacyPublications);
  }, []);

  const [items] = useState<Item[]>(initialItems);
  const [type, setType] = useState("");
  const [sort, setSort] = useState("popular");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    let result = [...items];

    if (search) {
      const q = search.toLowerCase();
      result = result.filter((i) => i.title.toLowerCase().includes(q));
    }

    if (type) {
      if (type === "MEDIA") {
        result = result.filter((i) => ["VIDEO", "EBOOK", "ADMINISTRASI", "LAINNYA"].includes(i.type));
      } else {
        result = result.filter((i) => i.type === type);
      }
    }

    result.sort((a, b) => {
      if (sort === "popular") return b.downloads - a.downloads;
      if (sort === "price_asc") return a.price - b.price;
      if (sort === "price_desc") return b.price - a.price;
      return 0;
    });

    return result;
  }, [items, search, type, sort]);

  return (
    <div className="min-h-screen">
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Hero */}
        <div className="bg-gradient-to-r from-primary/5 via-primary/10 to-primary/5 rounded-2xl border border-primary/10 px-6 py-8 mb-8">
          <h2 className="text-3xl font-bold text-bc-text mb-2">Toko Karya</h2>
          <p className="text-bc-text-3">
            RPP, modul, soal, dan media ajar dari guru Bahasa Indonesia. Beli sekali, pakai selama.
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 mb-8">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-bc-text-3" size={18} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-bc-line text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
              placeholder="Cari RPP, modul, soal, atau topik..."
            />
          </div>
          <select
            aria-label="Filter jenis karya"
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="rounded-xl border border-bc-line px-4 py-2.5 text-sm bg-bc-surface focus:border-primary focus:outline-none"
          >
            {TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
          <select
            aria-label="Urutkan karya"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-xl border border-bc-line px-4 py-2.5 text-sm bg-bc-surface focus:border-primary focus:outline-none"
          >
            {SORT_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>

        {/* Results */}
        {filtered.length === 0 ? (
          <div className="text-center py-20">
            <ShoppingBag size={48} className="mx-auto text-bc-text-3/40" />
            <p className="text-bc-text-3 mt-3">
              {items.length === 0
                ? "Toko Karya sedang dikurasi. Produk akan tampil setelah diverifikasi."
                : "Tidak ada karya yang cocok dengan pencarian Anda."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filtered.map((item: any) => {
              const imgs = (() => { try { return JSON.parse(item.images || "[]"); } catch { return []; } })();
              return (
                <Link key={item.id} href={`/marketplace/${item.id}`} className="group">
                  <div className="bg-bc-surface rounded-2xl border border-bc-line overflow-hidden hover:shadow-xl hover:border-primary/20 transition-all h-full flex flex-col">
                    <div className="h-32 bg-bc-surface-2 flex items-center justify-center overflow-hidden">
                      {imgs[0] ? (
                        <img src={imgs[0]} alt="" className="w-full h-full object-contain group-hover:scale-110 transition-transform duration-500 p-2" />
                      ) : (() => { const Icon = TYPE_ICONS[item.type] || ShoppingBag; return <Icon size={32} className="text-bc-text-3/40" />; })()
                      }
                    </div>
                    <div className="p-4 flex-1 flex flex-col">
                      <span className="text-[10px] px-2 py-0.5 bg-primary-light text-primary rounded-full font-medium w-fit mb-2">
                        {item.type === "MEDIA" ? "Media Pembelajaran" : TYPES.find((t) => t.value === item.type)?.label || item.type}
                      </span>
                      <h3 className="font-semibold text-bc-text text-sm line-clamp-2 group-hover:text-primary transition-colors">
                        {item.title}
                      </h3>
                      {item.seller && (
                        <p className="text-xs text-bc-text-3 mt-1">oleh {item.seller.fullName}</p>
                      )}
                      <div className="mt-auto pt-3 flex items-center justify-between border-t border-bc-line">
                        <span className="text-base font-bold text-bc-text">
                          {item.price > 0 ? `Rp ${item.price.toLocaleString("id")}` : "Gratis"}
                        </span>
                        <span className="text-[10px] text-bc-text-3 flex items-center gap-1">
                          <Download size={10} /> {item.downloads}
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
