"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function PemutarAudioBuku({ src }: { src: string }) {
  const [gagal, setGagal] = useState(false);
  const [percobaan, setPercobaan] = useState(0);
  return (
    <div className="space-y-3">
      <p>Putar sesuai petunjuk aktivitas di buku.</p>
      <audio key={percobaan} controls preload="metadata" className="w-full"
        aria-label="Rekaman menyimak" src={src} onError={() => setGagal(true)} />
      {gagal && <>
        <p role="status">Audio belum bisa diputar. Coba lagi atau minta guru membacakan teks.</p>
        <Button type="button" variant="secondary" onClick={() => { setGagal(false); setPercobaan(n => n + 1); }}>
          Coba lagi
        </Button>
      </>}
    </div>
  );
}
