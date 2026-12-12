"use client";

import { useEffect, useState } from "react";
import { FileUp, PenLine, Sparkles } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import KartuPasangan from "@/components/guru/buat-soal/KartuPasangan";
import { LABEL_JENIS, periksaKunci, simpanIsian, type JenisSoal } from "@/lib/soal/jenis";
import { KODE_KELAS, labelKelas, nomorKelas } from "@/lib/kelas/nomor";

type Cara = "nara" | "berkas" | "ketik";

const CARA: { id: Cara; judul: string; deskripsi: string; ikon: typeof Sparkles }[] = [
  { id: "nara", judul: "Buat dengan NARA", deskripsi: "Soal dari materi yang kamu pilih.", ikon: Sparkles },
  { id: "berkas", judul: "Unggah berkas", deskripsi: "Word atau PDF yang sudah berisi soal.", ikon: FileUp },
  { id: "ketik", judul: "Ketik sendiri", deskripsi: "Tulis pertanyaan dan kunci.", ikon: PenLine },
];

export default function LangkahBuat({
  kelas,
  materi,
  jenis,
  cara,
  jumlah,
  judul,
  sibuk,
  galat,
  onKelas,
  onMateri,
  onJenis,
  onCara,
  onJumlah,
  onJudul,
  onNara,
  onBerkas,
  onTambah,
  onSalin,
  onLanjut,
  adaSoal,
}: {
  kelas: string;
  materi: string;
  jenis: JenisSoal;
  cara: Cara;
  jumlah: number;
  judul: string;
  sibuk: boolean;
  galat: string | null;
  onKelas: (nilai: string) => void;
  onMateri: (nilai: string) => void;
  onJenis: (nilai: JenisSoal) => void;
  onCara: (nilai: Cara) => void;
  onJumlah: (nilai: number) => void;
  onJudul: (nilai: string) => void;
  onNara: () => void;
  onBerkas: (berkas: File) => void;
  onTambah: (soal: { text: string; options: string[]; correctAnswer: string; explanation: string }) => void;
  onSalin: () => void;
  onLanjut: () => void;
  adaSoal: boolean;
}) {
  const [chip, setChip] = useState<"kelas" | "materi" | "jenis" | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <Field label="Judul paket">
        {(props) => (
          <Input
            {...props}
            variant="bc"
            value={judul}
            placeholder="Misalnya latihan puisi"
            onChange={(event) => onJudul(event.target.value)}
          />
        )}
      </Field>

      <div>
        <div className="flex flex-wrap gap-2">
          <ChipTombol label="Kelas" value={nomorKelas(kelas)?.toString() ?? (kelas || "Pilih")} open={chip === "kelas"} onToggle={() => setChip(chip === "kelas" ? null : "kelas")} />
          <ChipTombol label="Bab" value={materi || "Isi materi"} open={chip === "materi"} onToggle={() => setChip(chip === "materi" ? null : "materi")} />
          <ChipTombol label="Jenis" value={LABEL_JENIS[jenis]} open={chip === "jenis"} onToggle={() => setChip(chip === "jenis" ? null : "jenis")} />
        </div>
        {chip ? (
          <div className="mt-3 w-full rounded-bc-card border border-bc-line bg-bc-surface p-3 shadow-bc-2">
            {chip === "kelas" ? (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Pilih kelas">
                {KODE_KELAS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={buttonClass({
                      variant: nomorKelas(kelas) === Number(item) ? "soft" : "ghost",
                      size: "sm",
                      className: "shrink-0 whitespace-nowrap",
                    })}
                    onClick={() => { onKelas(item); setChip(null); }}
                  >
                    {labelKelas(item)}
                  </button>
                ))}
              </div>
            ) : null}
            {chip === "materi" ? (
              <Input variant="bc" value={materi} placeholder="Misalnya puisi" aria-label="Bab atau materi" onChange={(event) => onMateri(event.target.value)} />
            ) : null}
            {chip === "jenis" ? (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Jenis soal">
                {(Object.keys(LABEL_JENIS) as JenisSoal[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={buttonClass({ variant: jenis === item ? "soft" : "ghost", size: "sm", className: "shrink-0 whitespace-nowrap" })}
                    onClick={() => { onJenis(item); setChip(null); }}
                  >
                    {LABEL_JENIS[item]}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {CARA.map((item) => {
          const Ikon = item.ikon;
          const aktif = cara === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={aktif}
              onClick={() => onCara(item.id)}
              className={`flex min-h-11 w-full flex-col items-start gap-2 rounded-bc-card border p-4 text-left shadow-bc-1 ${aktif ? "border-bc-violet bg-bc-violet-soft" : "border-bc-line bg-bc-surface"}`}
            >
              <span className="ui-icon-box" aria-hidden="true"><Ikon size={22} /></span>
              <span className="text-base font-bold text-bc-text">{item.judul}</span>
              <span className="text-sm text-bc-text-2">{item.deskripsi}</span>
            </button>
          );
        })}
      </div>

      {cara === "nara" ? (
        <div className="flex flex-col gap-3 rounded-bc-card border border-bc-line bg-bc-surface p-4">
          <label className="text-sm font-semibold text-bc-text" htmlFor="jumlah-soal">Jumlah soal</label>
          <Select id="jumlah-soal" value={String(jumlah)} onChange={(event) => onJumlah(Number(event.target.value))}>
            <option value="5">5 soal</option>
            <option value="10">10 soal</option>
            <option value="15">15 soal</option>
          </Select>
          <Button type="button" variant="primary" loading={sibuk} disabled={!materi.trim() || !kelas} onClick={onNara}>
            Buat draf
          </Button>
        </div>
      ) : null}

      {cara === "berkas" ? (
        <div className="flex flex-col gap-3 rounded-bc-card border border-bc-line bg-bc-surface p-4">
          <p className="text-sm text-bc-text-2">Word atau PDF, paling besar 3 MB. Isian singkat dilewati.</p>
          <input
            id="berkas-soal"
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="sr-only"
            onChange={(event) => {
              const berkas = event.target.files?.[0];
              event.target.value = "";
              if (berkas) onBerkas(berkas);
            }}
          />
          <label htmlFor="berkas-soal" className={buttonClass({ variant: "secondary", className: sibuk ? "pointer-events-none opacity-60" : "" })}>
            {sibuk ? "Membaca berkas..." : "Pilih berkas"}
          </label>
        </div>
      ) : null}

      {cara === "ketik" ? (
        <FormKetik jenis={jenis} onTambah={onTambah} />
      ) : null}

      {galat ? <p role="alert" className="text-sm text-bc-danger">{galat}</p> : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button type="button" className="text-left text-sm font-semibold text-bc-accent-strong underline-offset-2 hover:underline" onClick={onSalin}>
          Salin dari bank
        </button>
        <button
          type="button"
          onClick={onLanjut}
          disabled={!adaSoal}
          aria-disabled={!adaSoal}
          className={adaSoal
            ? buttonClass({ variant: "primary" })
            : "inline-flex min-h-11 cursor-not-allowed items-center justify-center rounded-full border border-bc-line bg-bc-surface-2 px-5 text-sm font-semibold text-bc-text-2"}
        >
          Lanjut tinjau
        </button>
      </div>
    </div>
  );
}

function ChipTombol({
  label,
  value,
  open,
  onToggle,
}: {
  label: string;
  value: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3 py-2 text-sm ${open ? "border-bc-violet bg-bc-violet-soft text-bc-text" : "border-bc-line bg-bc-surface-2 text-bc-text"}`}
    >
      <span className="text-bc-text-2">{label}</span>
      <span className="font-semibold">{value}</span>
    </button>
  );
}

function awalOpsi(jenis: JenisSoal): string[] {
  if (jenis === "BENAR_SALAH") return ["Benar", "Salah"];
  if (jenis === "MENJODOHKAN") return ["", ""];
  if (jenis === "ISIAN_SINGKAT") return [""];
  return ["", "", "", ""];
}

function FormKetik({
  jenis,
  onTambah,
}: {
  jenis: JenisSoal;
  onTambah: (soal: { text: string; options: string[]; correctAnswer: string; explanation: string }) => void;
}) {
  const [text, setText] = useState("");
  const [options, setOptions] = useState<string[]>(awalOpsi("PILIHAN_GANDA"));
  const [kanan, setKanan] = useState<string[]>(["", ""]);
  const [kunci, setKunci] = useState("");
  const [explanation, setExplanation] = useState("");
  const [galat, setGalat] = useState<string | null>(null);

  useEffect(() => {
    setOptions(awalOpsi(jenis));
    setKanan(["", ""]);
    setKunci("");
    setGalat(null);
  }, [jenis]);

  const opsi = jenis === "BENAR_SALAH" ? ["Benar", "Salah"] : options;

  return (
    <form
      className="flex flex-col gap-3 rounded-bc-card border border-bc-line bg-bc-surface p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const pertanyaan = text.trim();
        let bersih = opsi.map((item) => item.trim());
        let jawaban = kunci;
        if (jenis === "ISIAN_SINGKAT") {
          bersih = [];
          jawaban = simpanIsian(options);
        } else if (jenis === "MENJODOHKAN") {
          bersih = options.map((item) => item.trim());
          jawaban = simpanIsian(kanan);
        }
        const hasil = periksaKunci({ type: jenis, text: pertanyaan, options: bersih, correctAnswer: jawaban });
        if (!hasil.ok) {
          setGalat(hasil.alasan);
          return;
        }
        onTambah({ text: pertanyaan, options: bersih, correctAnswer: jawaban, explanation: explanation.trim() });
        setText("");
        setOptions(awalOpsi(jenis));
        setKanan(["", ""]);
        setKunci("");
        setExplanation("");
        setGalat(null);
      }}
    >
      <Field label="Pertanyaan">
        {(props) => <Textarea {...props} variant="bc" value={text} rows={3} onChange={(event) => setText(event.target.value)} />}
      </Field>
      {jenis === "ISIAN_SINGKAT" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold text-bc-text">Jawaban yang diterima</legend>
          <p className="text-sm text-bc-text-3">Huruf besar dan spasi tidak dibedakan.</p>
          {options.map((item, index) => (
            <Input
              key={index}
              variant="bc"
              value={item}
              aria-label={`Jawaban ${index + 1}`}
              onChange={(event) => {
                const nilai = event.target.value;
                setOptions((sekarang) => sekarang.map((item, posisi) => (posisi === index ? nilai : item)));
              }}
            />
          ))}
          <button type="button" className="self-start text-sm font-semibold text-bc-accent-strong" onClick={() => setOptions([...options, ""])}>Tambah jawaban</button>
        </fieldset>
      ) : null}
      {jenis === "MENJODOHKAN" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold text-bc-text">Pasangan</legend>
          <p className="text-sm text-bc-text-3">Minimal dua. Sisi kanan tidak boleh sama. Murid melihat kanan teracak.</p>
          {options.map((item, index) => (
            <KartuPasangan
              key={index}
              nomor={index + 1}
              kiri={item}
              kanan={kanan[index] ?? ""}
              onKiri={(nilai) => setOptions((sekarang) => sekarang.map((item, posisi) => (posisi === index ? nilai : item)))}
              onKanan={(nilai) => setKanan((sekarang) => sekarang.map((item, posisi) => (posisi === index ? nilai : item)))}
              onHapus={() => {
                setOptions((sekarang) => sekarang.filter((_, posisi) => posisi !== index));
                setKanan((sekarang) => sekarang.filter((_, posisi) => posisi !== index));
              }}
            />
          ))}
          <button type="button" className="self-start text-sm font-semibold text-bc-accent-strong" onClick={() => { setOptions((sekarang) => [...sekarang, ""]); setKanan((sekarang) => [...sekarang, ""]); }}>Tambah pasangan</button>
        </fieldset>
      ) : null}
      {jenis === "PILIHAN_GANDA" || jenis === "BENAR_SALAH" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold text-bc-text">{jenis === "BENAR_SALAH" ? "Kunci" : "Pilihan"}</legend>
          <p className="text-sm text-bc-text-3">Ketuk pilihan yang benar.</p>
          {opsi.map((opsiItem, index) => (
            <div key={index} className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                aria-pressed={kunci === String(index)}
                aria-label={jenis === "BENAR_SALAH" ? `Kunci ${opsiItem}` : `Jadikan pilihan ${index + 1} sebagai kunci`}
                onClick={() => setKunci(String(index))}
                className={`h-11 w-11 shrink-0 rounded-full border text-sm font-bold ${kunci === String(index) ? "border-bc-accent bg-bc-accent-soft text-bc-accent-strong" : "border-bc-line text-bc-text-2"}`}
              >
                {index + 1}
              </button>
              {jenis === "BENAR_SALAH" ? (
                <span className="text-bc-text">{opsiItem}</span>
              ) : (
                <Input
                  variant="bc"
                  value={options[index] ?? ""}
                  aria-label={`Pilihan ${index + 1}`}
                  onChange={(event) => {
                    const nilai = event.target.value;
                    setOptions((sekarang) => sekarang.map((item, posisi) => (posisi === index ? nilai : item)));
                  }}
                />
              )}
            </div>
          ))}
        </fieldset>
      ) : null}
      <Field label="Pembahasan" hint="Boleh dikosongkan.">
        {(props) => <Textarea {...props} variant="bc" value={explanation} rows={2} onChange={(event) => setExplanation(event.target.value)} />}
      </Field>
      {galat ? <p role="alert" className="text-sm text-bc-danger">{galat}</p> : null}
      <Button type="submit" variant="secondary">Tambah soal</Button>
    </form>
  );
}
