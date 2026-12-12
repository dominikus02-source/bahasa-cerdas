# JUMPA staging QA v0.3

Paket pengujian terpisah untuk **50 → 100 → 150 peserta**. Default seluruh entry
point adalah pemeriksaan lokal atau dry-run. Pembuatan rencana dan kelulusan tes
kode tidak berarti staging sudah diuji.

Dasar diagnostik: [PR #306](https://github.com/dominikus02-source/bahasa-cerdas/pull/306),
commit `4a306eee03ef2823c0416205e8f0341bd122f350`,
[run loopback yang sukses](https://github.com/dominikus02-source/bahasa-cerdas/actions/runs/46824614721).
Implementasi ini disiapkan di atas main `3499ebae3d9ebc20d7b96dbbfb14dbdf2eb06908`;
perubahan kuota pada PR #306 tidak disalin atau di-merge oleh paket ini.

## Batas kelulusan

| Metrik | Syarat |
|---|---:|
| Join dengan media diterima | ≥99% dari seluruh percobaan |
| Reconnect dengan media pulih | ≥99% dari seluruh percobaan |
| Packet loss p95 | ≤1% |
| Jitter p95 | ≤30 ms |
| RTT p95 | ≤150 ms |
| CPU host p95 | ≤70% |
| RAM host maksimum | ≤80% |
| Network TX p95 | ≤60% kapasitas link yang dinyatakan |
| Rekaman dan presentasi Android | Bukti fungsi dan review lulus |

Angka di atas berasal dari kesepakatan QA pada percakapan pekerjaan JUMPA. Parameter
uji paket ini—steady-state 600 detik, interval 5 detik, deadline reconnect 60 detik,
jumlah generator, dan kecukupan sampel—adalah rancangan pengujian yang perlu
dicatat pada setiap run, bukan hasil staging atau SLA baru.

`qa.py` menghitung nearest-rank p95; RAM memakai maksimum. Coverage diperiksa per
peserta/per host. CPU/TX juga harus memenuhi batas pada setiap host. Tidak ada
substitusi angka nol untuk data kosong, baseline, counter reset, atau statistik
yang tidak tersedia. Semua retry tetap masuk denominator. Dengan satu percobaan
per peserta, 49/50 = 98% gagal; 99/100 = 99% memenuhi rate tetapi seluruh gate
lain tetap wajib. File dan hash mendukung review konsistensi, bukan autentikasi
bahwa suatu pengujian benar-benar terjadi.

## Isi paket

| Komponen | Kegunaan |
|---|---|
| `browser/livekit-probe.mjs` | Collector SDK LiveKit publik, join/media, reconnect, sampel per peserta dan raw per track |
| `components/jumpa/JumpaQaProbe.tsx` pada repo | Integrasi opt-in di dalam `LiveKitRoom`, tanpa endpoint upload atau UI baru |
| `run_browser.mjs` | Generator media staging terdistribusi; default offline; SDK full reconnect |
| `collect_host.py` | Counter Linux CPU/RAM/TX pada host SFU, JSONL |
| `assemble.py` | Gabung bukti run tanpa menghilangkan percobaan gagal/identitas hilang |
| `qa.py` | Laporan JSON + Markdown dan gate urutan 50/100/150 |
| `egress_probe.mjs` | Start/status/stop Egress independen dengan namespace room QA |
| `recording.py` | SHA-256, stream, durasi, dan decode penuh file rekaman lokal |
| `android_capture.sh` | Metadata/screenshot/video perangkat terpilih; default dry-run |
| `preflight.py` | Pemeriksaan semua endpoint, isolasi, identitas run dan tahap sebelumnya |
| `render_infra.py`, `infra/` | Konfigurasi media staging privat; tidak melakukan provisioning/deployment |
| `local-load.sh` | Diagnostik loopback 50 peserta dengan binary versi PR #306 |
| `run_local_checks.sh` | Pengujian kode, sintaks, gate default, dan laporan NOT_RUN |

## Jalankan pemeriksaan lokal

Dari root repository:

```bash
bash scripts/jumpa-staging/run_local_checks.sh
```

Python 3.12+ dan Node 20+ cukup untuk tes collector/evaluator dengan mock. Tes
berkas media memakai FFmpeg/FFprobe jika terpasang; bila tidak ada, tes tersebut
menampilkan SKIP, bukan mengklaim decode lulus. Docker, adb, LiveKit Server,
browser Chromium, dan endpoint staging tidak dibutuhkan oleh suite offline.

`local-load.sh` hanya dapat dijalankan bila `livekit-server 1.13.10` dan `lk 2.19.1`
terpasang. Skrip memakai server baru pada loopback, kredensial acak lokal, dan
menutup proses yang dibuatnya. Hasilnya tetap `LOCAL_ONLY`. Versi serta checksum
arsip referensi tersedia pada `config/baseline.json`; skrip tidak mengunduh binary
atau memakai endpoint tersimpan di konfigurasi produksi.

Workflow `.github/workflows/jumpa-staging-qa-local.yml` hanya `workflow_dispatch`
untuk suite offline. Tidak ada schedule, deployment, atau pemanggilan staging.
Workflow tidak dijalankan pada pekerjaan penyiapan ini.

## Integrasi ke ruang aplikasi

Komponen `JumpaQaProbe` sudah dipasang di dalam provider `LiveKitRoom`, dengan flag
build default mati. Aktivasi memerlukan **seluruh** flag staging, hostname aplikasi
dan media yang cocok, HTTPS/WSS, serta opt-in sessionStorage identitas peserta.
Panduan lengkap: [integrasi LiveKit](docs/livekit-integration.md).

Collector memakai `RemoteTrack.getRTCStatsReport()` dan
`LocalTrack.getRTCStatsReport()`. Ia tidak mengambil peer connection dari private
engine. Join/reconnect membutuhkan pertumbuhan counter media yang diwajibkan,
bukan sekadar event connected/reconnected. Contoh profil 50: 10 kamera+audio,
30 audio, 10 hanya menerima. Semua menerima audio+video; pengirim juga harus
membuktikan audio/video keluar sesuai perannya. Video disubscribe maksimal sembilan
per penerima untuk mendekati pola grid 3×3 diagnostik.

`simulateScenario('full-reconnect')` pada runner adalah hook **pengujian internal**
SDK 2.23.0. Runner memeriksa versi/keberadaan hook. Perubahan versi memerlukan
review ulang. Hasil tersebut tidak diganti namanya menjadi uji putus Internet.
Gate `network_reconnect` mensyaratkan bukti gangguan jaringan nyata terpisah;
lihat [prosedur reconnect jaringan](docs/network-reconnect.md).

## Persiapan staging—belum dijalankan

1. Sediakan host/generator, app, Auth, DB, Redis, Storage, SMTP sink, LiveKit,
   TURN/TLS, dan Egress yang terpisah. Mengganti hostname saja tidak memisahkan
   backend. Isu repo [#206](https://github.com/dominikus02-source/bahasa-cerdas/issues/206)
   dan [#208](https://github.com/dominikus02-source/bahasa-cerdas/issues/208) menjadi
   referensi pemeriksaan; status runtime terkini tidak diasumsikan dari isi isu.
2. Salin `config/staging.example.json` menjadi konfigurasi privat. Isi seluruh
   endpoint tanpa username/password, daftar IP pasti, hasil review isolasi, dan
   path bukti firewall/jaringan. Template sengaja **BLOCKED**.
3. Terapkan egress firewall pada seluruh host/generator. Browser routing hanya
   membatasi HTTP/WebSocket; itu tidak membatasi UDP/ICE. Preflight DNS tidak
   menggantikan firewall. API SDK menonaktifkan failover ke host lain.
4. Siapkan konfigurasi media dari [panduan infrastruktur](docs/staging-infrastructure.md).
   Tidak ada service produksi, network Docker eksternal, atau direktori VPS
   produksi yang diwarisi. `render_infra.py` hanya menulis konfigurasi lokal.
5. Sinkronkan jam host/generator. Tetapkan identitas manusia sebelum run dimulai.
   Untuk app E2E gunakan identitas pengguna uji asli; identitas Android
   `screen:<owner>` adalah koneksi media tambahan, bukan manusia baru.

### Rencana 50 peserta

Perintah berikut hanya menulis rencana kosong dan tidak membuat traffic:

```bash
cd scripts/jumpa-staging
python3 preflight.py --plan runs/50/plan.json --target 50 \
  --run-id jumpa-50-review-01 --source-sha FULL_COMMIT_SHA --shards 5
node run_browser.mjs --config staging.json --plan runs/50/plan.json
```

Untuk run nyata, buat **rencana baru** dengan `--start-ms` epoch UTC beberapa menit
ke depan. Semua generator harus memakai byte rencana yang identik. Jalur execute
memerlukan metadata lengkap, isolasi diverifikasi, DNS sesuai allowlist, browser
terpasang, serta kredensial QA khusus. Ia tidak membaca fallback `LIVEKIT_*`.

```bash
# Hanya setelah staging terpisah tersedia dan uji nyata diotorisasi.
# Isi JUMPA_QA_LIVEKIT_API_KEY/SECRET secara privat pada setiap generator.
export JUMPA_QA_STAGING_ACK=jumpa-50-review-01
node run_browser.mjs --config staging.json --plan runs/50/plan.json \
  --shard-index 0 --output runs/50/generator-0 --execute-staging
```

Jalankan indeks 0..4 pada lima generator terpisah untuk contoh lima shard. Generator
0 membuat room dengan metadata run, environment, waktu mulai, dan hash rencana.
Generator lain menolak room yang tidak cocok. Semua mempertahankan publisher
sampai batas waktu bersama agar satu generator tidak menghentikan media peserta
lain terlalu dini. Bila coordinator abort, ia tidak menghapus room yang masih
dipakai shard lain; operator memeriksa room QA yang tepat setelah seluruh shard
berhenti. Tidak ada retry diam-diam yang menghilangkan attempt gagal.

Runner adalah **uji media SFU**. Ia tidak melewati login, izin host, atau admission
API JUMPA, sehingga `checks.admission` tetap perlu uji produk dengan collector
opt-in. Dua koneksi tambahan dicadangkan untuk alat Egress/pengamat; roster harus
membedakan peserta manusia terencana dari alat. Jangan mengklaim 50 manusia dari
jumlah koneksi media mentah.

Pada host SFU, kumpulkan metrik yang sama waktunya:

```bash
python3 collect_host.py --iface eth0 --link-bps KAPASITAS_AKTUAL_BPS \
  --scope staging --run-id jumpa-50-review-01 --host-id sfu-staging-01 \
  --interval 5 --samples JUMLAH_SESUAI_DURASI > host.jsonl
```

Kapasitas TX adalah kapasitas link yang disediakan, bukan nilai peak dari run.
Collector mengukur host Linux, bukan jatah container atau load generator.
Jalankan collector terpisah pada tiap SFU yang terlibat.

### Rekaman dan Android

Pada sumber yang diperiksa, fitur `recording` produk masih false. Probe Egress
independen tidak membangun API/izin/UI rekaman JUMPA. Tetap perlukan integrasi
produk, playback manusia, dan pemeriksaan kontinuitas lintas reconnect/refresh
sebelum gate rekaman PASS. Observasi lama gap sekitar 1,38 detik adalah riwayat,
bukan toleransi QA baru.

```bash
# Default dry-run; tidak mengirim startEgress.
node egress_probe.mjs --config staging.json --plan runs/50/plan.json
# File yang sudah tersedia secara lokal, tidak mengunduh media dari server.
python3 recording.py /path/rekaman.mp4 --scope staging --run-id jumpa-50-review-01
bash android_capture.sh --help
```

Lihat [rekaman dan presentasi Android](docs/recording-android.md) untuk argumen,
berkas bukti dan checklist perangkat fisik. Screenshot/video adb saja tidak
mengubah checklist fungsi menjadi PASS.

### Gabung bukti dan buat laporan

```bash
python3 assemble.py --plan runs/50/plan.json \
  --clients runs/50/generator-*/clients/*.json --host host.jsonl \
  --checks reviewed-checks.json --output runs/50/final/evidence.json
python3 qa.py runs/50/final/evidence.json \
  --output runs/50/final/report.json --markdown runs/50/final/report.md
```

Manual checks memuat `run_id`, `scope: staging`, `target`, dan `checks`; semua
referensi relatif terhadap direktori final evidence dan harus benar-benar ada.
`assemble.py` menyimpan raw utuh dengan hash; hanya metric di luar window run
dipotong dari agregat, dengan jumlah/rentang pengecualian dicatat. Semua attempt
tetap diperiksa. Data fixture/local, scope yang bercampur, duplikat identitas,
path keluar direktori, bukti hilang, dan data invalid memblok PASS.

Format lengkap: [kontrak evidence](docs/evidence-schema.md).

### Naik ke 100 dan 150

Gunakan run_id baru dan `--target 100`/`150`. Sebelum traffic, runner/preflight
mewajibkan `--previous /path/report-50.json` atau `report-100.json`. Evaluator
membaca ulang sumber dan hash berkas bukti tahap sebelumnya pada environment yang
sama. Mengedit satu field report menjadi `PASS` tidak membuka tahap berikutnya.

Profil medianya 20/80/20 pada 100 dan 30/120/30 pada 150 (kamera/audio termasuk
kamera/subscribe-only). Kapasitas SFU bukan kelulusan kuota produk. PR #306 membatasi
Premium ke 50; main pada saat pekerjaan ini mempunyai kebijakan berbeda. Paket ini
tidak mengubah kedua kebijakan tersebut. Verifikasi admission sesuai commit app
yang benar-benar dideploy di staging sebelum menarik kesimpulan kapasitas produk.

## Status pelaksanaan

Hasil implementasi dan pemeriksaan lokal dicatat dalam `docs/LOCAL_VALIDATION.md`.
Seluruh klaim capacity staging 50/100/150 tetap **NOT_RUN** sampai bukti nyata
dikumpulkan dan direview. Tidak ada deployment atau sertifikasi production dalam
paket maupun laporan lokal ini.
