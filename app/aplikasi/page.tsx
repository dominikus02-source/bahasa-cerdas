import type { Metadata } from "next";
import Link from "next/link";
import { Apple, BookOpen, Download, Gamepad2, PenLine, Smartphone, Sparkles, Video } from "lucide-react";
import PageNavbar from "@/components/public/PageNavbar";
import PageFooter from "@/components/public/PageFooter";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { jumpaApkUrl, jumpaIosUrl } from "@/lib/aplikasi/unduh-url";

export const metadata: Metadata = {
  title: "Aplikasi BahasaCerdas — JUMPA dan aplikasi mandiri",
  description:
    "Unduh aplikasi mandiri BahasaCerdas. JUMPA adalah aplikasi pertama. Progres tetap tersinkron dengan www.bahasacerdas.com.",
  alternates: { canonical: "https://www.bahasacerdas.com/aplikasi" },
};

const LANGKAH_ANDROID = [
  {
    judul: "Unduh dari halaman ini",
    isi: "Tekan tombol Android. Berkas APK tersimpan di folder Unduhan.",
  },
  {
    judul: "Buka berkas unduhan",
    isi: "Ikuti petunjuk Android. Jika pemasangan diblokir, biarkan Play Protect aktif dan pakai JUMPA di browser.",
  },
  {
    judul: "Masuk dengan akun yang sama",
    isi: "Pakai akun BahasaCerdas seperti di web. Ruang dan riwayat JUMPA mengikuti akun itu.",
  },
];

const APLIKASI_MENDATANG = [
  {
    nama: "AKU SASTRAWAN",
    isi: "Akademi menulis cerpen dan novel. Naskah tetap tersimpan di akun web.",
    icon: PenLine,
  },
  {
    nama: "KARYA",
    isi: "Portofolio karya murid. Unggahan dan apresiasi mengikuti akun yang sama.",
    icon: BookOpen,
  },
  {
    nama: "NARA",
    isi: "Pendamping belajar. Percakapan dan konteks belajar tersinkron dengan situs.",
    icon: Sparkles,
  },
  {
    nama: "GIM",
    isi: "Permainan bahasa. Skor dan progres mengikuti akun www.bahasacerdas.com.",
    icon: Gamepad2,
  },
];

export default function AplikasiPage() {
  const apkUrl = jumpaApkUrl();
  const iosUrl = jumpaIosUrl();

  return (
    <>
      <PageNavbar />
      <main className="min-h-screen bg-bc-bg pt-24 text-bc-text sm:pt-28">
        <div className="mx-auto w-full max-w-3xl px-4 pb-10 sm:px-6 sm:pb-14">
          <p className="ui-eyebrow">Aplikasi mandiri</p>
          <h1 className="mt-2 text-bc-h1 font-bold text-bc-text">Pasang aplikasi BahasaCerdas</h1>
          <p className="mt-3 max-w-2xl text-bc-body text-bc-text-2">
            JUMPA adalah aplikasi pertama. Aplikasi lain menyusul. Masuk dengan akun yang sama agar progres tetap tersinkron dengan www.bahasacerdas.com.
          </p>

          <Card variant="surface" accent className="mt-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="ui-icon-box" aria-hidden="true">
                    <Video size={20} />
                  </span>
                  <h2 className="ui-card__title">JUMPA</h2>
                </div>
                <p className="ui-card__desc mt-2">Ruang video belajar untuk guru dan murid. Aplikasi percontohan pertama.</p>
              </div>
              <Badge tone="brand">Percontohan</Badge>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <section aria-labelledby="jumpa-android">
                <h3 id="jumpa-android" className="flex items-center gap-2 text-sm font-bold">
                  <Smartphone size={18} aria-hidden="true" /> Android
                </h3>
                {apkUrl ? (
                  <a href={apkUrl} className={buttonClass({ variant: "primary", block: true, className: "mt-3" })}>
                    <Download size={18} aria-hidden="true" />
                    Unduh APK JUMPA
                  </a>
                ) : (
                  <p className="mt-3 rounded-bc-ctl border border-bc-line bg-bc-surface-2 px-4 py-3 text-sm text-bc-text-2" role="status">
                    Berkas Android belum tersedia. Pakai JUMPA di browser dulu.
                  </p>
                )}
              </section>

              <section aria-labelledby="jumpa-ios">
                <h3 id="jumpa-ios" className="flex items-center gap-2 text-sm font-bold">
                  <Apple size={18} aria-hidden="true" /> iPhone
                </h3>
                {iosUrl ? (
                  <a
                    href={iosUrl}
                    className={buttonClass({ variant: "secondary", block: true, className: "mt-3" })}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    Buka TestFlight atau App Store
                  </a>
                ) : (
                  <p className="mt-3 rounded-bc-ctl border border-bc-line bg-bc-surface-2 px-4 py-3 text-sm text-bc-text-2" role="status">
                    TestFlight belum dibuka. Pakai JUMPA di browser.
                  </p>
                )}
                <Link href="/jumpa" className={buttonClass({ variant: "ghost", block: true, className: "mt-3" })}>
                  Buka JUMPA di browser
                </Link>
              </section>
            </div>
          </Card>

          <section className="mt-10" aria-labelledby="cara-pasang-android">
            <h2 id="cara-pasang-android" className="text-bc-h2 font-bold">Cara memasang di Android</h2>
            <ol className="mt-4 space-y-3">
              {LANGKAH_ANDROID.map((langkah, index) => (
                <li key={langkah.judul}>
                  <Card variant="flat" className="flex gap-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-bc-accent-soft text-sm font-bold text-bc-accent-strong">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-bold">{langkah.judul}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-bc-text-2">{langkah.isi}</p>
                    </div>
                  </Card>
                </li>
              ))}
            </ol>
          </section>

          <Alert tone="info" title="Pakai peramban jika perlu" className="mt-8">
            Di iPhone, JUMPA tetap bisa dipakai di{" "}
            <Link href="/jumpa" className="font-semibold text-bc-accent-strong underline underline-offset-4">
              peramban
            </Link>
            {" "}sambil TestFlight disiapkan. Isi ruang sama dengan aplikasi.
          </Alert>

          <section className="mt-10" aria-labelledby="aplikasi-menyusul">
            <h2 id="aplikasi-menyusul" className="text-bc-h2 font-bold">Menyusul</h2>
            <p className="mt-2 text-sm text-bc-text-2">
              Empat aplikasi mandiri berikutnya. Progres belajar tetap satu akun di www.bahasacerdas.com.
            </p>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {APLIKASI_MENDATANG.map((app) => {
                const Icon = app.icon;
                return (
                  <li key={app.nama}>
                    <Card variant="surface" className="h-full">
                      <div className="flex items-start gap-3">
                        <span className="ui-icon-box shrink-0" aria-hidden="true">
                          <Icon size={20} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold">{app.nama}</h3>
                            <Badge tone="neutral">Segera</Badge>
                          </div>
                          <p className="mt-1 text-sm leading-relaxed text-bc-text-2">{app.isi}</p>
                        </div>
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </main>
      <PageFooter />
    </>
  );
}
