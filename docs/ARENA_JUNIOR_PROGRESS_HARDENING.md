# Audit Arena Junior: otorisasi dan kemajuan belajar

**Status 2 Januari 2027: kandidat lokal/staging, bukan produksi.** Baseline commit
`d02f6057c6e464fc81e7f525e8049cb003bd6123`. Tidak ada perubahan skema,
migrasi, data sekolah, role, atau peluncuran murid.

## Temuan dan perbaikan

| Risiko baseline | Perbaikan kandidat |
|---|---|
| Peta menandai pelajaran terkunci, tetapi URL langsung / POST bisa melewati pelajaran pendahulu. | Aturan bersama server: jenjang di atas ditolak, remediasi jenjang bawah boleh, jenjang aktual wajib pendahulu aktif selesai. Diperiksa GET halaman dan POST. |
| Keanggotaan kelas terbaru hanya dipilih dari 20 baris; tahun lama atau kelas yang tidak konsisten dapat salah digunakan. | Semua kelas aktif dalam tahun ajaran Juli–Juni (WIB) diperiksa; jenjang konflik (termasuk SD dan SMP) ditolak. Tahun kosong/lama tidak membuktikan kelas sekarang. Sinyal routing terpisah menahan anak dengan enrolmen Junior aktif tetapi ambigu di shell Junior, bukan Arena umum. |
| API submit memperlakukan peran non-MURID sebagai peninjau, termasuk UMUM. | Allowlist GURU / ADMIN / founder; UMUM tidak memperoleh jawaban. Identitas/peran diperiksa ulang dalam transaksi. API kurikulum murid menolak peran lain. |
| Upsert progres dan increment User.xp terpisah, perlombaan multi-tab dapat memberi XP ganda; gagal di update XP meninggalkan progres padahal XP belum masuk. | Validasi, baca percobaan, progres, XP pertama, dan settlement satu transaksi PostgreSQL Serializable; retry terbatas hanya konflik yang di-rollback. |
| Percobaan lama setelah koneksi terputus atau bank direvisi dapat dinilai memakai urutan/kunci terbaru. | Kontrak revision dari timestamp updatedAt pelajaran + nomor percobaan integer. 409 menghentikan pengiriman lama dan meminta reload. Semua penulis konten harus memperbarui updatedAt. |
| Nilai jawaban bisa berupa sembarang string; field tak dikenal dalam JSON soal dapat lolos sanitasi spread. | Tepat satu opsi sah per soal, ID soal/opsi unik, 2–5 opsi, versi konten wajib 1. Explicit allowlist soal dan opsi saat mengirim ke klien. |
| XP remediasi bawah ikut dihitung untuk target jenjang sekarang; progres pelajaran nonaktif masuk ringkasan. | Ringkasan jenjang menggunakan XP pelajaran aktif jenjang itu; total XP semua jenjang tersedia terpisah. Batas misi harian midnight WIB. |

## Kontrak integrasi dengan UI

- File Pemutar dimiliki cabang UI terkait. Halaman server legacy sekarang
  memberikan `revision={pelajaran.updatedAt.toISOString()}` kepada Pemutar;
  UI terkait harus mendukung prop opsional tersebut lalu memasukkannya dalam
  JSON POST `{jawaban, percobaan, revision}` dan menghentikan interaksi stale
  pada 409 sampai reload. Jangan gabungkan backend tanpa perubahan Pemutar.
- Input skor/XP tidak dipercaya. Nilai dan XP hanya setelah respons server.
  Peninjau tidak pernah membuat progres/XP. Percobaan yang sama tidak
  dinilai dua kali. Retry stale memperoleh 409, bukan replay body sukses.
  Jika hasil respons terputus, baca progres server; receipt jawaban historis
  tidak tersedia (memerlukan model baru).
- Preview founder baru memiliki route terpisah yang tidak menyentuh data
  murid. Tidak diperlukan migrasi untuk perbaikan legacy ini.
- Tahun ajaran di Group hanyalah string. Belum ada currentTerm, currentClassId,
  validitas enrolmen per semester, atau sistem resolusi perpindahan kelas
  eksplisit. Kalender WIB Juli–Juni adalah pagar kandidat, bukan bukti semester
  aktual sekolah. Sekolah dengan tahun kosong perlu verifikasi/mapping data
  sebelum rollout. Progress existing unik (userId, lessonId) bersifat seumur
  akun, bukan riwayat per tahun/semester. Jangan mengklaim laporan term.

## NALAR student progress — masih DITAHAN

Layanan privat prototype memakai Map in-memory, PACK_VERSION lama, dan
belum memverifikasi grade lane. Berkas `server/grade-lane.mjs` hanya konsep
designated current term/class. Jangan sambungkan ke akun sekolah, jangan
menyebarkan bank kunci/asset privat, jangan percaya nilai dari JS klien.
Pilot resmi tetap akses founder 40 tingkat.

Kontrak produksi yang disarankan (belum diimplementasikan): server menyelesaikan
kelas aktif yang ditunjuk dan tahun+semester yang sah dari enrolmen terverifikasi,
izin wali dan kebijakan sekolah; browser menerima paket soal aman dari immutable
revision yang disetujui. Setiap sesi memakai attemptId server sekali pakai terikat
ke auth user, currentClassId, currentTerm, levelId, missionId, revision. Submit
server menerima hanya jawaban, memeriksa otorisasi sekali lagi dan skor sendiri.
Database receipt unik per attemptId dengan digest payload dan settlement dalam
satu transaksi; retry payload sama mengembalikan receipt identik, payload berbeda
409, tidak ada XP berulang. Progress unik per learner dan stable learning ID;
record snapshot term/class untuk laporan sekolah, bukan menghapus hasil terdahulu.
PAUD bukan akun gim mandiri/sistem XP; pendamping dengan kegiatan non-skoring.
Data granular dan hasil hanya sendiri/pendidik terkait sesuai kebutuhan, tidak
leaderboard profil anak, tidak audio/rekaman pribadi; retensi, hak akses,
persetujuan wali dan review PP TUNAS masih gate legal/produk, bukan klaim lolos.

Gerbang sebelum akses murid: moderation guru independen untuk konten, uji fisik
Android/iPad (offline, reconnect, tap ganda, dua tab), receipt idempotensi produksi,
verifikasi data term/kelas dan izin, audit kebijakan data, canary/staging terisolasi.
Sampai itu, jangan ubah flag founder-only atau merge ke produksi.

## Pengujian lokal

`scripts/test-arena-junior-progress.ts` hanya menerima DB terisolasi
`127.0.0.1/junior_progress`, `ARENA_JUNIOR_PROGRESS_TEST=1`, DB kosong dan nonproduction.
Siapkan Prisma schema pada DB disposable saja, tanpa memakai kredensial nyata,
jalankan `node --import tsx scripts/test-arena-junior-progress.ts`.
Opsional `ARENA_JUNIOR_PROGRESS_HTTP_URL=http://127.0.0.1:PORT` dengan dev server
dan E2E_LOCAL_AUTH existing (fixture), kedua proses mengarah DB disposable sama.
Test memaksa kegagalan trigger XP lalu membaca database untuk membuktikan rollback.
Tidak menjalankan test DB pada konektor sekolah, database produksi, atau staging nyata.

## Pagar rilis lanjutan (kandidat terpisah 2 Januari)

Kurikulum resmi repo memetakan 126 posisi (18 per jenjang). Setiap node
dalam peta ditampilkan, termasuk baris DB yang belum ada, inactive, sumber
tidak cocok (`sourceKey`), isi invalid, jumlah soal bukan lima sesuai
rencana, dan media yang belum tersedia. Node tersebut tidak mendapat
CTA/scoring maupun denominator rilis. Node valid yang berada setelah celah
tetap terkunci rilis; setelah rilis lengkap, prasyarat penyelesaian berurutan
masih berlaku. Tidak menghapus progres historis yang mungkin tercipta oleh
celah URL langsung lama; progres out-of-order tidak dihitung sebagai
kemajuan jenjang efektif sampai jalurnya memenuhi prasyarat. Remediasi SD
jenjang bawah tetap terpisah. `selesaiJenjang` wajib menjadi dasar klaim
tamat, bukan `totalPelajaran > 0`. `totalPelajaranRencana`, `totalPelajaranSiap`
dan `totalPelajaran` membedakan rencana, konten valid, rilis berurutan.
`statusAksesPelajaran`, `nilaiRilisJenjang` dan `kesiapanPelajaran` satu
sumber aturan untuk GET, POST, media, daftar, CTA, dan denominator. Data soal
hanya dibaca server; DTO eksplisit tidak membawa content/kunci/transkrip.

Berdasar audit penulis bank, 12 posisi tertentu membutuhkan 5 soal
`simak-audio` (60 klip) dan satu posisi membutuhkan 5 `cerita-gambar`. Daftar
sourceKey di `lib/arena-junior/release.ts`, bukan tebakan dari metadata
`lessonType` lama yang tidak konsisten dengan judul/subjudul. Gambar/suara
hilang atau pilihan fallback teks tidak memenuhi kompetensi. Founder dapat
meninjau node siap sebelum rilis urut secara tanpa penyimpanan. Tidak ada flag
yang diaktifkan di produksi.

TK actual student (termasuk remediasi oleh SD) berstatus `pendamping`:
tidak ada scored CTA atau XP, direct submit ditolak. Founder preview hanya
menunjukkan aktivitas pendamping, tanpa XP/progres dan tanpa skor numerik
di UI. Alur pendamping siswa yang benar-benar digunakan sekolah belum
diimplementasikan. Akun Junior khusus tetap diarahkan ke shell Junior walau
kelas hilang/ambigu, tidak otomatis ke Arena reguler; auth existing menolak
consent yang dinyatakan tidak berlaku. Consent tanpa record di sistem lama
masih perlu penyelesaian enrollment sesuai kebijakan yang berjalan; validitas
consent/currentClassId/currentTerm sebelum rilis murid tetap gate, tidak
dianggap selesai dengan memperbaiki routing. Tidak ada role/consent/data
produksi yang diubah.
