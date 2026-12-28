const lema = [
  {
    kata: "ciri",
    kelasKata: "kata benda",
    makna: "tanda yang membantu kita mengenali atau membedakan sesuatu",
    contoh: "Bulu putih di ekor menjadi ciri burung itu.",
  },
  {
    kata: "kebiasaan",
    kelasKata: "kata benda",
    makna: "hal yang sering dilakukan hingga terasa biasa",
    contoh: "Membawa botol minum sendiri sudah menjadi kebiasaan Dara.",
  },
  {
    kata: "mandiri",
    kelasKata: "kata sifat",
    makna: "mampu melakukan sesuatu sendiri tanpa selalu bergantung pada orang lain",
    contoh: "Lina makin mandiri saat menyiapkan alat belajarnya.",
  },
  {
    kata: "menepati",
    kelasKata: "kata kerja",
    makna: "melaksanakan yang sudah dijanjikan atau disepakati",
    contoh: "Ardi menepati janji untuk mengembalikan buku pada hari Jumat.",
  },
  {
    kata: "tangguh",
    kelasKata: "kata sifat",
    makna: "kuat menghadapi kesulitan dan tidak lekas menyerah",
    contoh: "Tim itu tetap tangguh meski latihan pertamanya tidak berjalan lancar.",
  },
] as const;

export function KamusTumbuhBesar() {
  return (
    <section aria-labelledby="judul-kosakata" className="space-y-3">
      <h2 id="judul-kosakata" className="text-lg font-semibold">Kosakata pilihan</h2>
      <p className="text-bc-text-2">
        Buka kata yang ingin kamu cari. Perhatikan makna dan contoh kalimatnya.
      </p>
      <div className="space-y-2">
        {lema.map(({ kata, kelasKata, makna, contoh }) => (
          <details key={kata} className="rounded-lg border border-bc-line bg-bc-surface-2 px-4">
            <summary className="min-h-12 cursor-pointer py-3 font-semibold focus-visible:outline-2">{kata}</summary>
            <div className="space-y-2 pb-4">
              <p className="text-sm text-bc-text-2">{kelasKata}</p>
              <p>{makna}</p>
              <p className="text-bc-text-2">Contoh: {contoh}</p>
            </div>
          </details>
        ))}
      </div>
      <p className="rounded-lg border border-bc-line px-4 py-3">
        Coba di buku: tulis makna <strong>tangguh</strong> dan <strong>menepati</strong> dengan bahasamu sendiri.
        Gunakan salah satunya dalam kalimat baru.
      </p>
    </section>
  );
}
