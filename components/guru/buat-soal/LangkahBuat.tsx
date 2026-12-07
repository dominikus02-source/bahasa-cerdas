"use client";

import { useEffect, useState, type ReactNode } from "react";
import { FileUp, PenLine, Sparkles } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { JenisSoal } from "@/lib/soal/tinjau";

type Cara = "nara" | "berkas" | "ketik";

const CARA: { id: Cara; judul: string; deskripsi: string; ikon: typeof Sparkles }[] = [
  { id: "nara", judul: "Buat dengan NARA", deskripsi: "Soal dari materi yang kamu pilih.", ikon: Sparkles },
  { id: "berkas", judul: "Unggah berkas", deskripsi: "Word atau PDF yang sudah berisi soal.", ikon: FileUp },
  { id: "ketik", judul: "Ketik sendiri", deskripsi: "Tulis pertanyaan dan pilihan.", ikon: PenLine },
];

export default function LangkahBuat({
  kelas,
  materi,
  jenis,
  cara,
  jumlah,
  judul,
  kelasPilihan,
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
  kelasPilihan: string[];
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
  const [chip, setChip] = useState<"kelas" | "materi" | "jenis" | null>("materi");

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

      <div className="flex flex-wrap gap-2">
        <Chip label="Kelas" value={kelas || "Pilih"} open={chip === "kelas"} onToggle={() => setChip(chip === "kelas" ? null : "kelas")}>
          <div className="flex flex-wrap gap-2">
            {kelasPilihan.map((item) => (
              <button
                key={item}
                type="button"
                className={buttonClass({ variant: item === kelas ? "soft" : "ghost", size: "sm" })}
                onClick={() => onKelas(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </Chip>
        <Chip label="Bab" value={materi || "Isi materi"} open={chip === "materi"} onToggle={() => setChip(chip === "materi" ? null : "materi")}>
          <Input variant="bc" value={materi} placeholder="Misalnya puisi" aria-label="Bab atau materi" onChange={(event) => onMateri(event.target.value)} />
        </Chip>
        <Chip label="Jenis" value={jenis === "BENAR_SALAH" ? "Benar/salah" : "Pilihan ganda"} open={chip === "jenis"} onToggle={() => setChip(chip === "jenis" ? null : "jenis")}>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={buttonClass({ variant: jenis === "PILIHAN_GANDA" ? "soft" : "ghost", size: "sm" })} onClick={() => onJenis("PILIHAN_GANDA")}>Pilihan ganda</button>
            <button type="button" className={buttonClass({ variant: jenis === "BENAR_SALAH" ? "soft" : "ghost", size: "sm" })} onClick={() => onJenis("BENAR_SALAH")}>Benar/salah</button>
          </div>
        </Chip>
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
        <Button type="button" variant="primary" disabled={!adaSoal} onClick={onLanjut}>Lanjut tinjau</Button>
      </div>
    </div>
  );
}

function Chip({
  label,
  value,
  open,
  onToggle,
  children,
}: {
  label: string;
  value: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 max-w-full">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border border-bc-line bg-bc-surface-2 px-3 py-2 text-left text-sm text-bc-text"
      >
        <span className="text-bc-text-3">{label}</span>
        <span className="break-words font-semibold">{value}</span>
      </button>
      {open ? <div className="mt-2 max-w-full">{children}</div> : null}
    </div>
  );
}

function FormKetik({
  jenis,
  onTambah,
}: {
  jenis: JenisSoal;
  onTambah: (soal: { text: string; options: string[]; correctAnswer: string; explanation: string }) => void;
}) {
  const [text, setText] = useState("");
  const [options, setOptions] = useState<string[]>(["", "", "", ""]);
  const [kunci, setKunci] = useState("");
  const [explanation, setExplanation] = useState("");
  const [galat, setGalat] = useState<string | null>(null);

  useEffect(() => {
    setOptions(jenis === "BENAR_SALAH" ? ["Benar", "Salah"] : ["", "", "", ""]);
    setKunci("");
  }, [jenis]);

  const opsi = jenis === "BENAR_SALAH" ? ["Benar", "Salah"] : options;

  return (
    <form
      className="flex flex-col gap-3 rounded-bc-card border border-bc-line bg-bc-surface p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const bersih = (jenis === "BENAR_SALAH" ? ["Benar", "Salah"] : options).map((item) => item.trim());
        if (!text.trim()) {
          setGalat("Isi pertanyaan.");
          return;
        }
        if (bersih.some((item) => !item) || bersih.length < 2) {
          setGalat("Lengkapi pilihan jawaban.");
          return;
        }
        onTambah({ text: text.trim(), options: bersih, correctAnswer: kunci, explanation: explanation.trim() });
        setText("");
        setOptions(jenis === "BENAR_SALAH" ? ["Benar", "Salah"] : ["", "", "", ""]);
        setKunci("");
        setExplanation("");
        setGalat(null);
      }}
    >
      <Field label="Pertanyaan">
        {(props) => <Textarea {...props} variant="bc" value={text} rows={3} onChange={(event) => setText(event.target.value)} />}
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold text-bc-text">Pilihan</legend>
        <p className="text-sm text-bc-text-3">Ketuk pilihan yang benar.</p>
        {opsi.map((opsiItem, index) => (
          <div key={index} className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              aria-pressed={kunci === String(index)}
              aria-label={`Jadikan pilihan ${index + 1} sebagai kunci`}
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
                onChange={(event) => setOptions(options.map((item, posisi) => (posisi === index ? event.target.value : item)))}
              />
            )}
          </div>
        ))}
      </fieldset>
      <Field label="Pembahasan" hint="Boleh dikosongkan.">
        {(props) => <Textarea {...props} variant="bc" value={explanation} rows={2} onChange={(event) => setExplanation(event.target.value)} />}
      </Field>
      {galat ? <p role="alert" className="text-sm text-bc-danger">{galat}</p> : null}
      <Button type="submit" variant="secondary">Tambah soal</Button>
    </form>
  );
}
