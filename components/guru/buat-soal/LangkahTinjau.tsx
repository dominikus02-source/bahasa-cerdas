"use client";

import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ringkasSoal, tampilanMurid, tinjauSoal, type DrafSoal } from "@/lib/soal/tinjau";

export default function LangkahTinjau({
  soal,
  tab,
  menyimpan,
  galat,
  onTab,
  onTeks,
  onKunci,
  onPembahasan,
  onHapus,
  onSimpan,
  onKembali,
}: {
  soal: DrafSoal[];
  tab: "murid" | "kunci";
  menyimpan: boolean;
  galat: string | null;
  onTab: (nilai: "murid" | "kunci") => void;
  onTeks: (clientId: string, nilai: string) => void;
  onKunci: (clientId: string, indeks: number) => void;
  onPembahasan: (clientId: string, nilai: string) => void;
  onHapus: (clientId: string) => void;
  onSimpan: () => void;
  onKembali: () => void;
}) {
  const siap = soal.length > 0 && soal.every((item) => tinjauSoal(item).valid);

  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-bc-ctl bg-bc-surface-2 px-4 py-3 text-sm font-semibold text-bc-text shadow-bc-1">
        {ringkasSoal(soal)}
      </p>
      <Tabs variant="bc" value={tab} onValueChange={(nilai) => onTab(nilai === "kunci" ? "kunci" : "murid")}>
        <TabsList block>
          <TabsTrigger value="murid">Tampilan murid</TabsTrigger>
          <TabsTrigger value="kunci">Kunci jawaban</TabsTrigger>
        </TabsList>
        <TabsContent value="murid" className="mt-4 flex flex-col gap-3">
          {soal.map((item, urutan) => {
            const tampilan = tampilanMurid(item);
            return (
              <article key={item.clientId} className="rounded-bc-card border border-bc-line bg-bc-surface p-4 shadow-bc-1">
                <p className="mb-3 text-sm font-semibold text-bc-text-3">Soal {urutan + 1}</p>
                <p className="mb-3 break-words text-base text-bc-text">{tampilan.text}</p>
                <div className="flex flex-col gap-2">
                  {tampilan.options.map((opsi, indeks) => (
                    <div key={indeks} className="break-words rounded-bc-ctl border border-bc-line bg-bc-surface-2 px-4 py-3 text-sm text-bc-text">
                      {opsi}
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </TabsContent>
        <TabsContent value="kunci" className="mt-4 flex flex-col gap-3">
          {soal.map((item, urutan) => {
            const hasil = tinjauSoal(item);
            return (
              <article
                key={item.clientId}
                className={`rounded-bc-card border p-4 shadow-bc-1 ${hasil.valid ? "border-bc-line bg-bc-surface" : "border-bc-danger bg-bc-danger-soft"}`}
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-bc-text-3">Soal {urutan + 1}</p>
                  {hasil.valid ? null : <Badge tone="danger" icon={<AlertTriangle size={12} aria-hidden="true" />}>Tanpa kunci</Badge>}
                </div>
                <label className="mb-1 block text-sm font-semibold text-bc-text" htmlFor={`teks-${item.clientId}`}>Pertanyaan</label>
                <Textarea id={`teks-${item.clientId}`} variant="bc" rows={3} value={item.text} onChange={(event) => onTeks(item.clientId, event.target.value)} />
                <div role="radiogroup" aria-label={`Kunci soal ${urutan + 1}`} className="mt-3 flex flex-col gap-2">
                  {item.options.map((opsi, indeks) => {
                    const aktif = hasil.valid && hasil.index === indeks;
                    return (
                      <button
                        key={indeks}
                        type="button"
                        role="radio"
                        aria-checked={aktif}
                        onClick={() => onKunci(item.clientId, indeks)}
                        className={`break-words rounded-bc-ctl border px-4 py-3 text-left text-sm ${aktif ? "border-bc-accent bg-bc-accent-soft font-semibold text-bc-accent-strong" : "border-bc-line bg-bc-surface text-bc-text"}`}
                      >
                        {opsi || `Pilihan ${indeks + 1} kosong`}
                      </button>
                    );
                  })}
                </div>
                {!hasil.valid && hasil.alasan ? <p role="alert" className="mt-2 text-sm text-bc-danger">{hasil.alasan}</p> : null}
                <label className="mb-1 mt-3 block text-sm font-semibold text-bc-text" htmlFor={`bahas-${item.clientId}`}>Pembahasan</label>
                <Textarea id={`bahas-${item.clientId}`} variant="bc" rows={2} value={item.explanation} onChange={(event) => onPembahasan(item.clientId, event.target.value)} />
                <button type="button" className="mt-3 text-sm font-semibold text-bc-danger" onClick={() => onHapus(item.clientId)}>Keluarkan soal</button>
              </article>
            );
          })}
        </TabsContent>
      </Tabs>
      {galat ? <p role="alert" className="text-sm text-bc-danger">{galat}</p> : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" variant="ghost" onClick={onKembali}>Kembali</Button>
        <Button type="button" variant="primary" block disabled={!siap} loading={menyimpan} onClick={onSimpan}>Simpan</Button>
      </div>
    </div>
  );
}
