"use client";

import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { buttonClass } from "@/components/ui/button";
import {
  JUMPA_APK_NAMA,
  JUMPA_APK_URL,
  JUMPA_WEB_URL,
  PESAN_IZIN_ANDROID,
  deteksiPerangkatUnduh,
  type PerangkatUnduh,
} from "@/lib/aplikasi/unduh-jumpa";

type Props = {
  tampilan: "bilah" | "menu";
  onPilih?: () => void;
  /** Menu HP ditutup dulu, lalu induk membuka lembar yang tetap terpasang. */
  onMintaLembar?: () => void;
};

const kelasBilah =
  "inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-bc-line bg-bc-surface-2 px-3 py-2 text-sm font-semibold text-bc-text-2 transition-colors hover:bg-bc-accent-soft hover:text-bc-accent focus-ring whitespace-nowrap";

const kelasMenu =
  "flex w-full items-center gap-2 px-4 py-3.5 text-base font-medium rounded-xl text-bc-text-2 hover:text-bc-accent hover:bg-bc-accent-soft transition-all focus-ring";

function usePerangkatUnduh(): PerangkatUnduh | null {
  const [perangkat, setPerangkat] = useState<PerangkatUnduh | null>(null);
  useEffect(() => {
    setPerangkat(
      deteksiPerangkatUnduh(navigator.userAgent, {
        platform: navigator.platform,
        maxTouchPoints: navigator.maxTouchPoints,
      }),
    );
  }, []);
  return perangkat;
}

function useSudahPasang(): boolean {
  const [siap, setSiap] = useState(false);
  useEffect(() => {
    setSiap(true);
  }, []);
  return siap;
}

export function UnduhAplikasiLembar({
  buka,
  onClose,
}: {
  buka: boolean;
  onClose: () => void;
}) {
  const perangkat = usePerangkatUnduh();
  const [versi, setVersi] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);

  const muatVersi = useCallback(() => {
    fetch("/api/aplikasi/versi-jumpa")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { versi?: unknown } | null) => {
        if (typeof d?.versi === "string" && d.versi) setVersi(d.versi);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!buka) return;
    muatVersi();
    if (perangkat === "ios") return;
    let hidup = true;
    void import("qrcode")
      .then((QR) => QR.toDataURL(JUMPA_APK_URL, { width: 176, margin: 1 }))
      .then((url) => {
        if (hidup) setQr(url);
      })
      .catch(() => {
        if (hidup) setQr(null);
      });
    return () => {
      hidup = false;
    };
  }, [buka, muatVersi, perangkat]);

  return (
    <Modal
      variant="bc"
      isOpen={buka}
      onClose={onClose}
      title={perangkat === "ios" ? "Aplikasi iPhone segera hadir" : "Unduh aplikasi JUMPA"}
      description={
        perangkat === "ios"
          ? "Aplikasi untuk iPhone dan iPad masih disiapkan. Sementara itu, JUMPA bisa dipakai di browser."
          : "Pasang JUMPA di HP Android, atau buka di browser."
      }
    >
      <div className="space-y-4">
        {versi ? <p className="text-sm font-medium text-bc-text-2">Versi {versi}</p> : null}

        {perangkat === "ios" ? (
          <a href={JUMPA_WEB_URL} className={buttonClass({ variant: "primary", block: true })}>
            Buka JUMPA di browser
          </a>
        ) : (
          <>
            <a
              href={JUMPA_APK_URL}
              download={JUMPA_APK_NAMA}
              className={buttonClass({ variant: "primary", block: true })}
            >
              <Download size={18} aria-hidden="true" />
              Unduh untuk Android
            </a>
            <p className="text-sm leading-relaxed text-bc-text-2">{PESAN_IZIN_ANDROID}</p>
            {qr ? (
              <figure className="flex flex-col items-center gap-2 rounded-bc-ctl border border-bc-line bg-bc-surface p-4">
                {/* QR lokal dari pustaka repo; latar terang agar mudah dipindai. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} alt="Kode QR unduhan JUMPA untuk Android" width={176} height={176} className="h-44 w-44" />
                <figcaption className="text-center text-sm text-bc-text-2">
                  Pindai dengan HP Android untuk mengunduh.
                </figcaption>
              </figure>
            ) : null}
            <a href={JUMPA_WEB_URL} className={buttonClass({ variant: "secondary", block: true })}>
              Buka JUMPA di browser
            </a>
          </>
        )}
      </div>
    </Modal>
  );
}

export default function UnduhAplikasiNav({ tampilan, onPilih, onMintaLembar }: Props) {
  const perangkat = usePerangkatUnduh();
  const siap = useSudahPasang();
  const [buka, setBuka] = useState(false);
  const android = siap && perangkat === "android";
  const kelas = tampilan === "bilah" ? kelasBilah : kelasMenu;
  const pakaiLembarInduk = Boolean(onMintaLembar);

  const isiTombol = (
    <>
      <Download size={tampilan === "bilah" ? 16 : 18} aria-hidden="true" />
      Unduh Aplikasi
    </>
  );

  return (
    <>
      {android ? (
        <a
          href={JUMPA_APK_URL}
          download={JUMPA_APK_NAMA}
          className={kelas}
          onClick={() => onPilih?.()}
        >
          {isiTombol}
        </a>
      ) : (
        <button
          type="button"
          className={kelas}
          onClick={() => {
            if (onMintaLembar) onMintaLembar();
            else setBuka(true);
          }}
          aria-haspopup="dialog"
          aria-expanded={pakaiLembarInduk ? undefined : buka}
        >
          {isiTombol}
        </button>
      )}

      {tampilan === "menu" && android ? (
        <p className="px-4 pb-1 text-sm leading-relaxed text-bc-text-3">{PESAN_IZIN_ANDROID}</p>
      ) : null}

      {pakaiLembarInduk ? null : <UnduhAplikasiLembar buka={buka} onClose={() => setBuka(false)} />}
    </>
  );
}
