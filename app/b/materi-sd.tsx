import type { cariMateriSD } from "@/lib/buku/materi-sd";

export function MateriBukuSD({ materi }: { materi: NonNullable<ReturnType<typeof cariMateriSD>> }) {
  return (
    <section aria-labelledby="judul-bahan-ajar" className="space-y-3">
      <h2 id="judul-bahan-ajar" className="text-lg font-semibold">
        {materi.lema ? "Kosakata pilihan" : "Coba sendiri"}
      </h2>
      <p className="text-bc-text-2">{materi.pengantar}</p>
      {materi.tabel && (
        <table className="w-full table-fixed border-collapse text-sm">
          <caption className="pb-2 text-left font-semibold">{materi.tabel.judul}</caption>
          <thead><tr>{materi.tabel.kolom.map(kolom => <th key={kolom} scope="col" className="border border-bc-line bg-bc-surface-2 px-2 py-2 text-left">{kolom}</th>)}</tr></thead>
          <tbody>{materi.tabel.baris.map((baris, i) => (
            <tr key={i}>{baris.map((isi, j) => j === 0
              ? <th key={j} scope="row" className="border border-bc-line px-2 py-2 text-left font-medium">{isi}</th>
              : <td key={j} className="border border-bc-line px-2 py-2">{isi}</td>)}</tr>
          ))}</tbody>
        </table>
      )}
      {materi.lema ? (
        <ul className="space-y-2">
          {materi.lema.map(({ kata, makna, contoh }) => (
            <li key={kata}>
              <details className="rounded-lg border border-bc-line bg-bc-surface-2 px-4">
                <summary className="min-h-12 cursor-pointer py-3 font-semibold focus-visible:outline-2">{kata}</summary>
                <p className="pb-2">{makna}</p>
                <p className="pb-4 text-bc-text-2">Contoh: {contoh}</p>
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <ol className="space-y-3">
          {materi.soal.map(({ tanya, pilihan, benar, alasan }, i) => (
            <li key={tanya} className="space-y-2 rounded-lg border border-bc-line bg-bc-surface-2 p-4">
              <p className="font-semibold">{i + 1}. {tanya}</p>
              <ul className="list-disc space-y-1 pl-5">{pilihan.map(p => <li key={p}>{p}</li>)}</ul>
              <details>
                <summary className="min-h-12 cursor-pointer py-3 font-semibold focus-visible:outline-2">Lihat pembahasan</summary>
                <p className="pb-2"><strong>{pilihan[benar]}</strong> {alasan}</p>
              </details>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
