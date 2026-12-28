export function benarUrutan(pilihan: readonly number[], jawaban: readonly number[]) {
  return pilihan.length === jawaban.length && pilihan.every((x,i)=>x===jawaban[i]);
}
export function kartuAwal(urutan: readonly number[]) {
  // Reverse the intended order, so every multi-card round begins unsolved.
  return [...urutan].reverse();
}
