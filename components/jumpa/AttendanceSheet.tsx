"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, Download, FileSpreadsheet, Share2 } from "lucide-react";
import type { MeetingAttendance } from "@/lib/jumpa/attendance";
import { ATTENDANCE_LABEL, type AttendanceStatus } from "@/lib/jumpa/attendance-status";
import { Button } from "@/components/ui/button";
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

export default function AttendanceSheet({ initial, backHref, backLabel }: { initial: MeetingAttendance; backHref: string; backLabel: string }) {
  const [sheet, setSheet] = useState(initial);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("semua");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rows = useMemo(() => (filter === "semua" ? sheet.rows : sheet.rows.filter((r) => r.status === filter || (filter === "IZIN" && r.status === "SAKIT"))), [filter, sheet.rows]);
  const counted = sheet.counts.hadir + sheet.counts.terlambat + sheet.counts.sebagian + sheet.counts.tidakHadir + sheet.counts.izin + sheet.counts.sakit;
  const total = Math.max(1, counted);
  const hadirShare = (sheet.counts.hadir / total) * 100;
  const telatShare = ((sheet.counts.terlambat + sheet.counts.sebagian) / total) * 100;

  const correct = async (userId: string, status: AttendanceStatus) => {
    setBusy(userId);
    setError(null);
    try {
      const res = await fetch(`/api/jumpa/absensi/${encodeURIComponent(sheet.code)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, status }),
      });
      const data = await res.json().catch(() => null) as MeetingAttendance | { message?: string } | null;
      if (!res.ok || !data || !("rows" in data)) {
        setError(data && "message" in data && data.message ? data.message : "Status belum tersimpan. Coba lagi.");
        return;
      }
      setSheet(data);
      setOpenId(null);
    } catch {
      setError("Koneksi bermasalah. Coba lagi.");
    } finally {
      setBusy(null);
    }
  };

  const share = async () => {
    const url = window.location.href;
    if (navigator.share) await navigator.share({ title: `Absensi ${sheet.place ?? sheet.title}`, url }).catch(() => undefined);
    else await navigator.clipboard.writeText(url).catch(() => undefined);
  };

  return (
    <main className="jumpa-absen mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col gap-4 px-4 pb-28 pt-4">
      <Link href={backHref} className="inline-flex items-center gap-1 text-sm font-semibold text-bc-info">
        <ChevronLeft size={18} /> {backLabel}
      </Link>
      <header className="flex items-start gap-3">
        <JumpaLogo size={40} />
        <div className="min-w-0">
          <h1 className="text-[28px] font-extrabold leading-tight text-bc-text">Absensi JUMPA</h1>
          <p className="mt-1 text-sm text-bc-text-2">{whenLine(sheet)}</p>
        </div>
      </header>

      <section className="rounded-bc-card border border-bc-line bg-bc-surface p-4 shadow-bc-depth">
        <div className="flex items-center gap-3">
          <div
            className="jumpa-donut"
            style={{ ["--hadir" as string]: String(hadirShare), ["--telat" as string]: String(telatShare) }}
            aria-label={`Kehadiran ${sheet.percent} persen`}
          >
            <strong>{sheet.percent}%</strong>
          </div>
          <dl className="grid flex-1 grid-cols-3 gap-2">
            <div className="rounded-bc-ctl bg-bc-surface-2 px-1 py-2 text-center"><dd className="text-xl font-extrabold text-[var(--clr-success)]">{sheet.counts.hadir}</dd><dt className="text-[11px] text-bc-text-2">Hadir</dt></div>
            <div className="rounded-bc-ctl bg-bc-surface-2 px-1 py-2 text-center"><dd className="text-xl font-extrabold text-[var(--clr-warning-strong)]">{sheet.counts.terlambat}</dd><dt className="text-[11px] text-bc-text-2">Terlambat</dt></div>
            <div className="rounded-bc-ctl bg-bc-surface-2 px-1 py-2 text-center"><dd className="text-xl font-extrabold text-bc-danger">{sheet.counts.tidakHadir}</dd><dt className="text-[11px] leading-tight text-bc-text-2">Tidak hadir</dt></div>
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

      {error && <p role="alert" className="text-sm text-bc-danger">{error}</p>}

      <ul className="overflow-hidden rounded-bc-card border border-bc-line bg-bc-surface">
        {rows.length === 0 && <li className="px-4 py-6 text-center text-sm text-bc-text-2">Tidak ada murid di saringan ini.</li>}
        {rows.map((row, index) => (
          <li key={row.userId} className="border-b border-bc-line last:border-b-0">
            <button type="button" className="flex w-full items-center gap-3 px-3 py-3 text-left" onClick={() => setOpenId(openId === row.userId ? null : row.userId)} aria-expanded={openId === row.userId}>
              <span className="w-4 text-sm text-bc-text-3">{index + 1}</span>
              <span className="jumpa-absen-avatar" aria-hidden>{initials(row.name)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold text-bc-text">{row.name}</span>
                <span className="block text-xs text-bc-text-2">{detailLine(row)}</span>
              </span>
              <span className="jumpa-absen-pill" data-tone={TONE[row.status]}>{row.label}</span>
            </button>
            {openId === row.userId && (
              <div className="grid grid-cols-2 gap-2 px-3 pb-3">
                {(Object.keys(ATTENDANCE_LABEL) as AttendanceStatus[]).map((status) => (
                  <Button key={status} type="button" size="sm" variant={row.status === status ? "primary" : "secondary"} disabled={busy === row.userId} onClick={() => void correct(row.userId, status)}>
                    {ATTENDANCE_LABEL[status]}
                  </Button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className="fixed inset-x-0 bottom-0 z-10 mx-auto grid w-full max-w-lg grid-cols-3 gap-2 bg-[var(--clr-bg)] px-4 py-3">
        <a className="ui-btn ui-btn--primary" href={`/api/jumpa/absensi/${encodeURIComponent(sheet.code)}/ekspor?format=xlsx`}><FileSpreadsheet size={16} /> Excel</a>
        <a className="ui-btn ui-btn--secondary" href={`/api/jumpa/absensi/${encodeURIComponent(sheet.code)}/ekspor?format=pdf`}><Download size={16} /> PDF</a>
        <button type="button" className="ui-btn ui-btn--secondary" onClick={() => void share()}><Share2 size={16} /> Bagikan</button>
      </div>
      <a className="text-center text-sm font-semibold text-bc-text-2" href={`/api/jumpa/absensi/${encodeURIComponent(sheet.code)}/ekspor?format=csv`}>Unduh CSV untuk Google Sheets</a>
    </main>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "M";
}

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).replace(":", ".");
}

function detailLine(row: MeetingAttendance["rows"][number]): string {
  if (row.note) return row.note;
  if (!row.firstJoinedAt) return "Belum masuk · ketuk untuk ubah";
  const bits = [`Masuk ${clock(row.firstJoinedAt)}`, `${row.minutesPresent} mnt`];
  if (row.joinCount > 1) bits.push(`${row.joinCount}x masuk`);
  if (row.lastLeftAt && row.status === "SEBAGIAN") bits.push("keluar awal");
  return bits.join(" · ");
}

function whenLine(sheet: MeetingAttendance): string {
  const startIso = sheet.scheduledAt ?? sheet.startedAt;
  const place = sheet.place ?? sheet.title;
  if (!startIso) return place;
  const start = new Date(startIso);
  const end = sheet.endedAt ? new Date(sheet.endedAt) : new Date(start.getTime() + sheet.maxDurationMin * 60_000);
  const day = start.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Jakarta" });
  return `${place} · ${day} · ${clock(start.toISOString())}–${clock(end.toISOString())} WIB`;
}
