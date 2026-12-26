import type { MateriBukuMenengah } from "@/lib/buku/status-menengah";

function DaftarLangkah({ langkah }: { langkah: readonly string[] }) {
  return (
    <ul className="space-y-2">
      {langkah.map((s, i) => <li key={i}>
        <label className="flex min-h-12 items-start gap-3 rounded-lg border border-bc-line bg-bc-surface-2 p-3">
          <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-bc-accent focus-visible:outline-2" />
          <span>{s}</span>
        </label>
      </li>)}
    </ul>
  );
}

export function MateriMenengah({ materi }: { materi: MateriBukuMenengah }) {
  return (
    <section aria-labelledby="judul-pendamping" className="space-y-4">
      <h2 id="judul-pendamping" className="text-bc-h2 font-semibold">Pendamping kegiatan</h2>
      {materi.pengantar && <p className="text-bc-text-2">{materi.pengantar}</p>}
      {!!materi.langkah?.length && <DaftarLangkah langkah={materi.langkah} />}
      {(["U", "K"] as const).map(edisi => {
        const v = materi.varian?.[edisi];
        return v && <details key={edisi} className="rounded-lg border border-bc-line px-4">
          <summary className="min-h-12 cursor-pointer py-3 font-semibold">{edisi === "U" ? "Edisi Umum" : "Edisi Khusus (KK)"}</summary>
          {v.pengantar && <p className="pb-2">{v.pengantar}</p>}
          <div className="pb-4">{v.langkah && <DaftarLangkah langkah={v.langkah} />}</div>
        </details>;
      })}
      {!!materi.soal?.length && <ol className="space-y-3">{materi.soal.map(({ tanya, pilihan, benar, alasan }, i) =>
        <li key={i} className="space-y-2 rounded-lg border border-bc-line bg-bc-surface-2 p-4">
          <p className="font-semibold">{i + 1}. {tanya}</p>
          <ul className="list-disc space-y-1 pl-5">{pilihan.map((p, j) => <li key={j}>{p}</li>)}</ul>
          <details>
            <summary className="min-h-12 cursor-pointer py-3 font-semibold">Lihat pembahasan</summary>
            <p><strong>{pilihan[benar]}</strong> {alasan}</p>
          </details>
        </li>
      )}</ol>}
      <p className="text-sm text-bc-text-2">Centang langkah yang sudah kamu kerjakan. Centang tidak disimpan dan bukan nilai.</p>
      {materi.catatan && <p className="text-sm text-bc-text-2">{materi.catatan}</p>}
    </section>
  );
}
