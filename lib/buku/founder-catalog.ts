export const rakFounderHref = "/guru/materi-ajar/rak-founder";

export function halamanBukuFounderSrc(kode: string, n: number) {
  return `/api/rak-founder/${kode}/buku/${n}`;
}
export function pptFounderSrc(kode: string, nomor: string) {
  return `/api/rak-founder/${kode}/ppt/${nomor}`;
}
