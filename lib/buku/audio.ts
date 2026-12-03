export interface AudioBuku {
  seri: string;
  kelas: number;
  bab: number;
  edisi: string;
  aktivitas: string;
  judul: string;
  // Null until editorial and audio QA. Never put keys, raw scripts or test fixtures here.
  berkas: string | null;
}

const audioBuku: Readonly<Record<string, AudioBuku>> = {
  "BC-K4-B1-03": {
    seri: "Terang Kata",
    kelas: 4,
    bab: 1,
    edisi: "Umum dan Khusus (KK)",
    aktivitas: "1.2",
    judul: "Pohon Kenari Tua",
    berkas: null,
  },
};

const polaKode = /^BC-K(?:[1-9]|1[0-2])-B(?:0|[1-9]\d?)-(?:0[1-9]|[1-9]\d)(?:-(?:U|KK))?$/;
const polaBerkas = /^[a-z0-9]+(?:-[a-z0-9]+)*\.v[1-9]\d*\.mp3$/;

export function normalisasiKodeBuku(input: unknown) {
  if (typeof input !== "string" || input.length > 48) return null;
  const kode = input.trim().toUpperCase();
  return polaKode.test(kode) ? kode : null;
}

export function jalurPublikAudioBuku(pathname: string, method: string) {
  if (method !== "GET" && method !== "HEAD") return false;
  if (pathname === "/b") return true;
  return pathname.startsWith("/b/") && polaKode.test(pathname.slice(3).toUpperCase());
}

export function cariAudioBuku(kode: string | null) {
  return kode && Object.hasOwn(audioBuku, kode) ? audioBuku[kode] : null;
}

export function urlAudioBuku(berkas: string | null) {
  return berkas && polaBerkas.test(berkas) ? `/audio/buku/${berkas}` : null;
}
