# Arena Junior — stimulus audio/gambar privat (kandidat kode)

Tidak ada audio produksi, gambar asli, kunci, transkrip, deployment, perubahan
peran, migrasi, atau penyalinan data sekolah dalam perubahan ini.

## Kontrak isi

`simak-audio` memerlukan `audioClipId` (32 karakter heksadesimal lowercase,
acak/opaque). `cerita-gambar` memerlukan `storyboardFrameIds` (2–5 ID berbeda
dalam urutan adegan). Keduanya tidak boleh berisi `sorot`, `gambar` atau
fallback teks yang menggantikan stimulus. Pengecekan editorial independen
memastikan perintah/opsi/pembahasan tidak menyalin transkrip atau memberi petunjuk
jawaban yang tidak semestinya; validator format saja tidak membuktikan mutu
akademik. Pertanyaan tetap memilih satu jawaban dari 2–5 opsi.
`sanitasiSoal` hanya meneruskan ID opaque, instruksi, dan opsi aman;
manifest, filepath, transkrip, flag internal dan kunci tidak ikut.

## Penyimpanan

Mount read-only di luar checkout/public/build, dengan mode akses OS privat.
Tetapkan `ARENA_JUNIOR_MEDIA_ROOT` absolute path. `manifest.json` server-side
dengan kunci version 1 dan assets (max 1.024 entri), contoh struktur skematis
(digest dan ukuran wajib nilai nyata saat produksi aset):

```json
{
  "version": 1,
  "assets": {
    "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa": {
      "kind": "audio",
      "file": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.mp3",
      "mime": "audio/mpeg",
      "bytes": 100,
      "sha256": "0000000000000000000000000000000000000000000000000000000000000000"
    }
  }
}
```

Jenis: audio mp3/m4a/wav maksimal 5 MiB; frame png/jpg/webp maksimal 2 MiB.
File harus persis ID.ext, tanpa subfolder/symlink, byte length, tipe header dan
SHA-256 cocok. Batas manifest 256 KiB. Readiness fail closed ketika mount,
manifest, file, flag, ukuran, jenis, hash, atau ref tidak tersedia. Header magic
hanya pemeriksaan format awal; validasi decode/ketepatan isi dan naturalitas
suara manusia tetap gerbang terpisah. Jangan gunakan nama kata/jawaban dalam ID
atau metadata file; strip tag ID3/metadata/transkrip saat producing aset.
Tidak ada public optimizer/cache/CORS; HTTP Range single/suffix dan HEAD
tersedia untuk browser audio. Response private no-store.

## Akses dan UI

Semua flag default off. Founder (existing session/MFA) perlu
`ARENA_JUNIOR_MEDIA_ENABLED=true` dan `ARENA_JUNIOR_FOUNDER_PREVIEW_ENABLED=true`.
Flag `ARENA_JUNIOR_MEDIA_STUDENTS_ENABLED` hanya untuk rencana masa depan,
JANGAN diaktifkan sebelum gerbang consent, kelas/term dan rilis sekolah.
GURU/ADMIN biasa/UMUM tidak mempunyai akses stimulus privat.
Endpoint `/api/arena-junior/pelajaran/:id/media/:mediaId?revision=...&percobaan=...`
membuktikan user, role, kelas/jenjang, pelajaran terbuka, metadata,
revision dan percobaan aktif, serta media ID benar-benar direferensikan oleh
pelajaran. Unauthorized/missing tidak dapat dibedakan (404 kosong).
Tidak meminjam path dari input klien.

Pemutar memakai komponen terpisah `StimulusMedia` dari
`components/arena-junior/StimulusMedia.tsx`:
`{soal, pelajaranId, revision, percobaan, onReadyChange}`.
Komponen berbasis native audio, tidak autoplay, tidak timer, tanpa speech
synthesis fallback, tanpa perekaman/profiling. Tombol Dengarkan/Putar lagi dan
Hentikan, sync lock menahan tap ganda, stop saat soal berubah/unmount.
Jawaban media dikunci oleh Pemutar sampai callback true (audio ended atau
semua gambar loaded); gagal memutar tidak berubah menjadi soal baca.
Server hanya membuktikan file valid dan akses benar, tidak dapat membuktikan
anak benar-benar mendengar atau melihat. Jika perlu asesmen resmi, rancangkan
moderasi guru dan bukti yang tidak invasif; jangan klaim browser ended sebagai
hasil belajar. Untuk aksesibilitas visual/audio, sediakan aktivitas ekuivalen
terpisah yang disetujui pendidik, bukan transkrip/kunci otomatis atau skor
kompetensi menyimak untuk kegiatan membaca. Label gambar generik mengumumkan
nomor adegan dan bukan pengganti aksesibel yang setara.

Preview-only route/page/read model dan Pemutar dimiliki cabang UI agent:
gabungkan perubahan UI tersebut agar pelajaran media hanya ditandai siap
jika `await mediaLessonReady(isi.soal,user)` true dan callback dikonsumsi.
Jangan menyalakan flag pada checkout backend saja.

## Fixture

`scripts/test-arena-junior-media.ts`: DB PostgreSQL disposable
127.0.0.1/junior_progress, flag uji explicit dan kosong; mount baru
/tmp/arena-junior-media-fixture-... dibersihkan script. Dummy WAV silence dan
PNG satu piksel dibuat lokal (BUKAN aset pengajaran), hash diverifikasi. Test
route langsung terhadap DB nyata dan opsional HTTP Next dev dengan E2E auth
lokal, 404 anonymous/locked, 206 bytes dan HEAD no body, missing/mismatch no
progress write. Tidak menguji pendengaran anak atau perangkat fisik.

## Gambar pilihan privat (tambahan kandidat)

Opsi `pilih-gambar` (atau mekanik pilihan lain yang memang memerlukan
ilustrasi) dapat memakai `imageMediaId` berupa 32 hex lowercase opaque,
jenis manifest `frame`, tanpa `gambar` publik. Label opsi bersifat opsional.
Kedua field gambar tidak boleh bersama-sama; tidak ada fallback public image
atau teks atas kegagalan private image. ID gambar privat dalam sebuah soal
harus unik agar pilihan visual tidak menggunakan satu aset yang sama.
Opsi legacy `gambar` tanpa `imageMediaId` tetap bekerja tanpa manifest.
Sanitasi DTO hanya meneruskan ID, label aman dan ref opaque; tidak ada
path internal, manifest, penanda kunci atau extra JSON. Readiness mengecek
setiap frame pilihan walau tipe soal bukan stimulus audio/storyboard.
Endpoint yang sama memverifikasi referensi frame opsi pada pelajaran,
kelas, sesi, revisi dan percobaan yang diizinkan. Jika satu frame hilang,
pelajaran tidak dapat mengeluarkan skor/XP.

Komponen `ProtectedOptionImage` memakai native authenticated img dan
scan `complete/naturalWidth/naturalHeight` setelah hidrasi (bukan hanya
event onLoad); `onReadyChange` mengumumkan readiness, `retryToken`
meremount gambar. Pemutar harus menunggu seluruh pilihan privat terdekode,
menahan opsi/Next, dan menyediakan tombol muat ulang di luar answer button;
komponen gambar sendiri tidak menaruh nested button. Alt netral saat
mengenali objek merupakan kompetensi yang diuji; aktivitas aksesibel
ekuivalen perlu telaah pedagogis terpisah. Tidak mengklaim gambar asli
recognizable sebelum dinilai pendidik/manusia.

Fixture lokal menambah dua ID frame sintetis dan satu pertanyaan khusus
gambar: validasi legacy dan private option-only, penolakan dual-field,
ID path, duplikasi, nested answer metadata, missing frame memblokir submit
dan skor; HTTP authenticated option 200 image/png, anonymous/ungrouped
404. Tidak membawa aset gambar asli ke git.

### Independent pin pemasangan manifest

Pada calon rilis founder/staging, **wajib** simpan SHA-256 tepat byte
`manifest.json` sebagai konfigurasi deploy terpisah dari media mount:
`ARENA_JUNIOR_MEDIA_REQUIRE_MANIFEST_PIN=true` dan
`ARENA_JUNIOR_MEDIA_MANIFEST_SHA256=<64 lowercase hex>`. Hash ditentukan
dari manifest kandidat yang sudah diaudit, bukan membaca ulang hash
manifest secara otomatis saat startup. Jika pin ditetapkan meski require
flag belum ada, pin tetap diperiksa. Jika require aktif tetapi pin hilang,
kosong, format salah, hash tidak cocok, atau byte manifest berubah (walau
JSON semantik sama), seluruh media gagal tertutup. Tanpa kedua variabel
kode kandidat tetap kompatibel dengan fixture lokal sebelumnya; tidak ada
flag default atau konfigurasi produksi yang diubah. Pin manifest melengkapi
hash setiap aset dan mount read-only; bukan tanda lolos pemeriksaan pedagogi
maupun bukti suara didengar oleh murid.
