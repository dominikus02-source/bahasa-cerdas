import type { cariLatihanTkaSD } from "@/lib/buku/tka-sd";

export function PratinjauTkaSD({ latihan }: { latihan: NonNullable<ReturnType<typeof cariLatihanTkaSD>> }) {
  return (
    <section aria-labelledby="judul-pemanasan-tka" className="space-y-3">
      <p role="status" className="rounded-lg bg-bc-surface-2 p-4">
        Simulasi daring untuk kode ini belum tersedia. Coba latihan singkat ini tanpa penghitung waktu atau kuota.
      </p>
      <h2 id="judul-pemanasan-tka" className="text-lg font-semibold">{latihan.judul}</h2>
      <p className="text-sm text-bc-text-2">Latihan pendamping. Bukan soal resmi TKA.</p>
      <p>{latihan.bacaan}</p>
      <p className="font-semibold">{latihan.tanya}</p>
      <p>Coba jawab di buku catatanmu sebelum membuka contoh jawaban.</p>
      <details className="rounded-lg border border-bc-line bg-bc-surface-2 px-4">
        <summary className="min-h-12 cursor-pointer py-3 font-semibold focus-visible:outline-2">Lihat contoh jawaban</summary>
        <p className="pb-4">{latihan.contoh}</p>
      </details>
    </section>
  );
}
