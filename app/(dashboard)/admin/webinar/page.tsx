"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

interface Row {
  id: string;
  namaLengkap: string;
  email: string;
  whatsapp: string;
  peran: string;
  jenjang: string;
  instansi: string;
  kabupatenKota: string;
  provinsi: string;
  status: string;
  attendanceStatus: string;
  certificateNumber: string | null;
  confirmationEmailStatus: string;
}

interface Payload {
  event: {
    opens: string;
    closes: string;
    opensLabel: string;
    closesLabel: string;
    capacity: number | null;
    eventLink: string | null;
    attendanceCode: string | null;
    state: string;
  };
  counts: {
    total: number;
    paid: number;
    pending: number;
    byProvinsi: { provinsi: string; total: number }[];
    byJenjang: { jenjang: string; total: number }[];
  };
  rows: Row[];
}

function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 16);
}

function fromLocalInput(value: string): string {
  return new Date(`${value}:00+07:00`).toISOString();
}

export default function AdminWebinarPage() {
  const [data, setData] = useState<Payload | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [link, setLink] = useState("");
  const [code, setCode] = useState("");
  const [capacity, setCapacity] = useState("");
  const [opens, setOpens] = useState("");
  const [closes, setCloses] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (query = "", nextStatus = "") => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (nextStatus) params.set("status", nextStatus);
    const res = await fetch(`/api/admin/webinar?${params.toString()}`);
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.event) {
      setError(body?.error || "Data webinar belum bisa dimuat.");
      return;
    }
    setData(body as Payload);
    setLink(body.event.eventLink || "");
    setCode(body.event.attendanceCode || "");
    setCapacity(body.event.capacity == null ? "" : String(body.event.capacity));
    setOpens(toLocalInput(body.event.opens));
    setCloses(toLocalInput(body.event.closes));
    setError("");
  }, []);

  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    setBusy(true);
    setInfo("");
    setError("");
    try {
      const res = await fetch("/api/admin/webinar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventLink: link,
          attendanceCode: code,
          capacity: capacity === "" ? null : Number(capacity),
          registrationOpensAt: fromLocalInput(opens),
          registrationClosesAt: fromLocalInput(closes),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof body.error === "string" ? body.error : "Pengaturan belum tersimpan.");
        return;
      }
      setInfo("Pengaturan tersimpan.");
      await load();
    } finally {
      setBusy(false);
    }
  };

  const send = async (kind: "reminder" | "confirmation") => {
    setBusy(true);
    setInfo("");
    setError("");
    try {
      const res = await fetch("/api/admin/webinar/remind", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof body.error === "string" ? body.error : "Pengiriman belum berhasil.");
        return;
      }
      setInfo(`Terkirim ${body.sent ?? 0}. Gagal ${body.failed ?? 0}. Tanpa penyedia ${body.skipped ?? 0}.`);
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <p className="text-bc-eyebrow text-bc-text-3">Admin</p>
        <h1 className="text-bc-h1">Webinar Literasi Bernalar</h1>
        {data ? <p className="text-bc-small text-bc-text-2">Jendela {data.event.state}. {data.event.opensLabel} sampai {data.event.closesLabel}.</p> : null}
      </header>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {info ? <Alert tone="success">{info}</Alert> : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card variant="flat" pad><p className="text-bc-small text-bc-text-3">Total</p><p className="text-bc-h2">{data?.counts.total ?? "–"}</p></Card>
        <Card variant="flat" pad><p className="text-bc-small text-bc-text-3">Lunas</p><p className="text-bc-h2">{data?.counts.paid ?? "–"}</p></Card>
        <Card variant="flat" pad><p className="text-bc-small text-bc-text-3">Menunggu bayar</p><p className="text-bc-h2">{data?.counts.pending ?? "–"}</p></Card>
      </div>

      <Card variant="surface" pad className="space-y-3">
        <h2 className="text-bc-h3">Pengaturan</h2>
        <Field label="Tautan ruang" hint="Dikirim pada pengingat H-1. Kosongkan bila belum ada.">
          {(p) => <Input variant="bc" {...p} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />}
        </Field>
        <Field label="Kode kehadiran" hint="4–12 huruf atau angka. Dibagikan saat acara.">
          {(p) => <Input variant="bc" {...p} value={code} onChange={(e) => setCode(e.target.value)} />}
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Kuota" hint="Kosong = tanpa batas.">
            {(p) => <Input variant="bc" {...p} inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value)} />}
          </Field>
          <Field label="Buka (WIB)">
            {(p) => <Input variant="bc" {...p} type="datetime-local" value={opens} onChange={(e) => setOpens(e.target.value)} />}
          </Field>
          <Field label="Tutup (WIB)">
            {(p) => <Input variant="bc" {...p} type="datetime-local" value={closes} onChange={(e) => setCloses(e.target.value)} />}
          </Field>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" variant="primary" loading={busy} onClick={() => void save()}>Simpan</Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => void send("reminder")}>Kirim pengingat H-1</Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => void send("confirmation")}>Kirim ulang konfirmasi</Button>
          <a className="ui-btn ui-btn--ghost" href="/api/admin/webinar/export">Unduh CSV</a>
        </div>
        <p className="text-bc-small text-bc-text-3">Variabel WEBINAR_REGISTRATION_OPENS_AT menimpa waktu buka di basis data. Cabut variabel itu setelah uji bayar.</p>
      </Card>

      <Card variant="surface" pad className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input variant="bc" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, email, instansi, kota" aria-label="Cari peserta" />
          <select className="ui-input sm:max-w-48" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status bayar">
            <option value="">Semua status</option>
            <option value="PAID">Lunas</option>
            <option value="PENDING_PAYMENT">Menunggu</option>
            <option value="REFUNDED">Dana kembali</option>
          </select>
          <Button type="button" variant="secondary" onClick={() => void load(q, status)}>Cari</Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <h2 className="text-bc-h3">Lunas per provinsi</h2>
            <ul className="mt-2 space-y-1 text-bc-small">{(data?.counts.byProvinsi ?? []).map((row) => <li key={row.provinsi} className="flex justify-between gap-3"><span className="min-w-0">{row.provinsi}</span><span>{row.total}</span></li>)}</ul>
          </div>
          <div>
            <h2 className="text-bc-h3">Lunas per jenjang</h2>
            <ul className="mt-2 space-y-1 text-bc-small">{(data?.counts.byJenjang ?? []).map((row) => <li key={row.jenjang} className="flex justify-between gap-3"><span>{row.jenjang}</span><span>{row.total}</span></li>)}</ul>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-bc-small">
            <thead>
              <tr className="text-bc-text-3">
                <th className="py-2 pr-3 font-medium">Nama</th>
                <th className="py-2 pr-3 font-medium">Kontak</th>
                <th className="py-2 pr-3 font-medium">Asal</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 font-medium">Sertifikat</th>
              </tr>
            </thead>
            <tbody>
              {(data?.rows ?? []).map((row) => (
                <tr key={row.id} className="border-t border-bc-line align-top">
                  <td className="py-2 pr-3">{row.namaLengkap}<div className="text-bc-text-3">{row.peran} · {row.jenjang}</div></td>
                  <td className="py-2 pr-3 break-all">{row.email}<div>{row.whatsapp}</div></td>
                  <td className="py-2 pr-3">{row.instansi}<div className="text-bc-text-3">{row.kabupatenKota}, {row.provinsi}</div></td>
                  <td className="py-2 pr-3">{row.status}<div className="text-bc-text-3">{row.attendanceStatus} · {row.confirmationEmailStatus}</div></td>
                  <td className="py-2">{row.certificateNumber || "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
