# Validasi lokal paket QA staging JUMPA

Tanggal laporan: **5 Desember 2026 (Asia/Jakarta)**. Cakupan laporan ini adalah
implementasi paket QA dan pemeriksaan lokal. Staging, rekaman produk, dan perangkat
Android fisik belum diverifikasi.

## Hasil yang benar-benar dijalankan

| Pemeriksaan | Hasil | Batas interpretasi |
|---|---|---|
| Python unittest | **91/91 PASS**, 0 skip | Evaluator, integritas bukti, render konfigurasi, koleksi counter, file rekaman, mock adb |
| Node test | **48/48 PASS**, 0 skip | 25 probe SDK dengan mock, 6 guard runner, 17 lifecycle Egress dengan stub |
| Build aplikasi dengan konfigurasi default | **PASS**, exit 0 | Compile, TypeScript, prerender; endpoint data diganti placeholder loopback |
| Build aplikasi dengan probe QA aktif | **PASS**, exit 0 | Flag QA staging aktif saat compile; endpoint tetap placeholder loopback |
| Typecheck khusus komponen QA | **PASS**, exit 0 | Deklarasi SDK/React yang terpasang, tanpa akses media |
| Sintaks Python/Bash/Node | **PASS** | Tidak membuktikan jaringan staging |
| Workflow YAML | **PASS**, trigger hanya manual | Workflow tidak dijalankan di GitHub |
| Pembacaan collector host | **PASS**, 3 row lokal | Uji baca `/proc`, bukan p95 atau kapasitas server |
| Checksum binary LiveKit/CLI | **Cocok dengan PR #306** | Hanya verifikasi artefak executable yang dipakai untuk percobaan lokal |
| Loopback media 50 peserta | **NOT_RUN**, exit 2 | Startup SFU ditolak lingkungan sebelum generator peserta diluncurkan |

Log tersedia pada [Python](validation/python-tests.txt),
[Node](validation/node-tests.txt), [guard default](validation/preflight-blocked.txt),
dan [startup loopback](validation/loopback-50.txt).
Ringkasan mesin: [status.json](validation/status.json).

Tes FFmpeg menggunakan file media sintetis yang benar-benar dibuat dan didecode
secara lokal. File valid, audio tanpa video, file rusak/terpotong, input URL,
playlist, timeout, dan tool yang tidak tersedia diperiksa. Hasil teknis file
tidak dianggap bukti bahwa fitur rekaman JUMPA telah dibangun atau bekerja.

Tes Egress memakai state machine dan clock tiruan, bukan service Egress.
Pemeriksaan meliputi ACTIVE/COMPLETE, failure, ID salah, hasil file kosong,
cancellation, timeout, dan upaya cleanup. Jika job ID belum pernah diterima,
laporan tidak mengklaim cleanup sukses.

## Percobaan media lokal dan keterbatasan lingkungan

LiveKit Server **1.13.10** dan CLI **2.19.1** berhasil diunduh dari rilis resmi dan
diverifikasi dengan checksum yang tercantum di workflow PR #306. Pemeriksaan
`--version` kedua binary sesuai.

Server kemudian dicoba dengan konfigurasi baru yang hanya mengikat loopback
`127.0.0.1`, port 17880–17882, dan kredensial lokal acak. Startup gagal dengan:

```text
failed to get create network: route ip+net: netlinkrib: operation not permitted
```

Tidak ada load 50 peserta yang diluncurkan, tidak ada hasil join/roster/p95 media,
dan tidak ada fallback ke server produksi atau staging. Skrip sekarang memberi
status `NOT_RUN` yang jelas untuk kegagalan startup, serta membersihkan proses
yang dibuatnya. Tidak dilakukan perubahan permission atau jaringan untuk
menghindari pembatasan lingkungan.

`/sys/class/net` tidak tersedia pada lingkungan ini. Collector host mendukung
fallback baca `/proc/net/dev`; interface yang tidak ada tetap dianggap data
hilang. Smoke tiga sampel berhasil pada loopback, menggunakan scope `local`.
Angka itu tidak dipakai untuk menyimpulkan kapasitas atau kualitas jaringan.

Docker dan adb tidak tersedia. Wrapper Chromium ada tetapi binary executable
yang dituju tidak tersedia; browser media SDK nyata tidak dijalankan. Pengujian
browser probe memakai mock yang mencerminkan kontrak publik SDK terpasang.

## Kriteria dan hasil kapasitas

Ambang pengguna tetap: join/reconnect ≥99%; loss p95 ≤1%; jitter p95 ≤30 ms;
RTT p95 ≤150 ms; CPU p95 ≤70%; RAM max ≤80%; TX p95 ≤60%; rekaman dan
presentasi Android harus berfungsi dengan bukti. Seluruhnya memerlukan data nyata.

| Target | Laporan | Status | Izin naik tahap |
|---|---|---|---|
| 50 | [JSON](validation/report-50.json), [Markdown](validation/report-50.md) | **NOT_RUN** | Belum membuka 100 |
| 100 | [JSON](validation/report-100.json), [Markdown](validation/report-100.md) | **NOT_RUN** | Diblok karena 50 belum PASS |
| 150 | [JSON](validation/report-150.json), [Markdown](validation/report-150.md) | **NOT_RUN** | Diblok karena 100 belum PASS |

Laporan tersebut berasal dari plan kosong yang sengaja tidak memiliki waktu
eksekusi maupun nilai ukur. Ia menguji bahwa evaluator tidak membuat kelulusan
semu. `progression=PASS` pada target 50 hanya berarti tidak ada tahap prasyarat;
status keseluruhan tetap NOT_RUN.

## Temuan kode yang memengaruhi langkah berikutnya

- PR #306 masih draft dan belum merge pada audit sumber pekerjaan ini. Diagnostik
  loopback yang sukses di PR itu tidak diganti menjadi klaim staging.
- Rekaman produk masih `recording=false` pada commit aplikasi yang diperiksa.
  Probe Egress independen mempersiapkan QA, tetapi tidak membuat endpoint,
  izin Premium, tombol, atau alur playback produk.
- PR #306 dan main mempunyai kebijakan kapasitas berbeda. Paket QA tidak menyalin
  perubahan kuota; admission harus diuji pada source SHA staging yang dinyatakan.
- Isolasi Auth/Storage/DB/Redis/SMTP wajib diperiksa bersama endpoint media.
  Status isu repo bukan bukti bahwa runtime staging terkini telah diperbaiki.
- `sdk-full-reconnect` bukan bukti putus jaringan Internet. Gate
  `network_reconnect` tetap membutuhkan skenario nyata dengan log gangguan.

Perubahan disiapkan sebagai draft PR. Tidak ada merge/deployment atau dispatch
workflow. Commit memakai `[skip ci]` agar permintaan menjalankan pemeriksaan lokal
saja dipertahankan; hasil CI remote belum diklaim.

## Reproduksi

```bash
bash scripts/jumpa-staging/run_local_checks.sh
```

Untuk build, gunakan placeholder loopback pada DATABASE_URL/DIRECT_URL, URL Auth,
URL media, dan SITE_URL; jangan memuat env VPS produksi. Jalankan `npm ci`, lalu
`npm run build`. Persiapan dependency menjalankan Prisma generate lokal, tanpa
migrasi DB. Berkas hasil generator build yang tidak berkaitan dengan QA tidak
diikutkan ke perubahan PR.
