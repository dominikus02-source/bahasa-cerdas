# Reconnect SDK dan gangguan jaringan

`run_browser.mjs` menguji `sdk-full-reconnect` pada SDK yang dipin ke 2.23.0.
Hook internal untuk pengujian itu memaksa SDK membangun ulang koneksi. Hasilnya
tidak membuktikan perpindahan Wi-Fi/seluler, gangguan UDP, atau fallback TURN.
Gate `network_reconnect` tetap `NOT_RUN` sampai pengujian jaringan nyata direview.

## Bukti yang diperlukan

Jalankan gangguan hanya pada generator/perangkat uji dan jaringan staging yang
sudah dipisahkan. Gunakan identitas dan `run_id` yang sama dengan rencana yang
sedang diukur. Ambil baseline media sebelum gangguan dan catat waktu UTC perangkat.

1. Pada probe peserta yang terdampak, panggil
   `beginReconnect({attemptId: 'network-qa-001-1', kind: 'network-outage'})`.
2. Terapkan putus jaringan dengan kontrol pada perangkat uji atau network namespace
   khusus generator. **Jangan jalankan perubahan interface, firewall, atau `tc`
   pada host SFU/produksi atau jaringan default mesin kerja.**
3. Setelah gangguan benar-benar teramati, panggil
   `markFaultObserved({source: 'device-network-log'})`. Simpan log pengendali gangguan
   beserta timestamp; memanggil method saja tidak menjadi bukti gangguan.
4. Pulihkan jaringan. `finishReconnect(60000)` menghitung sukses hanya setelah event
   reconnect dan pertumbuhan media baru. Timeout, kegagalan, serta retry tetap
   disimpan. Parameter 60 detik adalah rancangan uji, bukan SLA yang disepakati.
5. Ekspor seluruh evidence probe. Review semua peserta yang direncanakan,
   bukan hanya satu ponsel. Rate join/reconnect tetap ≥99% dari seluruh attempt.
6. Simpan video pengamat jarak jauh untuk kamera, mikrofon, dan presentasi.
   Periksa pengirim dan penerima pulih serta tidak ada peserta duplikat.

Uji minimum yang direncanakan: putus/pulih singkat, Wi-Fi ke seluler pada Android,
dan jaringan dengan UDP diblok (verifikasi selected candidate memakai relay/TURN).
Catat masing-masing sebagai skenario terpisah; jangan menggabungkan latency/loss
dari jaringan berbeda ke satu p95. Isi `checks.network_reconnect` dengan reviewer
dan path bukti hanya setelah memeriksa hasil nyata.

`browserContext.setOffline(true)` sengaja tidak dipakai sebagai bukti putus media:
mematikan HTTP tidak dengan sendirinya membuktikan jalur UDP WebRTC terputus.
Paket ini tidak mengubah firewall atau jaringan host secara otomatis.
