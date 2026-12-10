import Link from "next/link";

export function ContohPresentasiFelix() {
  return (
    <section aria-labelledby="contoh-felix" className="space-y-4">
      <h2 id="contoh-felix" className="text-lg font-semibold">Baca contoh presentasi</h2>
      <p role="status" className="rounded-lg bg-bc-surface-2 p-3 text-sm text-bc-text-2">
        Video belum tersedia. Kamu bisa memakai contoh teks ini untuk berlatih.
      </p>
      <blockquote className="rounded-lg border border-bc-line p-4 leading-relaxed">
        Selamat pagi, teman-teman. Nama saya Felix. Sepulang sekolah, saya biasa membuat pesawat kertas.
        Kalau pesawatnya berbelok, saya periksa apakah lipatan kedua sayapnya sama.
        Saya ingin berlatih bicara lebih pelan supaya cerita saya mudah diikuti.
        Terima kasih sudah mendengarkan.
      </blockquote>
      <div>
        <h3 className="font-semibold">Coba amati</h3>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Mana kalimat yang membuka presentasi, menceritakan kebiasaan, dan menutupnya?</li>
          <li>Mengapa Felix memakai kata <em>saya</em> saat berbicara di depan kelas? Detail apa yang membuat kebiasaannya mudah kamu bayangkan?</li>
        </ol>
      </div>
      <Link href="/b/BC-K4-B1-11" prefetch={false} className="inline-flex min-h-11 items-center rounded-lg border border-bc-line px-4 font-semibold text-bc-accent-strong focus-visible:outline-2">
        Siapkan presentasimu
      </Link>
    </section>
  );
}
