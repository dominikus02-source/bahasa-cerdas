export const rakFounderHref = "/guru/materi-ajar/rak-founder";

export function halamanBukuFounderSrc(kode: string, n: number) {
  return `/api/rak-founder/${kode}/buku/${n}`;
}
export function pptFounderHref(kode: string, nomor: string) {
  return `${rakFounderHref}/${kode}/ppt/${nomor}`;
}
export function slidePptFounderSrc(kode: string, nomor: string, n: number) {
  return `/api/rak-founder/${kode}/ppt/${nomor}.${n}`;
}
