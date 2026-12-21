type Tingkat = { level: number; units: { id: string }[] };
type Progres = { unitId: string; completed: boolean; completedAt: Date | null };
type Jawaban = { activityId: string; isCorrect: boolean | null; answeredAt: Date };

// Hari kalender WIB. Hanya penyelesaian pertama yang punya tanggal permanen.
const hari = (waktu: Date) => Math.floor((waktu.getTime() + 7 * 3600000) / 86400000);

export function rencanaBelajar(levels: Tingkat[], progress: Progres[], answers: Jawaban[], now: Date) {
  const selesai = new Set(progress.filter(p => p.completed).map(p => p.unitId));
  const terbuka = new Set<string>();
  const urutan = levels.flatMap(l => l.units.map(u => u.id));
  const aktif = new Set(urutan);
  // Sama dengan idPrasyaratUnit, termasuk level sebelumnya yang kosong.
  levels.forEach((level, i) => {
    const sebelum = levels[i - 1]?.units;
    level.units.forEach((unit, j) => {
      const syarat = j ? level.units[j - 1] : sebelum?.[sebelum.length - 1];
      if (!syarat || selesai.has(syarat.id)) terbuka.add(unit.id);
    });
  });
  const lanjut = (id: string) => terbuka.has(id) && !selesai.has(id);
  const salah = new Map<string, number>();
  let terakhir: string | undefined;
  let waktu = -Infinity;
  for (const a of answers) {
    if (!terbuka.has(a.activityId)) continue;
    if (a.isCorrect === false) salah.set(a.activityId, (salah.get(a.activityId) ?? 0) + 1);
    if (lanjut(a.activityId) && a.answeredAt.getTime() > waktu) {
      terakhir = a.activityId;
      waktu = a.answeredAt.getTime();
    }
  }
  const mulai = new Set(progress.map(p => p.unitId));
  const berikut = terakhir ?? urutan.find(id => lanjut(id) && mulai.has(id)) ?? urutan.find(lanjut);
  const ulang = urutan.filter(id => selesai.has(id) && salah.has(id))
    .sort((a,b) => (salah.get(b) ?? 0) - (salah.get(a) ?? 0))[0];
  const hariIni = hari(now);
  const tanggal = new Set(progress.flatMap(p =>
    aktif.has(p.unitId) && p.completed && p.completedAt && p.completedAt <= now ? [hari(p.completedAt)] : []));
  const tercapai = tanggal.has(hariIni);
  let beruntun = 0;
  for (let d = hariIni - (tercapai ? 0 : 1); tanggal.has(d); d--) beruntun++;
  return { berikut, ulang, salah, beruntun, tercapai, selesai, terbuka, dimulai: !!terakhir || (!!berikut && mulai.has(berikut)) };
}
