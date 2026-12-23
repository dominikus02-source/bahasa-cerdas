# Rekaman dan presentasi Android — bukti QA

## Batas integrasi yang sudah diketahui

Pada sumber PR #306, commit `4a306eee03ef2823c0416205e8f0341bd122f350`, produk belum menyediakan alur rekaman siap pakai. Audit repo menyebut `recording=false`, tidak ada service Egress, dan masih diperlukan backend start/stop/status. Pemeriksa berkas ini tidak mengubah kebijakan produk atau membuat UI rekaman menjadi tersedia.

Sumber baseline:

- [Audit JUMPA](https://github.com/dominikus02-source/bahasa-cerdas/blob/4a306eee03ef2823c0416205e8f0341bd122f350/docs/JUMPA_AUDIT_2026_11_02.md).
- [Uji coba JUMPA V2](https://github.com/dominikus02-source/bahasa-cerdas/blob/4a306eee03ef2823c0416205e8f0341bd122f350/docs/JUMPA_UJI_COBA_V2.md).

Uji Egress mandiri di staging nantinya dapat menghasilkan berkas untuk diperiksa. Bukti itu menguji jalur Egress dan berkas; gate rekaman produk tetap menunggu implementasi serta pengujian kontrol JUMPA.

## Pemeriksaan rekaman yang dapat dijalankan lokal

Gunakan berkas yang sudah tersedia di komputer. Skrip tidak melakukan unduhan atau menghubungi LiveKit, object storage, ataupun aplikasi.

```bash
python3 recording.py artifacts/run-50/meeting.mp4 \
  --scope staging --run-id run-50 \
  --expected-duration-seconds 600 \
  --duration-tolerance-seconds 2 \
  --output artifacts/run-50/recording-file.json
```

Parameter durasi di contoh adalah rencana uji yang perlu dicatat operator. Toleransi dua detik merupakan default teknis pemeriksa berkas, bukan ambang QA yang sudah disepakati. Pengamatan lama sekitar 1,38 detik rekaman hilang saat refresh juga bukan batas kelulusan.

Pemeriksa melakukan:

1. Memastikan input berupa berkas lokal mandiri MP4/MOV/MKV/WebM, bukan URL, stdin, HLS, atau concat. Protokol dan demuxer FFmpeg dibatasi; referensi track eksternal MOV dimatikan.
2. Menyimpan ukuran dan SHA-256 berkas untuk menghubungkan laporan dengan bukti yang diperiksa.
3. Memastikan durasi positif, stream audio, dan stream video yang bukan cover gambar.
4. Membandingkan durasi dengan durasi rencana jika diberikan.
5. Mendekode seluruh stream audio dan video dengan FFmpeg, termasuk kegagalan pada bagian akhir berkas.

`technical_status=PASS` hanya berarti pemeriksaan teknis berkas lulus. `status=LOCAL_ONLY` untuk lingkup lokal/fixture; lingkup staging tetap `status=NOT_RUN` karena playback manusia, kontinuitas, dan integrasi produk belum dibuktikan. Skrip tidak memiliki opsi yang mengubah hasil berkas menjadi PASS produk. Exit code `0` berarti pemeriksaan teknis berkas berhasil, `1` berarti gagal, dan `2` berarti belum dapat dijalankan; jangan memakai exit code sebagai sertifikat staging.

FFmpeg dapat mendekode video hitam atau audio senyap dengan sukses. Bukti berikut tetap wajib ditambahkan sebelum reviewer menilai gate rekaman:

| Bukti | Yang harus diperiksa |
|---|---|
| Start/stop/status JUMPA atau Egress | Run ID, room, ID job, urutan waktu, status selesai/gagal; jangan sertakan token atau kredensial |
| Playback manusia | Awal, pertengahan, akhir; suara pembicara, kamera/presentasi, sinkronisasi suara-gambar |
| Kontinuitas | Marker waktu sebelum/sesudah gangguan jaringan dan refresh; ukur gap, bukan hanya cocoknya durasi total |
| Berkas final | Hasil unduh dari storage staging, SHA-256 sesuai laporan, dapat dibuka kembali |
| Hak akses dan kegagalan | Host/partisipan, start/stop berulang, worker mati, storage gagal, akses lintas pengguna serta retensi sesuai implementasi |

Beri semua evidence pada run ID yang sama. Simpan pernyataan reviewer terpisah dan jangan mengubah JSON pemeriksa supaya terlihat PASS. Gate rekaman keseluruhan tetap NOT_RUN ketika produk belum tersedia.

Dokumentasi resmi: [ffprobe](https://ffmpeg.org/ffprobe.html), [demuxer MOV](https://ffmpeg.org/ffmpeg-formats.html#mov_002fmp4_002f3gp).

## Bukti presentasi Android fisik

Gunakan APK pengujian yang menunjuk staging terpisah. Pastikan konfigurasi staging pada APK/WebView terlebih dahulu. Skrip berikut hanya mengumpulkan bukti dari perangkat yang dipilih; skrip tidak membuka ruang atau mengubah tujuan server.

```bash
# Rencana saja: tidak menjalankan adb atau membuat evidence.
bash android_capture.sh --serial DEVICE_SERIAL --run-id run-50 \
  --capture video --seconds 30 --output artifacts/run-50/android-start

# Jalankan setelah perangkat sudah membuka skenario staging yang dimaksud.
bash android_capture.sh --serial DEVICE_SERIAL --run-id run-50 \
  --capture video --seconds 30 --output artifacts/run-50/android-start \
  --execute
```

Skrip memakai `adb -s` untuk satu perangkat eksplisit, membatasi video menjadi 1–60 detik, menyimpan model/OS/versi aplikasi dan hash evidence, serta menolak direktori tujuan yang sudah ada. `--capture screenshot` menghasilkan PNG; `--capture metadata` hanya metadata. `adb`, Python 3, dan GNU `timeout` diperlukan saat eksekusi. Tidak ada pemasangan APK, reboot, perubahan izin, pembacaan token, atau pengambilan logcat.

Indikator emulator yang dikenal ditolak. Tidak ditemukannya indikator itu bukan bukti mutlak perangkat fisik; reviewer harus mengonfirmasinya. Serial perangkat disimpan sebagai SHA-256. Tangkapan layar tidak membuktikan peserta lain menerima presentasi, dan rekaman layar Android ini bukan rekaman rapat atau uji mikrofon.

Salin `config/android-evidence.example.json` ke folder evidence. Isi identitas peserta manusia, identitas media layar terpisah, dan pengamat penerima. Seluruh status awal NOT_RUN.

| Skenario | Bukti minimum dari perangkat dan pengamat |
|---|---|
| Mulai presentasi | Dialog izin tampil, berbagi mulai; pengamat melihat materi bergerak |
| Rotasi | Portrait ke landscape dan kembali; materi tetap terbaca pada pengamat |
| Background/foreground | Aplikasi kembali, kontrol benar, jalur presentasi sesuai kemampuan OS |
| Putus jaringan/reconnect | Waktu gangguan terukur; media benar-benar berhenti/terganggu dan pulih pada pengamat |
| Izin ditolak | Tidak memulai capture; pesan benar; bisa mencoba kembali |
| Berhenti berbagi | Track layar hilang pada pengamat; indikator capture berhenti |
| Kapasitas penuh | 50 peserta manusia; identitas layar native tidak menghabiskan kursi manusia |
| Pemandu masuk ulang | Reentry dan identitas layar tidak menduplikasi kursi manusia |

Untuk skenario jaringan, lakukan gangguan hanya pada perangkat/penghasil beban staging yang dipilih. Metode gangguan, durasi, operator, dan bukti penerimaan media harus dicatat; event `Reconnected` saja tidak cukup.

`device.json` selalu menyatakan `status=NOT_RUN`, sekalipun berkas berhasil ditangkap. Reviewer harus memeriksa semua skenario, bukti pengamat, dan perangkat fisik sebelum mengusulkan PASS gate Android. Ulangi pada target 100/150 hanya setelah tahap sebelumnya lulus; emulator tetap berguna untuk uji antarmuka lokal, bukan pengganti pengujian ini.

Dokumentasi resmi: [Android Debug Bridge: screenshots dan screenrecord](https://developer.android.com/tools/adb).

## Verifikasi lokal paket

```bash
python3 -m unittest discover -s tests -p 'test_recording.py' -v
bash -n android_capture.sh
```

Uji media membuat fixture sintetis satu detik menggunakan FFmpeg, menguji decode valid, berkas rusak, audio tanpa video, playlist tersamar, durasi salah, input jaringan terlarang, dan pencegahan PASS staging. Fixture tersebut tidak boleh dimasukkan sebagai pengukuran JUMPA aktual.
