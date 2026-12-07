"use client";

import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { normalizeAnswerKey } from "@/lib/soal/answer-key";
import KartuPasangan from "@/components/guru/buat-soal/KartuPasangan";
import { Select } from "@/components/ui/select";
import { bacaDaftar, jawabanDiterima, LABEL_JENIS, simpanDaftar, simpanIsian } from "@/lib/soal/jenis";
import { ringkasSoal, tampilanMurid, tinjauSoal, type DrafSoal } from "@/lib/soal/tinjau";

export default function LangkahTinjau({
  soal,
  tab,
  menyimpan,
  galat,
  onTab,
  onTeks,
  onKunci,
  onUbah,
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
  onUbah: (clientId: string, ubah: { options?: string[]; correctAnswer?: string }) => void;
  onPembahasan: (clientId: string, nilai: string) => void;
  onHapus: (clientId: string) => void;
  onSimpan: () => void;
  onKembali: () => void;
}) {
  const hasilSemua = soal.map((item) => tinjauSoal(item));
  const siap = soal.length > 0 && hasilSemua.every((item) => item.valid);
  const alasanSimpan = hasilSemua.find((item) => item.alasan)?.alasan ?? null;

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
                <p className="mb-3 text-sm font-semibold text-bc-text-3">Soal {urutan + 1} · {LABEL_JENIS[tampilan.type]}</p>
                <p className="mb-3 break-words text-base text-bc-text">{tampilan.text}</p>
                {tampilan.type === "ISIAN_SINGKAT" ? (
                  <p className="rounded-bc-ctl border border-dashed border-bc-line px-4 py-3 text-sm text-bc-text-3">Jawaban singkat</p>
                ) : null}
                {tampilan.type === "MENJODOHKAN" ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-sm text-bc-text-2">Pilih pasangan dari daftar kanan yang teracak.</p>
                    {tampilan.options.map((kiri, indeks) => (
                      <label key={indeks} className="flex flex-col gap-1">
                        <span className="break-words text-sm font-semibold text-bc-text">{kiri}</span>
                        <Select aria-label={`Pasangan untuk ${kiri}`} defaultValue="">
                          <option value="">Pilih pasangan</option>
                          {tampilan.kanan.map((kanan) => (
                            <option key={kanan} value={kanan}>{kanan}</option>
                          ))}
                        </Select>
                      </label>
                    ))}
                  </div>
                ) : null}
                {tampilan.type === "PILIHAN_GANDA" || tampilan.type === "BENAR_SALAH" ? (
                  <div className="flex flex-col gap-2">
                    {tampilan.options.map((opsi, indeks) => (
                      <div key={indeks} className="break-words rounded-bc-ctl border border-bc-line bg-bc-surface-2 px-4 py-3 text-sm text-bc-text">
                        {opsi}
                      </div>
                    ))}
                  </div>
                ) : null}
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
                {item.type === "ISIAN_SINGKAT" ? (
                  <EditorIsian item={item} onUbah={(jawaban) => onUbah(item.clientId, { options: [], correctAnswer: simpanIsian(jawaban) })} />
                ) : null}
                {item.type === "MENJODOHKAN" ? (
                  <EditorJodoh item={item} onUbah={(kiri, kanan) => onUbah(item.clientId, { options: kiri, correctAnswer: simpanDaftar(kanan) })} />
                ) : null}
                {item.type === "PILIHAN_GANDA" || item.type === "BENAR_SALAH" ? (
                  <div role="radiogroup" aria-label={`Kunci soal ${urutan + 1}`} className="mt-3 flex flex-col gap-2">
                    {item.options.map((opsi, indeks) => {
                      const kunci = normalizeAnswerKey(item.options, item.correctAnswer);
                      const aktif = kunci.ok && kunci.index === indeks;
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
                ) : null}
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
      {!siap && alasanSimpan ? <p role="alert" className="text-sm text-bc-danger">{alasanSimpan}</p> : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" variant="ghost" onClick={onKembali}>Kembali</Button>
        {siap ? (
          <Button type="button" variant="primary" block loading={menyimpan} onClick={onSimpan}>Simpan</Button>
        ) : (
          <button type="button" aria-disabled="true" className="inline-flex min-h-11 w-full cursor-not-allowed items-center justify-center rounded-full border border-bc-line bg-bc-surface-2 px-5 text-sm font-semibold text-bc-text-2 sm:w-auto">
            Simpan
          </button>
        )}
      </div>
    </div>
  );
}

function EditorIsian({ item, onUbah }: { item: DrafSoal; onUbah: (jawaban: string[]) => void }) {
  const jawaban = jawabanDiterima(item.correctAnswer);
  const daftar = jawaban.length > 0 ? jawaban : [""];
  return (
    <div className="mt-3 flex flex-col gap-2">
      <p className="text-sm font-semibold text-bc-text">Jawaban yang diterima</p>
      {daftar.map((nilai, index) => (
        <Input
          key={index}
          variant="bc"
          value={nilai}
          aria-label={`Jawaban ${index + 1}`}
          onChange={(event) => onUbah(daftar.map((itemJawaban, posisi) => (posisi === index ? event.target.value : itemJawaban)))}
        />
      ))}
      <button type="button" className="self-start text-sm font-semibold text-bc-accent-strong" onClick={() => onUbah([...daftar, ""])}>Tambah jawaban</button>
    </div>
  );
}

function EditorJodoh({ item, onUbah }: { item: DrafSoal; onUbah: (kiri: string[], kanan: string[]) => void }) {
  const kanan = bacaDaftar(item.correctAnswer);
  const panjang = Math.max(item.options.length, kanan.length, 2);
  const baris = Array.from({ length: panjang }, (_, index) => ({
    kiri: item.options[index] ?? "",
    kanan: kanan[index] ?? "",
  }));
  const tulis = (berikut: { kiri: string; kanan: string }[]) => onUbah(
    berikut.map((pasangan) => pasangan.kiri),
    berikut.map((pasangan) => pasangan.kanan),
  );
  return (
    <div className="mt-3 flex flex-col gap-2">
      <p className="text-sm font-semibold text-bc-text">Pasangan</p>
      {baris.map((pasangan, index) => (
        <KartuPasangan
          key={index}
          nomor={index + 1}
          kiri={pasangan.kiri}
          kanan={pasangan.kanan}
          onKiri={(nilai) => tulis(baris.map((barisItem, posisi) => (posisi === index ? { ...barisItem, kiri: nilai } : barisItem)))}
          onKanan={(nilai) => tulis(baris.map((barisItem, posisi) => (posisi === index ? { ...barisItem, kanan: nilai } : barisItem)))}
          onHapus={() => tulis(baris.filter((_, posisi) => posisi !== index))}
        />
      ))}
      <button type="button" className="self-start min-h-11 text-sm font-semibold text-bc-accent-strong" onClick={() => tulis([...baris, { kiri: "", kanan: "" }])}>Tambah pasangan</button>
    </div>
  );
}
