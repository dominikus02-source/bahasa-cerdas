"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Gamepad2, Library, BookOpenCheck, ChevronRight, ClipboardList, FileCheck, GraduationCap,
  Megaphone, MessageCircle, PenLine, School, Search, Sparkles, Target, TrendingUp,
} from "lucide-react";
import { Card } from "@/components/ui/card";

const sections = [
  {
    title: "Kelas dan aktivitas",
    items: [
      { href: "/arena/tugas", label: "Tugas", detail: "Periksa tugas dan tenggat dari guru.", icon: ClipboardList, tags: "pr kuis pekerjaan rumah" },
      { href: "/murid/gabung-kelas", label: "Kelas saya", detail: "Buka kelas atau gabung dengan kode.", icon: School, tags: "gabung kelas kelasku" },
      { href: "/murid/pengumuman", label: "Pengumuman", detail: "Baca kabar terbaru dari guru.", icon: Megaphone, tags: "info pemberitahuan" },
      { href: "/arena/materi", label: "Materi dari guru", detail: "Buka bahan belajar yang dibagikan di kelas.", icon: Library, tags: "pelajaran" },
      { href: "/arena/chat", label: "Obrolan", detail: "Buka percakapan dengan teman.", icon: MessageCircle, tags: "chat pesan diskusi" },
      { href: "/arena", label: "Arena", detail: "Pilih gim bahasa untuk dimainkan.", icon: Gamepad2, tags: "permainan game" },
    ],
  },
  {
    title: "Belajar mandiri",
    items: [
      { href: "/arena/jalur-cerdas", label: "Jalur Cerdas", detail: "Pilih materi dan lanjutkan latihan per unit.", icon: BookOpenCheck, tags: "pelajaran modul" },
      { href: "/murid/mentor", label: "NARA Mentor", detail: "Cari tahu kemampuan yang perlu kamu latih.", icon: Sparkles, tags: "saran rekomendasi" },
      { href: "/murid/simulasi/ukbi", label: "Simulasi UKBI", detail: "Berlatih untuk Uji Kemahiran Berbahasa Indonesia.", icon: GraduationCap, tags: "tes ujian" },
      { href: "/murid/simulasi/tka", label: "Simulasi TKA", detail: "Coba soal Tes Kemampuan Akademik.", icon: Target, tags: "ujian" },
    ],
  },
  {
    title: "Hasil, bacaan, dan karya",
    items: [
      { href: "/murid/progresku", label: "Progres belajar", detail: "Lihat perkembangan kemampuanmu.", icon: TrendingUp, tags: "statistik kemajuan" },
      { href: "/murid/dokumen-latihan", label: "Hasil latihan", detail: "Buka kembali hasil latihan dan ujian.", icon: FileCheck, tags: "dokumen riwayat nilai sertifikat" },
      { href: "/artikel", label: "AKSARA", detail: "Baca artikel tentang bahasa dan sastra.", icon: Library, tags: "bacaan literasi" },
      { href: "/murid/karya", label: "Karya", detail: "Buka koleksi tulisanmu.", icon: PenLine, tags: "menulis puisi cerita" },
    ],
  },
];

export default function BelajarPage() {
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase().split(/\s+/);
  const groups = sections.map(section => ({
    ...section,
    items: section.items.filter(item => {
      const text = [section.title, item.label, item.detail, item.tags].join(" ").toLowerCase();
      return words.every(word => text.includes(word));
    }),
  })).filter(section => section.items.length);
  const count = groups.reduce((total, section) => total + section.items.length, 0);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 text-bc-text">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Belajar</h1>
        <label className="flex min-h-12 items-center gap-2 rounded-xl border border-bc-line bg-bc-surface px-3 focus-within:ring-2 focus-within:ring-bc-violet sm:w-80">
          <Search aria-hidden className="h-5 w-5 shrink-0 text-bc-text-2" />
          <input value={query} type="search" aria-label="Cari menu belajar" placeholder="Cari tugas, materi, atau hasil"
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => { if (event.key === "Escape") setQuery(""); }}
            className="min-h-11 w-full min-w-0 bg-transparent text-base placeholder:text-bc-text-2" />
        </label>
      </div>
      <p role="status" className={count ? "sr-only" : "text-sm text-bc-text-2"}>
        {count ? count + " menu tersedia" : "Menu tidak ditemukan. Coba kata lain atau hapus pencarian."}
      </p>
      {groups.map(section => (
        <section key={section.title} aria-label={section.title}>
          <h2 className="mb-3 text-lg font-semibold">{section.title}</h2>
          <Card variant="flat" pad={false} className="grid grid-cols-1 gap-px overflow-hidden border border-bc-line bg-bc-line lg:grid-cols-2">
            {section.items.map(({ href, label, detail, icon: Icon }) => (
              <Link key={href} href={href} prefetch={false}
                className="group flex min-w-0 items-center gap-3 bg-bc-surface p-4 hover:bg-bc-tint focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-bc-violet">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-bc-violet-soft text-bc-violet">
                  <Icon aria-hidden size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{label}</span>
                  <span className="mt-0.5 block text-sm leading-5 text-bc-text-2">{detail}</span>
                </span>
                <ChevronRight size={18} aria-hidden className="shrink-0 text-bc-text-2 group-hover:text-bc-violet" />
              </Link>
            ))}
          </Card>
        </section>
      ))}
    </div>
  );
}
