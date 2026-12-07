"use client";

import { useState } from "react";
import { Gamepad2, Send, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

type JenisKirim = "LATIHAN" | "TUGAS" | "UJIAN";

const JENIS: { id: JenisKirim; label: string }[] = [
  { id: "LATIHAN", label: "Latihan" },
  { id: "TUGAS", label: "Tugas" },
  { id: "UJIAN", label: "Ujian" },
];

export default function LangkahPakai({
  judul,
  isPublic,
  mengirim,
  galat,
  dialogTerbuka,
  onKirim,
  onMain,
  onMintaBagikan,
  onTutupBagikan,
  onKonfirmasiBagikan,
  onKembali,
}: {
  judul: string;
  isPublic: boolean;
  mengirim: boolean;
  galat: string | null;
  dialogTerbuka: boolean;
  onKirim: (jenis: JenisKirim) => void;
  onMain: () => void;
  onMintaBagikan: () => void;
  onTutupBagikan: () => void;
  onKonfirmasiBagikan: () => void;
  onKembali: () => void;
}) {
  const [jenis, setJenis] = useState<JenisKirim>("LATIHAN");

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-bc-text-2">
        {judul} tersimpan di bankmu. Langkah ini boleh dilewati.
      </p>
      <div className="flex flex-col gap-3">
        <section className="flex flex-col gap-3 rounded-bc-card border border-bc-line bg-bc-surface p-4 shadow-bc-1">
          <div className="flex items-center gap-2 text-bc-text">
            <Send size={18} aria-hidden="true" />
            <h2 className="text-base font-bold">Kirim ke Kelas</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {JENIS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={jenis === item.id}
                onClick={() => setJenis(item.id)}
                className={`min-h-11 rounded-full px-4 text-sm font-semibold ${jenis === item.id ? "bg-bc-brand text-bc-on-brand" : "bg-bc-surface-2 text-bc-text"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <Button type="button" variant="primary" loading={mengirim} onClick={() => onKirim(jenis)}>Lanjut ke kelas</Button>
          <p className="text-sm text-bc-text-3">Tenggat dan pemberitahuan diatur di halaman kirim.</p>
        </section>
        <Button type="button" variant="secondary" block onClick={onMain}>
          <Gamepad2 size={18} aria-hidden="true" />
          Mainkan di Main Bersama
        </Button>
        <Button type="button" variant="ghost" block onClick={onMintaBagikan}>
          <Share2 size={18} aria-hidden="true" />
          {isPublic ? "Cabut dari publik" : "Bagikan ke Publik"}
        </Button>
      </div>
      {galat ? <p role="alert" className="text-sm text-bc-danger">{galat}</p> : null}
      <Button type="button" variant="quiet" onClick={onKembali}>Kembali ke tinjauan</Button>
      <Modal
        variant="bc"
        isOpen={dialogTerbuka}
        onClose={onTutupBagikan}
        title={isPublic ? "Cabut dari publik" : "Bagikan ke publik"}
        description={
          isPublic
            ? "Guru lain tidak bisa menyalin lagi. Salinan yang sudah ada tetap milik mereka."
            : "Guru lain hanya bisa menyalin. Namamu tampil sebagai pembuat. Kamu bisa mencabut kapan saja."
        }
        actions={
          <>
            <Button type="button" variant="ghost" onClick={onTutupBagikan}>Nanti saja</Button>
            <Button type="button" variant="primary" loading={mengirim} onClick={onKonfirmasiBagikan}>
              {isPublic ? "Cabut" : "Bagikan"}
            </Button>
          </>
        }
      >
        {null}
      </Modal>
    </div>
  );
}
