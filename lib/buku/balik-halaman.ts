/** Sampul terpisah; halaman genap di kiri, ganjil di kanan. */
export function bentangBuku(halaman: number, jumlah: number, dua: boolean) {
  if (!dua || halaman === 1) return [halaman];
  const kiri = halaman - (halaman % 2);
  return kiri < jumlah ? [kiri, kiri + 1] : [kiri];
}

export function sasaranBalik(halaman: number, jumlah: number, dua: boolean, arah: -1 | 1) {
  const bentang = bentangBuku(halaman, jumlah, dua);
  const target = arah === 1 ? bentang[bentang.length - 1] + 1 : bentang[0] - 1;
  return target < 1 || target > jumlah ? null : target;
}
