"use client";

import Link from "next/link";
import { CalendarClock, ChevronRight, Megaphone } from "lucide-react";
import { cardClass } from "@/components/ui/card";
import { useHomeData } from "./home-data";

const deadline = new Intl.DateTimeFormat("id-ID", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  timeZone: "Asia/Jakarta", hourCycle: "h23",
});

/** Satu pintasan ke daftar tugas, tanpa menggandakan permintaan data atau tombol mulai. */
export function ClassAgenda() {
  const { summary, summaryFailed } = useHomeData();
  if (!summary || summaryFailed) return null;

  const rows = summary.tugas?.slice(0, 2) ?? [];
  const notice = summary.pengumuman?.[0];
  if (!rows.length && !notice) return null;

  const Icon = rows.length ? CalendarClock : Megaphone;
  return (
    <section aria-label="Dari kelasmu">
      <Link
        href={rows.length ? "/arena/tugas" : "/murid/pengumuman"}
        prefetch={false}
        className={cardClass({ variant: "flat", pad: false, interactive: true, className: "flex min-w-0 items-start gap-3 p-4 focus-visible:outline-2 focus-visible:outline-bc-info sm:p-5" })}
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-bc-icon bg-bc-accent-soft text-bc-accent-strong">
          <Icon aria-hidden size={21} />
        </span>
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <h2 className="text-sm font-bold text-bc-text">
            {rows.length ? "Tugas yang belum selesai" : "Pengumuman kelas terbaru"}
          </h2>
          {rows.length ? (
            <ul className="mt-2 divide-y divide-bc-line">
              {rows.map((row) => {
                const date = row.tenggat ? new Date(row.tenggat) : null;
                return (
                  <li key={`${row.jenis}-${row.id}`} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 first:pt-0 last:pb-0">
                    <span className="min-w-0 text-sm font-semibold text-bc-text">{row.judul}</span>
                    {date && Number.isFinite(date.getTime()) ? (
                      <time dateTime={date.toISOString()} className="text-xs text-bc-text-2">Tenggat {deadline.format(date)} WIB</time>
                    ) : <span className="text-xs text-bc-text-2">Tanpa tenggat</span>}
                  </li>
                );
              })}
            </ul>
          ) : notice ? (
            <p className="mt-1 text-sm text-bc-text-2">{notice.judul} · {notice.guru}</p>
          ) : null}
        </div>
        <ChevronRight aria-hidden size={18} className="mt-1 shrink-0 text-bc-text-2" />
      </Link>
    </section>
  );
}
