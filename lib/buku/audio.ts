export interface AudioBuku {
  seri: string;
  kelas: number;
  bab: number;
  edisi: string;
  aktivitas: string;
  judul: string;
  halaman: Readonly<{ umum: number; kk: number }>;
  // Null until editorial and audio QA. Never put keys, raw scripts or test fixtures here.
  berkas: string | null;
}

type SimakanKelasEmpat = Readonly<{
  judul: string;
  halaman: AudioBuku["halaman"];
}>;

// Sumber: QR Aktivitas x.2 buku siswa Kelas IV, kedua edisi dan kedua
// versi cetak. Gunakan folio tercetak, bukan nomor halaman di pembaca PDF.
const simakanKelasEmpat: readonly SimakanKelasEmpat[] = [
  { judul: "Pohon Kenari Tua", halaman: { umum: 17, kk: 17 } },
  { judul: "Lemari Rapi, Hati Senang", halaman: { umum: 62, kk: 64 } },
  { judul: "Pagi di Toko Sumber Rezeki", halaman: { umum: 104, kk: 106 } },
  { judul: "Aturan Gobak Sodor", halaman: { umum: 154, kk: 156 } },
  { judul: "Legenda Pulau Tikar", halaman: { umum: 196, kk: 200 } },
  { judul: "Surat dari Ternate", halaman: { umum: 240, kk: 244 } },
];

const audioBuku: Readonly<Record<string, AudioBuku>> = Object.fromEntries(
  simakanKelasEmpat.map(({ judul, halaman }, index) => {
    const bab = index + 1;
    return [`BC-K4-B${bab}-03`, {
      seri: "Terang Kata",
      kelas: 4,
      bab,
      edisi: "Umum dan Khusus (KK)",
      aktivitas: `${bab}.2`,
      judul,
      halaman,
      berkas: null,
    }];
  }),
);

const polaKode = /^BC-K[1-6]-(?:B[0-6]|S[12])-(?:0[1-9]|[1-9]\d)(?:-(?:U|KK))?$/;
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
