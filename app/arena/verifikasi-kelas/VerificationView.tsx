import Link from "next/link";
import type { AudienceLane } from "@/lib/arena/audience-policy";

export default function VerificationView({ lane }: { lane: AudienceLane }) {
  const junior = lane.lane === "junior" || lane.lane === "guided";
  return (
    <main className="mx-auto grid min-h-[100dvh] max-w-md content-center gap-5 px-5 py-8">
      <h1 className="text-3xl font-bold text-bc-text">{junior ? "Arena Junior" : "Verifikasi kelas"}</h1>
      <p className="text-base leading-relaxed text-bc-text-2">
        {junior
          ? "Kamu memiliki jalur belajar Junior sesuai kelasmu. Arena reguler tidak digunakan untuk kelas ini."
          : "Kelas atau periode belajar belum terverifikasi. Minta bantuan guru atau administrator sekolah agar jalur belajarmu sesuai."}
      </p>
      {junior && (
        // TWA remains in /arena scope until the learner explicitly follows
        // this link. Do not automatically redirect to a browser tab.
        <Link href="/junior" className="ui-btn ui-btn--primary min-h-11">Buka Arena Junior</Link>
      )}
      <p className="text-sm text-bc-text-3">Riwayat belajar yang sudah ada tidak dihapus.</p>
    </main>
  );
}
