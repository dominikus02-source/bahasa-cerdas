type Tingkat = { level: number; units: { id: string }[] };
type Progres = { unitId: string; completed: boolean; completedAt: Date | null; xpEarned?: number; score?: number };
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
  const terakhirDinilai = new Map<string, number>();
  let terakhir: string | undefined;
  let waktu = -Infinity;
  for (const a of answers) {
    if (!terbuka.has(a.activityId) || !Number.isFinite(a.answeredAt.getTime()) || a.answeredAt > now) continue;
    if (a.isCorrect !== null) terakhirDinilai.set(a.activityId, Math.max(terakhirDinilai.get(a.activityId) ?? -Infinity, a.answeredAt.getTime()));
    if (a.isCorrect === false) salah.set(a.activityId, (salah.get(a.activityId) ?? 0) + 1);
    if (lanjut(a.activityId) && a.answeredAt.getTime() > waktu) {
      terakhir = a.activityId;
      waktu = a.answeredAt.getTime();
    }
  }
  const mulai = new Set(progress.map(p => p.unitId));
  const berikut = terakhir ?? urutan.find(id => lanjut(id) && mulai.has(id)) ?? urutan.find(lanjut);
  // Satu bukti per soal diperbarui oleh endpoint submit. Jawaban yang sudah
  // diperbaiki tidak terus dianggap salah. Unit dengan bukti lama bisa ditinjau
  // setelah jeda tujuh hari, tanpa mengubah syarat unit atau XP.
  const completedAt = new Map(progress.filter(p => p.completed && p.completedAt && p.completedAt <= now)
    .map(p => [p.unitId, p.completedAt!.getTime()]));
  const reviewAge = (id: string) => Math.floor((now.getTime() - Math.max(terakhirDinilai.get(id) ?? Infinity, completedAt.get(id) ?? -Infinity)) / 86400000);
  const tinjau = new Map(urutan.filter(id => terbuka.has(id) && selesai.has(id) && !salah.has(id) && reviewAge(id) >= 7)
    .map(id => [id, reviewAge(id)]));
  const latihanUlang = urutan.filter(id => terbuka.has(id) && selesai.has(id) && (salah.has(id) || tinjau.has(id)))
    .sort((a,b) => (salah.get(b) ?? 0) - (salah.get(a) ?? 0) || (tinjau.get(b) ?? 0) - (tinjau.get(a) ?? 0));
  const ulang = latihanUlang[0];
  const hariIni = hari(now);
  const tanggal = new Set(progress.flatMap(p =>
    aktif.has(p.unitId) && p.completed && p.completedAt && p.completedAt <= now ? [hari(p.completedAt)] : []));
  const tercapai = tanggal.has(hariIni);
  let beruntun = 0;
  for (let d = hariIni - (tercapai ? 0 : 1); tanggal.has(d); d--) beruntun++;
  // XP berasal dari pencairan tersimpan, termasuk bila kuota harian habis.
  // Hari aktif di sini hanya mencakup penyelesaian pertama, bukan putaran ulang.
  let xp = 0;
  let sempurna = 0;
  for (const p of progress) {
    if (!aktif.has(p.unitId) || !p.completed) continue;
    xp += p.xpEarned ?? 0;
    if (p.score === 100) sempurna++;
  }
  const pekan = Array.from({ length: 7 }, (_, i) => {
    const tanggalWib = hariIni - 6 + i;
    return { waktu: tanggalWib * 86400000, tercapai: tanggal.has(tanggalWib) };
  });
  return { berikut, ulang, latihanUlang, xp, sempurna, pekan, salah, tinjau, beruntun, tercapai, selesai, terbuka, dimulai: !!terakhir || (!!berikut && mulai.has(berikut)) };
}
