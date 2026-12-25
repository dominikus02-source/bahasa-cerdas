import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { AUDIENS, AUDIENS_LABEL, buatPenawaran, formatRupiah } from "@/lib/premium/penawaran";
import PageNavbar from "@/components/public/PageNavbar";
import PageFooter from "@/components/public/PageFooter";
import JsonLd from "@/components/aeo/JsonLd";
import { faqPageLd } from "@/lib/json-ld";

export const metadata: Metadata = {
  title: "Pertanyaan yang Sering Diajukan (FAQ) — BahasaCerdas",
  description:
    "Temukan jawaban atas pertanyaan umum tentang BahasaCerdas: cara daftar, harga Guru Pro, fitur AI, toko karya, komunitas MGMP, dan banyak lagi.",
  alternates: {
    canonical: "https://www.bahasacerdas.com/faq",
  },
  openGraph: {
    title: "FAQ | BahasaCerdas",
    description: "Jawaban atas pertanyaan umum tentang BahasaCerdas.",
    url: "https://www.bahasacerdas.com/faq",
  },
};

const offers = buatPenawaran();
const guru = offers.guru.kartu.find(k => k.kind === "premium")?.harga;

function HargaPerPeran() {
  return (
    <section id="harga" aria-labelledby="judul-harga" className="mb-10 scroll-mt-24 space-y-4">
      <h2 id="judul-harga" className="text-2xl font-bold text-bc-text">Gratis atau Premium?</h2>
      <p className="text-bc-text">
        Mulai gratis tanpa memilih paket. Bandingkan manfaat sesuai peranmu.
        Harga tahunan di bawah adalah total untuk satu tahun.
      </p>
      {AUDIENS.map(role => {
        const free = offers[role].kartu.find(k => k.kind === "gratis");
        const paid = offers[role].kartu.find(k => k.kind === "premium");
        const price = paid?.harga;
        if (!free || !paid || !price) return null;
        return (
          <Card key={role} variant="surface" pad className="space-y-3">
            <h3 className="text-xl font-bold text-bc-text">{AUDIENS_LABEL[role]}</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="font-semibold text-bc-text">Gratis</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-bc-text">
                  {free.manfaat.slice(0, 3).map(item => <li key={item}>{item}</li>)}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-bc-accent-strong">{paid.nama}</p>
                <p className="mt-1 text-sm font-semibold text-bc-text">
                  {formatRupiah(price.bulanan)}/bulan atau {formatRupiah(price.tahunan)}/tahun
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-bc-text">
                  {paid.manfaat.slice(0, 3).map(item => <li key={item}>{item}</li>)}
                </ul>
              </div>
            </div>
            <Link href={`/register?role=${role}&utm_source=faq&utm_medium=harga`} prefetch={false}
              className={buttonClass({ variant: "secondary" })}>
              Daftar gratis sebagai {AUDIENS_LABEL[role].toLowerCase()}
            </Link>
          </Card>
        );
      })}
      <div className="flex flex-wrap gap-3">
        <Link href="/belajar-dulu" prefetch={false} className={buttonClass({ variant: "primary" })}>Coba 3 soal gratis</Link>
        <Link href="/premium" prefetch={false} className={buttonClass({ variant: "secondary" })}>Lihat paket akun saya</Link>
      </div>
    </section>
  );
}

const faqs: { q: string; a: string; policyHref?: string }[] = [
  {
    q: "Apa itu BahasaCerdas?",
    a: "BahasaCerdas adalah ekosistem pembelajaran Bahasa Indonesia untuk belajar, bermain, dan berkarya. Di sini kamu bisa membaca artikel AKSARA, berlatih lewat gim, dan menemukan buku serta materi pendamping.",
  },
  {
    q: "Apakah BahasaCerdas gratis?",
    a: "Ya. Kamu bisa mencoba tiga soal tanpa akun. Pendaftaran gratis untuk murid, guru, dan umum. Pilih Premium hanya jika kamu memerlukan manfaat tambahan.",
  },
  {
    q: "Berapa harga Guru Pro?",
    a: guru ? `Guru Pro tersedia dengan harga ${formatRupiah(guru.bulanan)} per bulan atau ${formatRupiah(guru.tahunan)} per tahun. Periksa periode dan total di halaman pembayaran sebelum membeli.` : "Lihat harga terbaru di halaman Premium akun guru.",
  },
  {
    q: "Apa itu NARA dan alat AI apa saja yang tersedia?",
    a: "NARA adalah AI BahasaCerdas — Narasumber Andalan, Rekan Anda. Di bawah payung Alat NARA tersedia enam alat: Generator Rencana Pembelajaran (buat Rencana Pembelajaran Kurikulum Nasional dalam 30 detik), Generator Soal HOTS (soal level kognitif C4-C6), Koreksi EYD Otomatis, Analisis Teks Kebahasaan, Feedback Karangan Otomatis, dan chat NARA untuk membantu persiapan mengajar.",
  },
  {
    q: "Bagaimana cara Generator Rencana Pembelajaran NARA bekerja?",
    a: "Cukup masukkan topik pembelajaran, kelas, dan durasi. NARA akan menghasilkan Rencana Pembelajaran lengkap dengan tujuan pembelajaran, kegiatan inti, asesmen, dan lampiran — semuanya sesuai Kurikulum Nasional terbaru. Proses hanya membutuhkan waktu sekitar 30 detik.",
  },
  {
    q: "Siapa saja yang bisa menggunakan BahasaCerdas?",
    a: "BahasaCerdas terbuka untuk murid kelas 1–12, guru, dan pengguna umum. Murid bisa berlatih dan bermain gim. Guru bisa mengelola kelas dan menyiapkan latihan. Pengguna umum bisa membaca AKSARA dan mencari ide menulis.",
  },
  {
    q: "Apa itu Toko Karya Guru?",
    a: "Toko Karya adalah marketplace untuk guru menjual dan membeli perangkat ajar seperti Rencana Pembelajaran, PPT, soal, video pembelajaran, dan administrasi guru. Penjual mendapatkan 80% dari setiap penjualan, dan sisanya 20% untuk pengembangan platform.",
  },
  {
    q: "Bagaimana cara bergabung dengan komunitas MGMP?",
    a: "Masuk dengan akun guru dan buka komunitas MGMP untuk berbagi materi atau mendiskusikan kegiatan kelas.",
  },
  {
    q: "Apa saja jenis kuis yang tersedia?",
    a: "BahasaCerdas memiliki beberapa jenis kuis: Kuis Tempur (multiplayer real-time), Tebak Kata, Susun Kata, Katastra (permainan kata), dan Adu Cepat (matchmaking). Semua kuis dirancang untuk membuat pembelajaran Bahasa Indonesia lebih interaktif.",
  },
  {
    q: "Apakah siswa bisa menggunakan BahasaCerdas?",
    a: "Ya. Murid dapat mencoba tiga soal di Belajar Dulu tanpa akun. Hasil latihan tamu tidak disimpan atau dikirim ke guru. Murid bisa memulai pendaftaran, lalu mengaktifkan akun setelah pemeriksaan usia dan persetujuan orang tua atau wali terverifikasi. Setelah itu, murid dapat bergabung dengan kode dari guru, mengerjakan tugas, mengikuti kuis, menulis karya, dan menyimpan progres.",
  },
  {
    q: "Bagaimana cara mendaftar sebagai guru?",
    a: "Kunjungi bahasacerdas.com, klik \u201CDaftar sebagai Guru\u201D, isi data diri (nama, email, sekolah), dan verifikasi email. Setelah itu, Anda langsung bisa menggunakan platform.",
  },
  {
    q: "Apakah data saya aman?",
    a: "BahasaCerdas menggunakan HTTPS untuk melindungi data saat dikirim dan membatasi akses ke data. Kebijakan Privasi menjelaskan cara data dikelola, termasuk penggunaan penyedia layanan dan pengungkapan yang diwajibkan oleh hukum.",
    policyHref: "/kebijakan-privasi",
  },
  {
    q: "Apa perbedaan Guru Pro dengan akun gratis?",
    a: "Akun gratis bisa mengakses fitur dasar seperti materi pembelajaran, kuis, toko karya, dan komunitas. Guru Pro mendapatkan akses penuh ke semua alat AI (Rencana Pembelajaran generator, soal HOTS, koreksi EYD), kuota lebih besar, dan fitur premium lainnya.",
  },
  {
    q: "Bagaimana cara menghubungi tim BahasaCerdas?",
    a: "Anda bisa menghubungi tim melalui email di halo@bahasacerdas.com atau melalui halaman bantuan di dalam platform setelah login.",
  },
];

export default function FAQPage() {
  return (
    <>
      <JsonLd data={faqPageLd(faqs)} />
      <main className="min-h-screen">
        <PageNavbar />
        <div className="section-container py-16 lg:py-20 max-w-3xl mx-auto">
          <div className="text-center mb-12">
            <h1 className="text-3xl lg:text-4xl font-bold text-zinc-900 dark:text-zinc-100 mb-4">
              Pertanyaan yang Sering Diajukan
            </h1>
            <p className="text-lg text-zinc-500 dark:text-zinc-400">
              Temukan jawaban untuk pertanyaan seputar BahasaCerdas.
            </p>
          </div>

          <HargaPerPeran />
          <div className="space-y-4">
            {faqs.map((faq, i) => (
              <details
                key={i}
                className="group rounded-2xl border border-zinc-100 bg-zinc-50/50 hover:border-zinc-200 transition-colors overflow-hidden"
              >
                <summary className="flex items-center justify-between p-5 lg:p-6 cursor-pointer text-sm lg:text-base font-semibold text-zinc-900 list-none [&::-webkit-details-marker]:hidden">
                  {faq.q}
                  <span className="ml-4 w-8 h-8 rounded-xl bg-zinc-100 flex items-center justify-center shrink-0 group-open:bg-primary group-open:text-white transition-all duration-300 group-open:rotate-45">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                  </span>
                </summary>
                <div className="px-5 lg:px-6 pb-5 lg:pb-6">
                  <div className="w-8 h-0.5 bg-primary/30 rounded-full mb-4" />
                  <p className="text-sm text-zinc-500 leading-relaxed">
                    {faq.a}
                  </p>
                  {faq.policyHref && (
                    <a
                      href={faq.policyHref}
                      className="mt-2 inline-flex min-h-11 items-center rounded-bc-xs text-sm font-semibold text-bc-accent-strong underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-bc-focus"
                    >
                      Baca Kebijakan Privasi
                    </a>
                  )}
                </div>
              </details>
            ))}
          </div>
        </div>
        <PageFooter />
      </main>
    </>
  );
}
