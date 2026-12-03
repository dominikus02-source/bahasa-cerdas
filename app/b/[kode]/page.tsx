import Link from "next/link";
import { notFound } from "next/navigation";
import { cariAudioBuku, normalisasiKodeBuku, urlAudioBuku } from "@/lib/buku/audio";
import { PemutarAudioBuku } from "../pemutar";

export default async function HalamanAudio({ params }: { params: Promise<{ kode: string }> }) {
  const kode = normalisasiKodeBuku((await params).kode);
  const item = cariAudioBuku(kode);
  if (!item) notFound();
  const src = urlAudioBuku(item.berkas);
  return (
    <>
      <p className="text-bc-text-2">{item.seri} · Kelas {item.kelas} · {item.edisi}</p>
      <h1 className="text-bc-h1 break-words font-semibold">{item.judul}</h1>
      <p className="text-bc-text-2">Bab {item.bab} · Aktivitas {item.aktivitas}</p>
      {src ? (
        <PemutarAudioBuku src={src} />
      ) : (
        <p role="status" className="rounded-lg bg-bc-surface-2 p-4">
          Rekaman sedang disiapkan. Untuk belajar sekarang, mintalah guru membacakan teks sesuai panduan.
        </p>
      )}
      <p className="break-all text-sm">Kode: <code>{kode}</code></p>
      <Link href="/b" className="underline">Masukkan kode lain</Link>
    </>
  );
}
