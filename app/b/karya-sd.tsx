import type { cariPanduanKaryaSD } from "@/lib/buku/karya-sd";

export function PanduanKaryaBukuSD({ panduan }: { panduan: NonNullable<ReturnType<typeof cariPanduanKaryaSD>> }) {
  return (
    <section aria-labelledby="langkah-karya" className="space-y-3">
      <h2 id="langkah-karya" className="text-lg font-semibold">Langkah kegiatan</h2>
      <p>{panduan.pengantar}</p>
      <ol className="list-decimal space-y-2 pl-5">
        {panduan.langkah.map(langkah => <li key={langkah}>{langkah}</li>)}
      </ol>
      {panduan.contoh && <p><strong>Contoh rekaan:</strong> {panduan.contoh}</p>}
      {panduan.apresiasi && (
        <div className="space-y-2">
          <h3 className="font-semibold">Apresiasi karya teman</h3>
          <p>{panduan.apresiasi}</p>
        </div>
      )}
      <p className="rounded-lg bg-bc-surface-2 p-4">{panduan.catatan}</p>
    </section>
  );
}
