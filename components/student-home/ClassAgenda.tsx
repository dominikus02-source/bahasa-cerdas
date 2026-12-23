"use client";

import Link from "next/link";
import { CalendarClock, ChevronRight, Megaphone } from "lucide-react";
import { cardClass } from "@/components/ui/card";
import { useHomeData } from "./home-data";

const deadline = new Intl.DateTimeFormat("id-ID", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  timeZone: "Asia/Jakarta", hourCycle: "h23",
});

/** Tampilkan tugas yang dipilih di Ruang Tugas tanpa memulai kuis atau penghitung waktu. */
export function ClassAgenda() {
  const { summary, summaryFailed } = useHomeData();
  if (!summary || summaryFailed) return null;
  const rows = summary.tugas?.slice(0, 2) ?? [];
  const notice = summary.pengumuman?.[0];
  if (!rows.length && !notice) return null;
  const Icon = rows.length ? CalendarClock : Megaphone;
  return (
    <section aria-label="Dari kelasmu" className={cardClass({ variant: "flat", pad: false, className: "min-w-0 p-4 sm:p-5" })}>
      <h2 className="flex items-center gap-2 text-sm font-bold text-bc-text">
        <Icon size={20} className="shrink-0 text-bc-accent-strong" aria-hidden />
        {rows.length ? "Tugas yang belum selesai" : "Pengumuman kelas terbaru"}
      </h2>
      {rows.length ? (
        <ul className="mt-1 divide-y divide-bc-line">
          {rows.map(row => {
            const date = row.tenggat ? new Date(row.tenggat) : null;
            const key = (row.jenis === "KUIS" ? "quiz-" : "book-") + row.id;
            return (
              <li key={key}>
                <Link href={"/arena/tugas?fokus=" + encodeURIComponent(key)} prefetch={false}
                  className="flex min-h-12 items-center justify-between gap-2 rounded-bc-sm py-3 hover:bg-bc-surface-2 focus-visible:outline-2 focus-visible:outline-bc-info">
                  <span className="min-w-0 space-y-1 text-sm [overflow-wrap:anywhere]">
                    <span className="block font-semibold text-bc-text">{row.judul}</span>
                    <span className="block text-xs text-bc-text-2">
                      {row.jenis === "KUIS" ? "Kuis" : "Tugas buku"} · {date && Number.isFinite(date.getTime()) ? (
                        <time dateTime={date.toISOString()}>Tenggat {deadline.format(date)} WIB</time>
                      ) : "Tanpa tenggat"}
                    </span>
                  </span>
                  <ChevronRight aria-hidden size={18} className="shrink-0 text-bc-text-2" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : notice ? (
        <Link href="/murid/pengumuman" prefetch={false} className="flex min-h-12 items-center justify-between gap-2 text-sm text-bc-text-2 [overflow-wrap:anywhere]">
          {notice.judul} · {notice.guru}<ChevronRight aria-hidden size={18} className="shrink-0" />
        </Link>
      ) : null}
    </section>
  );
}
