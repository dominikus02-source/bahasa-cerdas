import type { MateriBukuMenengah } from "@/lib/buku/status-menengah";
import { Card } from "@/components/ui/card";
import { BukuPanelHeader } from "./buku-ui";

function DaftarLangkah({ langkah }: { langkah: readonly string[] }) {
  return (
    <ul className="space-y-2">
      {langkah.map((s, i) => <li key={i}>
        <label className="bb-choice cursor-pointer">
          <input type="checkbox"  />
          <span>{s}</span>
        </label>
      </li>)}
    </ul>
  );
}

export function MateriMenengah({ materi }: { materi: MateriBukuMenengah }) {
  return (
    <Card as="section" variant="surface" aria-labelledby="judul-pendamping" className="bb-panel">
      <BukuPanelHeader kategori="panduan" id="judul-pendamping" title="Pendamping kegiatan"/>
      {materi.pengantar && <p className="text-bc-text-2">{materi.pengantar}</p>}
      {!!materi.langkah?.length && <DaftarLangkah langkah={materi.langkah} />}
      {(["U", "K"] as const).map(edisi => {
        const v = materi.varian?.[edisi];
        return v && <details key={edisi} className="bb-disclosure">
          <summary >{edisi === "U" ? "Edisi Umum" : "Edisi Khusus (KK)"}</summary>
          {v.pengantar && <p className="pb-2">{v.pengantar}</p>}
          <div className="pb-4">{v.langkah && <DaftarLangkah langkah={v.langkah} />}</div>
        </details>;
      })}
      {!!materi.soal?.length && <ol className="space-y-3">{materi.soal.map(({ tanya, pilihan, benar, alasan }, i) =>
        <li key={i} className="bb-scene">
          <p className="font-semibold">{i + 1}. {tanya}</p>
          <ul className="list-disc space-y-1 pl-5">{pilihan.map((p, j) => <li key={j}>{p}</li>)}</ul>
          <details className="bb-disclosure">
            <summary>Lihat pembahasan</summary>
            <p><strong>{pilihan[benar]}</strong> {alasan}</p>
          </details>
        </li>
      )}</ol>}
      <p className="text-sm text-bc-text-2">Centang langkah yang sudah kamu kerjakan. Centang tidak disimpan dan bukan nilai.</p>
      {materi.catatan && <p className="text-sm text-bc-text-2">{materi.catatan}</p>}
    </Card>
  );
}
