"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, Calendar, Clock, Gift, MonitorPlay, ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { JENJANG, JENJANG_LABEL, PERAN, PERAN_LABEL, type JenjangWebinar, type PeranWebinar } from "@/lib/webinar/catalog";
import { PROVINSI } from "@/lib/webinar/provinces";
import { loadMidtransSnap } from "@/lib/midtrans-client";

export interface WebinarPageProps {
  slug: string;
  title: string;
  subtitle: string;
  feeLabel: string;
  whenLabel: string;
  timeLabel: string;
  opensLabel: string;
  closesLabel: string;
  open: boolean;
  closed: boolean;
  speakers: { name: string; role: string }[];
  hostName: string;
  hostRole: string;
  account: { email: string; name: string } | null;
}

interface FormState {
  namaLengkap: string;
  email: string;
  whatsapp: string;
  peran: PeranWebinar | "";
  jenjang: JenjangWebinar | "";
  instansi: string;
  kabupatenKota: string;
  provinsi: string;
  consent: boolean;
  password: string;
  website: string;
}

const EMPTY: FormState = {
  namaLengkap: "",
  email: "",
  whatsapp: "",
  peran: "",
  jenjang: "",
  instansi: "",
  kabupatenKota: "",
  provinsi: "",
  consent: false,
  password: "",
  website: "",
};

const DRAFT_KEY = "bc-webinar-draft";

export default function WebinarPage(props: WebinarPageProps) {
  const [form, setForm] = useState<FormState>({ ...EMPTY, email: props.account?.email ?? "", namaLengkap: props.account?.name ?? "" });
  const [needPassword, setNeedPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const locked = !props.open;

  useEffect(() => {
    if (props.account) return;
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw) as Partial<FormState>;
      setForm((prev) => ({ ...prev, ...draft, password: "", website: "" }));
    } catch {
      /* draf rusak diabaikan */
    }
  }, [props.account]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((prev) => ({ ...prev, [key]: value }));

  const pay = async () => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`/api/webinar/${props.slug}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          peran: form.peran || undefined,
          jenjang: form.jenjang || undefined,
          password: needPassword ? form.password : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.code === "ACCOUNT_REQUIRED") {
        setNeedPassword(true);
        setError(typeof data.error === "string" ? data.error : "Buat kata sandi untuk akun BahasaCerdas.");
        return;
      }
      if (data.code === "LOGIN_REQUIRED" && typeof data.loginUrl === "string") {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...form, password: "", website: "" }));
        window.location.href = data.loginUrl;
        return;
      }
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Pendaftaran belum berhasil.");
        return;
      }
      sessionStorage.removeItem(DRAFT_KEY);
      if (data.alreadyPaid && typeof data.next === "string") {
        window.location.href = data.next;
        return;
      }
      const orderId = typeof data.orderId === "string" ? data.orderId : "";
      const done = () => {
        if (orderId) window.location.href = `/webinar/${props.slug}/konfirmasi?order_id=${encodeURIComponent(orderId)}`;
      };
      const clientKey = process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || "";
      if (data.token && clientKey && (await loadMidtransSnap(clientKey).catch(() => false)) && window.snap) {
        window.snap.pay(data.token, { onSuccess: done, onPending: done, onError: done, onClose: () => setLoading(false) });
        return;
      }
      if (typeof data.redirectUrl === "string") {
        window.location.href = data.redirectUrl;
        return;
      }
      setError("Halaman pembayaran belum bisa dibuka. Coba lagi sebentar.");
    } catch {
      setError("Koneksi terputus. Coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="dark min-h-dvh bg-bc-bg text-bc-text">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-4">
        <Link href="/" className="text-bc-h3 min-w-0 truncate">BahasaCerdas</Link>
        {props.account ? (
          <span className="text-bc-small text-bc-text-2 min-w-0 truncate">Masuk sebagai {props.account.name}</span>
        ) : (
          <Link href={`/login?next=${encodeURIComponent(`/webinar/${props.slug}`)}`} className="text-bc-small text-bc-accent-strong shrink-0">Masuk</Link>
        )}
      </header>

      <main id="main-content" className="mx-auto grid w-full max-w-5xl gap-6 px-4 pb-16 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <section className="min-w-0 space-y-5">
          <div className="space-y-3">
            <p className="text-bc-eyebrow text-bc-accent-strong">Webinar Nasional</p>
            <h1 className="text-bc-hero max-w-xl">{props.title}</h1>
            <p className="text-bc-body max-w-xl text-bc-text-2">{props.subtitle}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="brand">Daring</Badge>
              <Badge tone="violet">2 JP</Badge>
              <p className="text-bc-h3">{props.feeLabel}</p>
            </div>
          </div>

          <Card variant="surface" pad>
            <ul className="space-y-3 text-bc-body">
              <li className="flex gap-3 min-w-0"><Calendar className="mt-0.5 shrink-0 text-bc-accent" size={18} aria-hidden /> <span className="min-w-0">{props.whenLabel}</span></li>
              <li className="flex gap-3 min-w-0"><Clock className="mt-0.5 shrink-0 text-bc-accent" size={18} aria-hidden /> <span>{props.timeLabel}</span></li>
              <li className="flex gap-3 min-w-0"><MonitorPlay className="mt-0.5 shrink-0 text-bc-accent" size={18} aria-hidden /> <span>Daring. Tautan ruang dikirim H-1.</span></li>
            </ul>
            <p className="mt-4 text-bc-small text-bc-text-2">Untuk guru, kepala sekolah, dan pegiat literasi. Jenjang SD sampai SMA.</p>
          </Card>

          <div className="space-y-3">
            <h2 className="text-bc-h2">Pembicara</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {props.speakers.map((speaker) => (
                <Card key={speaker.name} variant="flat" pad>
                  <p className="text-bc-h3 break-words">{speaker.name}</p>
                  <p className="text-bc-small text-bc-text-2">{speaker.role}</p>
                </Card>
              ))}
            </div>
            <p className="text-bc-small text-bc-text-2">{props.hostRole}: {props.hostName}</p>
          </div>

          <Card variant="tint" accent pad>
            <h2 className="text-bc-h2">Yang kamu dapat</h2>
            <ul className="mt-3 space-y-3 text-bc-body">
              <li className="flex gap-3"><ShieldCheck className="mt-0.5 shrink-0 text-bc-accent-strong" size={18} aria-hidden /> Premium BahasaCerdas 1 bulan</li>
              <li className="flex gap-3"><Award className="mt-0.5 shrink-0 text-bc-violet" size={18} aria-hidden /> E-sertifikat 2 JP, ditandatangani Dominikus Wahyu</li>
              <li className="flex gap-3"><Gift className="mt-0.5 shrink-0 text-bc-warning-strong" size={18} aria-hidden /> Hadiah undian: Premium 3 bulan dan merchandise, dikirim ke pemenang</li>
            </ul>
          </Card>
        </section>

        <Card variant="surface" as="section" pad className="h-fit min-w-0">
          <h2 className="text-bc-h2">Pendaftaran</h2>
          <p className="mt-1 text-bc-small text-bc-text-2">Buka {props.opensLabel}. Tutup {props.closesLabel}.</p>
          {locked ? (
            <div className="mt-3">
              <Alert tone={props.closed ? "danger" : "warning"} title={props.closed ? "Pendaftaran sudah tutup." : "Pendaftaran belum dibuka."}>
                {props.closed ? `Ditutup ${props.closesLabel}.` : `Dibuka ${props.opensLabel}.`}
              </Alert>
            </div>
          ) : null}

          <form
            className="mt-4 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!locked) void pay();
            }}
          >
            <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
              <label>Situs web<input name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set("website", e.target.value)} /></label>
            </div>
            <Field label="Nama lengkap">
              {(p) => <Input variant="bc" {...p} autoComplete="name" disabled={locked} value={form.namaLengkap} onChange={(e) => set("namaLengkap", e.target.value)} required />}
            </Field>
            <Field label="Email">
              {(p) => <Input variant="bc" {...p} type="email" autoComplete="email" disabled={locked || Boolean(props.account)} value={form.email} onChange={(e) => set("email", e.target.value)} required />}
            </Field>
            <Field label="Nomor WhatsApp" hint="Contoh 0812…">
              {(p) => <Input variant="bc" {...p} inputMode="tel" autoComplete="tel" disabled={locked} value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} required />}
            </Field>
            <Field label="Peran">
              {(p) => (
                <select {...p} className="ui-input" disabled={locked} value={form.peran} onChange={(e) => set("peran", e.target.value as FormState["peran"])} required>
                  <option value="">Pilih peran</option>
                  {PERAN.map((item) => <option key={item} value={item}>{PERAN_LABEL[item]}</option>)}
                </select>
              )}
            </Field>
            <Field label="Jenjang">
              {(p) => (
                <select {...p} className="ui-input" disabled={locked} value={form.jenjang} onChange={(e) => set("jenjang", e.target.value as FormState["jenjang"])} required>
                  <option value="">Pilih jenjang</option>
                  {JENJANG.map((item) => <option key={item} value={item}>{JENJANG_LABEL[item]}</option>)}
                </select>
              )}
            </Field>
            <Field label="Nama instansi">
              {(p) => <Input variant="bc" {...p} disabled={locked} value={form.instansi} onChange={(e) => set("instansi", e.target.value)} required />}
            </Field>
            <Field label="Kabupaten atau kota">
              {(p) => <Input variant="bc" {...p} disabled={locked} value={form.kabupatenKota} onChange={(e) => set("kabupatenKota", e.target.value)} required />}
            </Field>
            <Field label="Provinsi">
              {(p) => (
                <select {...p} className="ui-input" disabled={locked} value={form.provinsi} onChange={(e) => set("provinsi", e.target.value)} required>
                  <option value="">Pilih provinsi</option>
                  {PROVINSI.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              )}
            </Field>
            {needPassword ? (
              <Field label="Kata sandi akun" hint="Untuk masuk ke BahasaCerdas. Minimal 8 karakter.">
                {(p) => <Input variant="bc" {...p} type="password" autoComplete="new-password" disabled={locked} value={form.password} onChange={(e) => set("password", e.target.value)} required />}
              </Field>
            ) : null}
            <label className="flex items-start gap-3 text-bc-small text-bc-text-2">
              <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" disabled={locked} checked={form.consent} onChange={(e) => set("consent", e.target.checked)} required />
              <span>Saya setuju data ini dipakai untuk pendaftaran, pembayaran, dan info webinar.</span>
            </label>
            {error ? <Alert tone="danger">{error}</Alert> : null}
            <Button type="submit" variant="primary" size="lg" block loading={loading} disabled={locked || loading}>
              {locked ? (props.closed ? "Pendaftaran tutup" : "Belum dibuka") : `Bayar ${props.feeLabel}`}
            </Button>
            <p className="text-bc-small text-bc-text-3">QRIS, virtual account, atau dompet digital. Satu pembayaran untuk satu akun.</p>
          </form>
        </Card>
      </main>
    </div>
  );
}
