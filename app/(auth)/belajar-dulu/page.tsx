import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Mail, Gamepad2, ChevronRight } from "lucide-react";
import BermainKataGame from "@/components/game/BermainKataGame";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { guestLearningHref, guestLearningLoginHref } from "@/lib/auth/guest-learning";
import { pendingStudentRoleHref } from "@/lib/auth/pending-student-registration";
import GuestPractice from "./practice";

export const metadata: Metadata = {
  title: "Belajar dulu",
  robots: { index: false, follow: false },
};

export default async function GuestLearningPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const pending = query.cek_email === "1";
  const pendingGuardian = query.menunggu_wali === "1";
  const loginHref = guestLearningLoginHref(
    typeof query.next === "string" ? query.next : undefined,
    query.bc_app === "1",
  );

  // Preserve only safe lesson context and navigation hints. No guest flag
  // is an authorization or enables any Arena API.
  const room = new URL(guestLearningHref(typeof query.next === "string" ? query.next : undefined, query.bc_app === "1", pending), "https://www.bahasacerdas.com");
  if (pendingGuardian) room.searchParams.set("menunggu_wali", "1");
  const roomHref = room.pathname + room.search;
  const game = new URL(room);
  game.searchParams.set("gim", "bermain-kata");
  const gameHref = game.pathname + game.search;
  if (query.gim === "bermain-kata") {
    return <BermainKataGame guestMode backHref={roomHref} />;
  }

  return (
    <section className="mx-auto min-h-screen w-full max-w-2xl space-y-5 px-4 py-6 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow="BahasaCerdas · Latihan tamu"
        title="Belajar dulu"
        tone="murid"
        icon={<BookOpen size={22} />}
        description="Coba latihan Bahasa Indonesia sekarang. Hasil latihan tamu tidak disimpan ke akun atau dikirim ke guru."
      />

      {pending && <aside aria-label="Pengingat konfirmasi email">
        <Alert
          tone="info"
          icon={<Mail size={18} aria-hidden />}
          title="Konfirmasi email setelah belajar"
        >
          Buka tautan konfirmasi dari BahasaCerdas. Kalau belum terlihat, cek folder Spam.
          Setelah itu, masuk untuk melanjutkan pendaftaran. Akun murid dapat membuka kelas dan menyimpan nilai setelah pemeriksaan dan persetujuan orang tua atau wali selesai.
        </Alert>
        <Link className={buttonClass({ variant: "secondary", size: "md", className: "mt-3" })} href={loginHref}>
          Sudah konfirmasi? Masuk
        </Link>
      </aside>}

      {pendingGuardian && <aside aria-label="Lanjutkan pendaftaran">
        <Alert tone="info" title="Akun sementara">Kamu boleh belajar sekarang. Untuk membuka kelas dan menyimpan nilai, aktifkan akun bersama wali nanti.</Alert>
        <Link className={buttonClass({ variant: "secondary", size: "md" })} href={pendingStudentRoleHref(
          typeof query.next === "string" ? query.next : undefined, query.bc_app === "1"
        )}>Kembali ke pendaftaran</Link>
      </aside>}

      <Link href={gameHref} prefetch={false} className="flex min-h-20 items-center gap-3 rounded-2xl border border-bc-line bg-bc-surface p-4 text-bc-text transition-colors hover:bg-bc-field">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-bc-field text-bc-accent-strong"><Gamepad2 size={25} /></span>
        <span className="min-w-0 flex-1">
          <strong className="block">Bermain Kata · Gim solo</strong>
          <span className="block text-sm text-bc-text-2">Susun huruf, lengkapi kata dan kalimat, serta makna kata. TK–SD; tanpa penyimpanan poin.</span>
        </span>
        <ChevronRight className="shrink-0" aria-hidden size={20} />
      </Link>
      <GuestPractice />
    </section>
  );
}
