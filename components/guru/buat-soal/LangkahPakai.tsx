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
  catatanMain,
  mainMati,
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
  catatanMain: string | null;
  mainMati: boolean;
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <section className="flex h-full flex-col gap-3 rounded-bc-card border border-bc-line bg-bc-surface p-4 shadow-bc-1">
          <span className="ui-icon-box" aria-hidden="true"><Send size={22} /></span>
          <h2 className="text-base font-bold text-bc-text">Kirim ke Kelas</h2>
          <p className="text-sm text-bc-text-2">Latihan, tugas, atau ujian. Tenggat diatur berikutnya.</p>
          <div className="flex flex-wrap gap-2">
            {JENIS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={jenis === item.id}
                onClick={() => setJenis(item.id)}
                className={`min-h-11 rounded-full px-3 text-sm font-semibold ${jenis === item.id ? "bg-bc-brand text-bc-on-brand" : "border border-bc-line bg-bc-surface-2 text-bc-text"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <Button type="button" variant="primary" className="mt-auto" loading={mengirim} onClick={() => onKirim(jenis)}>Lanjut ke kelas</Button>
        </section>
        <button type="button" onClick={onMain} disabled={mainMati} aria-disabled={mainMati} className={`flex h-full flex-col items-start gap-3 rounded-bc-card border border-bc-line bg-bc-surface p-4 text-left shadow-bc-1 ${mainMati ? "cursor-not-allowed opacity-70" : ""}`}>
          <span className="ui-icon-box" aria-hidden="true"><Gamepad2 size={22} /></span>
          <span className="text-base font-bold text-bc-text">Mainkan di Main Bersama</span>
          <span className="text-sm text-bc-text-2">{catatanMain ?? "Buka paket ini sebagai permainan kelas."}</span>
        </button>
        <button type="button" onClick={onMintaBagikan} className="flex h-full flex-col items-start gap-3 rounded-bc-card border border-bc-line bg-bc-surface p-4 text-left shadow-bc-1">
          <span className="ui-icon-box" aria-hidden="true"><Share2 size={22} /></span>
          <span className="text-base font-bold text-bc-text">{isPublic ? "Cabut dari publik" : "Bagikan ke Publik"}</span>
          <span className="text-sm text-bc-text-2">Namamu tampil. Bisa dicabut kapan saja.</span>
        </button>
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
