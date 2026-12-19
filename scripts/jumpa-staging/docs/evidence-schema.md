# Kontrak bukti QA JUMPA v0.3

Evaluator `qa.py` membaca **berkas lokal** dan tidak menghubungi server. Format v0.3
menggantikan array angka dan peta boolean v0.2. Migrasi sengaja tidak menebak
identitas, timestamp, host, percobaan ulang, atau bukti yang tidak ada.

Ambang berasal dari kesepakatan QA pada percakapan pekerjaan JUMPA:

| Pemeriksaan | Ambang |
|---|---:|
| Join | ≥99% dari semua percobaan |
| Reconnect | ≥99% dari semua percobaan |
| Packet loss p95 | ≤1% |
| Jitter p95 | ≤30 ms |
| RTT p95 | ≤150 ms |
| CPU host p95 | ≤70% |
| RAM host maksimum | ≤80% |
| Network TX p95 | ≤60% dari kapasitas link yang dinyatakan |
| Isolasi, admission, roster stabil, rekaman, Android, reconnect jaringan nyata | Bukti dan review wajib |

Aturan identitas, waktu, jumlah sampel, serta verifikasi berkas di bawah merupakan
aturan kelengkapan bukti paket ini. Aturan tersebut bukan angka SLA tambahan yang
sudah dibuktikan dengan pengujian staging.

## Struktur utama

```json
{
  "schema_version": 1,
  "run_id": "jumpa-50-20261205-01",
  "scope": "staging",
  "target": 50,
  "scenario": "network-reconnect",
  "start_ms": 1796482800000,
  "end_ms": 1796483500000,
  "expected_identities": ["participant-000"],
  "manifest": {
    "interval_ms": 5000,
    "steady_start_ms": 1796482850000,
    "steady_end_ms": 1796483450000,
    "source_sha": "4a306eee03ef2823c0416205e8f0341bd122f350",
    "environment_id": "jumpa-staging-isolated-01",
    "expected_host_ids": ["sfu-01"]
  },
  "metrics": [],
  "join": [],
  "reconnect": [],
  "checks": {}
}
```

Contoh di atas **tidak lengkap dan tidak dapat PASS**: `expected_identities` harus
memuat tepat 50/100/150 identitas manusia yang direncanakan, masing-masing unik.
Daftar tersebut ditetapkan sebelum menjalankan peserta agar peserta gagal tidak
hilang dari denominator. `scope` harus `fixture`, `local`, atau `staging`.
`source_sha` memakai SHA Git lengkap dalam huruf heksadesimal kecil, bukan branch
yang dapat bergeser. Timestamp yang belum diobservasi pada plan boleh `null` dan
menghasilkan `NOT_RUN`. `environment_id` menamai satu konfigurasi staging yang diaudit, bukan hostname
produksi. Buat ID baru bila isolasi/infrastruktur yang dibandingkan berubah.

Timestamp memakai epoch UTC dalam milidetik, termasuk timestamp host dan browser.
Sinkronkan jam seluruh generator/host dan simpan sumber sinkronisasinya bersama
bukti isolasi. Clock drift tidak dikoreksi dengan menebak. Jendela steady-state
harus berada di dalam jendela run. Setiap tahap punya `run_id` baru.

## Sampel metrik

Satu row boleh memiliki sebagian metric. Contoh client dan server:

```json
[
  {
    "run_id": "jumpa-50-20261205-01",
    "identity": "participant-000",
    "timestamp_ms": 1796482855000,
    "loss_pct": 0.4,
    "jitter_ms": 8.1,
    "rtt_ms": 64
  },
  {
    "run_id": "jumpa-50-20261205-01",
    "host_id": "sfu-01",
    "timestamp_ms": 1796482855000,
    "cpu_pct": 38.1,
    "ram_pct": 43.2,
    "tx_pct": 27.5
  }
]
```

Seluruh row harus memakai `run_id` yang sama. Client memakai identitas pada
`expected_identities`; host memakai `manifest.expected_host_ids`. Simpan data
mentah per-track dan counter host dalam berkas terpisah. Normalisasi setiap
interval menjadi satu nilai per metric per identitas/host/timestamp:

- Loss: jumlah delta paket hilang / jumlah delta paket diterima + hilang, ×100.
  Counter reset, nilai tidak tersedia, dan interval tanpa paket bukan loss nol.
- Jitter: detik dari WebRTC dikali 1.000; gunakan nilai terbesar dari track yang
  relevan pada interval itu agar banyak track tidak mengubah bobot peserta.
- RTT: detik selected candidate pair dikali 1.000; gunakan nilai terbesar dari
  transport yang relevan. Jangan memakai ICE candidate yang tidak dipilih.
- CPU: rasio delta waktu sibuk seluruh CPU host; bukan `%CPU` rata-rata lifetime
  sebuah proses dan bukan persentase satu core.
- RAM: penggunaan host yang dinyatakan collector. Evaluator memakai maksimum.
- TX: delta byte keluar ×8 / delta detik / kapasitas link bps ×100. Nilai >100%
  tetap dianggap overload yang gagal, tidak dipotong menjadi 100%.

Nilai `null` menyatakan tidak tersedia; tidak diubah menjadi nol. NaN, Infinity,
boolean, angka negatif, serta loss/CPU/RAM >100 merupakan input invalid. Nilai
duplikat untuk metric/identitas/timestamp yang sama invalid dan tidak menambah
jumlah sampel.

Per metric, **setiap** peserta dan host yang direncanakan harus punya sedikitnya
`max(20, floor(durasi_steady / interval))` sampel valid. Sampel pertama dan terakhir
harus mencakup awal/akhir steady-window dengan toleransi satu interval; gap tidak
boleh melampaui dua interval. Missing/null tetap menghalangi PASS. Sampel ramp dan
cooldown di luar steady-window tidak masuk p95, tetapi timestamp di luar keseluruhan
run invalid.

p95 memakai nearest-rank `sorted_values[ceil(0.95*N)-1]`. Threshold client diterapkan pada
pool sampel steady-state dengan pemeriksaan coverage per peserta. Laporan juga
memuat percentile setiap peserta dan nilai peserta terburuk; metrik tersebut
berguna untuk review tanpa diam-diam mengubah ambang yang disepakati. Untuk beberapa
SFU, ambang server diterapkan pada **setiap host** dan nilai host terburuk menjadi
nilai gate; banyak host yang idle tidak dapat menutupi satu host yang overload.
Nilai pooled juga tersedia sebagai konteks.

## Percobaan join dan reconnect

```json
{
  "run_id": "jumpa-50-20261205-01",
  "identity": "participant-000",
  "attempt_id": "reconnect-participant-000-1",
  "timestamp_ms": 1796483360000,
  "success": true,
  "media_received": true,
  "fault_observed": true,
  "duration_ms": 3210,
  "evidence": ["raw/client-events.jsonl"]
}
```

`join` dan `reconnect` masing-masing berupa array attempt. `attempt_id` unik pada
masing-masing kategori. **Semua percobaan, termasuk gagal dan retry, tetap masuk
denominator**. Semua identitas yang direncanakan harus punya setidaknya satu
percobaan. Identitas tambahan atau duplikasi attempt invalid.

Join berhasil memerlukan `success=true` dan `media_received=true`. Event connected
saja bukan bukti penerimaan media. Reconnect juga memerlukan
`fault_observed=true` dan `duration_ms` valid. Simpan jenis gangguan, timestamp
gangguan, event SDK, dan bukti media kembali dalam evidence mentah. Event reconnected
saja bukan bukti media pulih. Percobaan tanpa fault/media dianggap gagal. Durasi p95
reconnect dilaporkan tanpa mengarang batas durasi yang belum disepakati.

Skenario SDK reconnect, signal-only, gangguan jaringan nyata, dan refresh halaman
harus dinamai berbeda. Sukses suatu skenario tidak membuktikan semua skenario
reconnect. Reviewer memeriksa bahwa bukti sesuai dengan nama skenario.

## Review fungsional

Keenam gate berikut wajib: `checks.isolation`, `checks.admission`,
`checks.sustained_roster`, `checks.recording`, `checks.android`, dan
`checks.network_reconnect`.

```json
{
  "status": "NOT_RUN",
  "reason": "Perangkat Android fisik belum diuji",
  "reviewer": "",
  "evidence": []
}
```

Untuk `PASS` atau `FAIL`, sediakan nama reviewer dan daftar path berkas bukti yang
benar-benar ada, tidak kosong, dan berada di direktori evidence atau turunannya.
Absolute path, `..`, path keluar melalui symlink, dan URL bukan referensi bukti
lokal yang valid. Unduhan/penyalinan berkas bukti dilakukan terpisah; evaluator tidak
mengunduh apa pun. `BLOCKED` dari alat pendukung diperlakukan sebagai `NOT_RUN`.

Reviewer memastikan rekaman produk dapat dimulai/dihentikan dan diputar; probe
Egress atau file fixture saja tidak cukup. Android menuntut perangkat fisik,
receiver jarak jauh, rotasi, background/foreground, reconnect, start/stop serta
penolakan izin. Jangan menandai dua gate tersebut PASS hanya karena load generator
atau codec decoder bekerja.

`network_reconnect` menuntut bukti gangguan jaringan nyata yang terkendali dan
pemulihan media. Simulasi `sdk-full-reconnect` hanya menguji jalur SDK dan tidak
mengisi gate jaringan ini secara otomatis. Pemisahan gate adalah kualifikasi
bukti, bukan tambahan ambang numerik atau klaim bahwa jaringan sudah diuji.

## Status, command, dan kenaikan kapasitas

```bash
python3 qa.py runs/50/evidence.json --output runs/50/report.json --markdown runs/50/report.md
python3 qa.py runs/100/evidence.json --previous runs/50/report.json --output runs/100/report.json
python3 qa.py runs/150/evidence.json --previous runs/100/report.json --output runs/150/report.json
```

Runner Python dapat memanggil `progression_check(plan, previous_report_path)`
**sebelum membuat traffic**. Fungsi ini mengembalikan objek status/reasons dan
tidak menjalankan pengujian. Target 100/150 hanya boleh dijalankan apabila status
tersebut `PASS`. Tetapkan `plan.start_ms` ke waktu mulai yang direncanakan supaya
urutan kronologis dapat diperiksa sebelum traffic.

| Status | Arti | Exit code |
|---|---|---:|
| `PASS` | Semua gate lengkap/lulus dengan scope staging | 0 |
| `LOCAL_ONLY` | Semua gate logika lulus, scope fixture/local | 2 |
| `NOT_RUN` | Bukti belum lengkap atau tahap sebelumnya belum tersedia | 2 |
| `FAIL` | Ambang atau gate fungsional gagal | 1 |
| `INVALID` | Format/bukti saling bertentangan atau input tidak valid | 1 |

Urutan prioritas gabungan: INVALID, FAIL, NOT_RUN, lalu PASS/LOCAL_ONLY. Karena itu
run yang sudah menunjukkan kegagalan tidak menjadi netral hanya karena bukti lain
masih kosong. Nilai metric yang sudah ada tetap terlihat dengan statusnya.

Untuk 100, laporan sebelumnya harus 50; untuk 150 harus 100. Laporan sebelumnya
harus staging PASS, environment_id sama, run_id berbeda, serta selesai sebelum
tahap baru dimulai. Evaluator membaca ulang evidence asli dan file bukti, mencocokkan
SHA-256 input JSON beserta hash/ukuran setiap berkas bukti yang direferensikan, dan
mengevaluasi ulang rantai tahap sebelumnya. Menulis
`{"status":"PASS"}` saja tidak membuka tahap berikutnya. Simpan struktur direktori
report/evidence dan semua file buktinya ketika menyalin hasil.

Report menyimpan `evidence_inventory` yang memuat path, SHA-256, dan ukuran berkas
bukti. Hash dihitung secara streaming sehingga rekaman besar tidak dibaca sekaligus
ke RAM. Hash mencegah pemakaian evidence yang berubah tanpa evaluasi ulang; hash tersebut
**bukan tanda tangan atau bukti autentikasi eksekusi staging**. Reviewer masih harus
memeriksa asal data dan isolasi. Fixture pengujian unit yang menguji cabang status
PASS tidak mewakili hasil staging aktual.
