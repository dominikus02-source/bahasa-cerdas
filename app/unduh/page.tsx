import type { Metadata } from "next";
import Link from "next/link";
import PageFooter from "@/components/public/PageFooter";
import { Download, ShieldQuestion, Smartphone, CheckCircle2, ArrowRight } from "lucide-react";

// Public on purpose (see publicPaths in lib/supabase/proxy.ts): a parent installs
// the app before their child has ever signed in.
//
// Keep browser access easy and do not encourage overriding security warnings.

export const metadata: Metadata = {
  title: "Unduh Aplikasi Arena BC",
  description:
    "Pasang Arena BC di ponsel Android. Belajar Bahasa Indonesia sambil main — Jalur Cerdas, gim, dan simulasi UKBI.",
};

const APK = "/unduh/arenabc_v1.apk";
const VERSI = "1.0.0";
const UKURAN = "1,4 MB";

const LANGKAH = [
  {
    judul: "Unduh dari situs resmi",
    isi: "Gunakan tombol unduh di halaman ini. Berkas arenabc_v1.apk akan tersimpan di folder Unduhan.",
  },
  {
    judul: "Ikuti petunjuk perangkat",
    isi: "Buka berkas unduhan dan ikuti petunjuk Android. Jika pemasangan tidak diizinkan, gunakan Arena di browser.",
  },
];

export default function UnduhPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 text-xl font-black text-white shadow-lg">
            A
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 sm:text-4xl">Arena BC</h1>
          <p className="mt-2 text-slate-500">Seru belajarnya, mahir bahasanya</p>
        </div>

        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <a
            href={APK}
            download
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-4 text-base font-bold text-white transition-colors hover:bg-violet-700 active:scale-[0.99]"
          >
            <Download className="h-5 w-5" />
            Unduh untuk Android
          </a>
          <Link
            href="/arena"
            className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-bc-ctl border border-bc-line px-4 py-2 text-center text-sm font-bold text-bc-text hover:bg-bc-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bc-focus"
          >
            Buka Arena di browser
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span>Versi {VERSI}</span>
            <span aria-hidden>•</span>
            <span>{UKURAN}</span>
            <span aria-hidden>•</span>
            <span>Android 5.0 ke atas</span>
          </div>

          <p className="mt-5 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Aplikasi ini hanya untuk <strong>Android</strong>. Di iPhone, buka saja{" "}
              <Link href="/arena" className="font-semibold underline underline-offset-2">
                Arena lewat browser
              </Link>{" "}
              — isinya sama.
            </span>
          </p>
        </div>

        <div className="mt-10">
          <h2 className="text-lg font-bold text-slate-900">Cara memasang</h2>
          <ol className="mt-5 space-y-4">
            {LANGKAH.map((l, i) => (
              <li key={l.judul} className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-sm font-bold text-violet-700">
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-bold text-slate-900">{l.judul}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{l.isi}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 font-bold text-slate-900">
            <ShieldQuestion className="h-5 w-5 text-violet-600" />
            Kenapa ada peringatan keamanan?
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Google Play Protect juga memeriksa aplikasi dari luar Play Store. Jika perangkat
            memperingatkan bahwa berkas tidak aman atau memblokir pemasangan, jangan lanjutkan.
            Biarkan Play Protect aktif dan buka Arena di browser tanpa memasang aplikasi.
          </p>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Pastikan Anda mengunduhnya dari <strong>bahasacerdas.com</strong>. Jangan pasang berkas
            &ldquo;Arena BC&rdquo; yang dibagikan lewat grup atau situs lain — kami tidak bisa menjamin
            isinya.
          </p>
        </div>

        <div className="mt-8 rounded-2xl bg-slate-900 p-5 text-slate-200">
          <h2 className="flex items-center gap-2 font-bold text-white">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            Setelah terpasang
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Masuk dengan akun murid yang sama seperti di web — progres, XP, dan kelasnya mengikuti, bukan
            mulai dari nol. Aplikasi juga memperbarui isinya sendiri, jadi tidak perlu mengunduh ulang
            setiap ada pembaruan.
          </p>

        </div>
      </div>
      <PageFooter />
    </div>
  );
}
