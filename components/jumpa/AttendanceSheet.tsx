"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Download, FileSpreadsheet, Share2 } from "lucide-react";
import type { MeetingAttendance } from "@/lib/jumpa/attendance";
import { ATTENDANCE_LABEL, type AttendanceStatus } from "@/lib/jumpa/attendance-status";
import JumpaLogo from "./JumpaLogo";

const FILTERS: Array<{ id: "semua" | AttendanceStatus; label: string }> = [
  { id: "semua", label: "Semua" },
  { id: "TERLAMBAT", label: "Terlambat" },
  { id: "TIDAK_HADIR", label: "Tidak hadir" },
  { id: "IZIN", label: "Izin" },
];

const TONE: Record<AttendanceStatus, string> = {
  HADIR: "success",
  TERLAMBAT: "warning",
  SEBAGIAN: "warning",
  TIDAK_HADIR: "danger",
  IZIN: "info",
  SAKIT: "info",
};

export default function AttendanceSheet({ initial, backHref }: { initial: MeetingAttendance; backHref: string }) {
  const [sheet, setSheet] = useState(initial);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("semua");
  const [busy, setBusy] = useState<string | null>(null);
  const rows = useMemo(() => (filter === "semua" ? sheet.rows : sheet.rows.filter((r) => r.status === filter)), [filter, sheet.rows]);
  const when = sheet.scheduledAt ?? sheet.startedAt;

  const correct = async (userId: string, status: AttendanceStatus) => {
    setBusy(userId);
    try {
      const res = await fetch(`/api/jumpa/absensi/${encodeURIComponent(sheet.code)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, status }),
      });
      if (res.ok) setSheet(await res.json());
    } finally {
      setBusy(null);
    }
  };

  const share = async () => {
    const url = window.location.href;
    if (navigator.share) await navigator.share({ title: `Absensi ${sheet.title}`, url }).catch(() => undefined);
    else await navigator.clipboard.writeText(url).catch(() => undefined);
  };

  return (
    <main className="jumpa-absen mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col gap-4 px-4 pb-8 pt-5">
      <header className="flex items-center gap-3">
        <JumpaLogo size={36} />
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[.14em] text-bc-text-3">Absensi JUMPA</p>
          <h1 className="truncate text-2xl font-extrabold text-bc-text">{sheet.place ?? sheet.title}</h1>
          <p className="text-sm text-bc-text-2">{sheet.title}{when ? ` · ${new Date(when).toLocaleString("id-ID", { weekday: "long", hour: "2-digit", minute: "2-digit" })}` : ""}</p>
        </div>
      </header>

      <section className="rounded-bc-card border border-bc-line bg-bc-surface p-4 shadow-bc-depth">
        <div className="flex items-center gap-4">
          <div className="jumpa-donut" style={{ ["--p" as string]: String(sheet.percent) }} aria-label={`Kehadiran ${sheet.percent} persen`}>
            <strong>{sheet.percent}%</strong>
          </div>
          <dl className="grid flex-1 grid-cols-3 gap-1 text-center">
            <div><dt className="whitespace-nowrap text-[11px] text-bc-text-2">Hadir</dt><dd className="text-xl font-bold text-bc-text">{sheet.counts.hadir}</dd></div>
            <div><dt className="whitespace-nowrap text-[11px] text-bc-text-2">Terlambat</dt><dd className="text-xl font-bold text-bc-text">{sheet.counts.terlambat}</dd></div>
            <div><dt className="whitespace-nowrap text-[11px] text-bc-text-2">Tidak hadir</dt><dd className="text-xl font-bold text-bc-text">{sheet.counts.tidakHadir}</dd></div>
          </dl>
        </div>
      </section>

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Saring absensi">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className="jumpa-absen-chip" data-on={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}{f.id === "semua" ? ` ${sheet.rows.length}` : ""}
          </button>
        ))}
      </div>

      <ul className="grid gap-2">
        {rows.map((row, index) => (
          <li key={row.userId} className="rounded-bc-card border border-bc-line bg-bc-surface p-3">
            <div className="flex items-start gap-3">
              <span className="w-5 pt-1 text-sm text-bc-text-3">{index + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-bc-text">{row.name}</p>
                <p className="text-xs text-bc-text-2">
                  {row.firstJoinedAt ? `Masuk ${clock(row.firstJoinedAt)}` : "Belum masuk"}
                  {row.minutesPresent > 0 ? ` · ${row.minutesPresent} mnt` : ""}
                  {row.rejoinCount > 0 ? ` · ${row.rejoinCount + 1}x masuk` : ""}
                </p>
                <label className="mt-2 block text-xs text-bc-text-3">
                  Ubah status
                  <select className="mt-1 w-full rounded-bc-ctl border border-bc-line bg-bc-field px-2 py-2 text-sm text-bc-text" value={row.status} disabled={busy === row.userId} onChange={(e) => void correct(row.userId, e.target.value as AttendanceStatus)}>
                    {(Object.keys(ATTENDANCE_LABEL) as AttendanceStatus[]).map((status) => <option key={status} value={status}>{ATTENDANCE_LABEL[status]}</option>)}
                  </select>
                </label>
              </div>
              <span className="jumpa-absen-pill" data-tone={TONE[row.status]}>{row.label}</span>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-auto grid grid-cols-3 gap-2">
        <a className="ui-btn ui-btn--primary" href={`/api/jumpa/absensi/${encodeURIComponent(sheet.code)}/ekspor?format=xlsx`}><FileSpreadsheet size={16} /> Excel</a>
        <a className="ui-btn ui-btn--secondary" href={`/api/jumpa/absensi/${encodeURIComponent(sheet.code)}/ekspor?format=pdf`}><Download size={16} /> PDF</a>
        <button type="button" className="ui-btn ui-btn--secondary" onClick={() => void share()}><Share2 size={16} /> Bagikan</button>
      </div>
      <a className="text-center text-sm font-semibold text-bc-text-2" href={`/api/jumpa/absensi/${encodeURIComponent(sheet.code)}/ekspor?format=csv`}>Unduh CSV untuk Google Sheets</a>
      <Link href={backHref} className="ui-btn ui-btn--ghost">Kembali</Link>
    </main>
  );
}

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}
