# Integrasi probe LiveKit JUMPA

Probe ini mengambil statistik dari `Room` yang sudah dimiliki aplikasi atau harness uji. Ia tidak membuat koneksi, menerbitkan token, memulai rekaman, atau memutus jaringan. Pengujian lokal yang disertakan memakai objek tiruan; hasilnya memverifikasi kode collector, bukan kapasitas media.

## API

```js
import { attachLiveKitProbe } from './browser/livekit-probe.mjs';

const probe = attachLiveKitProbe(room, {
  runId: 'jumpa-staging-50-001',
  identity: 'qa-person-01',
  scope: 'staging',
  intervalMs: 5000,
  joinTimeoutMs: 30000,
  requiredMediaKinds: ['audio', 'video'],
  requiredPublishKinds: ['audio', 'video'], // [] untuk peserta yang hanya menerima
  evidencePath: 'browser/qa-person-01.json',
});
probe.start();
await probe.sample(); // baseline; kehilangan paket masih null pada baseline
// start() menjadwalkan sampel berikut; pemanggilan sample() bersamaan digabung.
// Simpan hasil ke evidencePath dengan harness setelah pengujian:
const evidence = probe.exportEvidence();
probe.stop();
```

`exportEvidence()` menghasilkan `scope`, `run_id`, `identity`, `metrics`, `raw`, `join`, `reconnect`, dan `events`. Ia mengembalikan salinan data sehingga perubahan pemanggil tidak mengubah catatan asli. Semua baris memiliki `run_id`, `identity`, dan `timestamp_ms` dalam epoch milidetik. `raw` berisi statistik RTP yang relevan, tanpa alamat kandidat ICE, credential, token, metadata profil peserta, maupun URL rahasia.

`metrics` memiliki satu baris per identitas penerima dan interval. Packet loss dihitung dengan `100 × ΣΔpacketsLost / Σ(ΔpacketsLost + ΔpacketsReceived)` dari track inbound yang unik. Jitter adalah maksimum jitter track yang tersedia dalam interval, dikonversi dari detik ke milidetik. RTT adalah maksimum `currentRoundTripTime` dari pasangan kandidat yang ditunjuk oleh `transport.selectedCandidatePairId`; pasangan lain tidak dimasukkan. Nilai yang tidak tersedia tetap `null`.

Baseline baru, timestamp statistik yang tidak maju, counter negatif/reset, atau kegagalan membaca statistik membuat loss interval tidak tersedia. Jitter dan RTT dengan timestamp stale juga tidak digunakan. Koreksi `packetsLost` akibat paket terlambat tidak dipaksa menjadi nol. `invalid_intervals`, `missing_jitter_tracks`, `inbound_tracks`, `selected_pairs`, dan `stats_errors` membantu evaluator memeriksa cakupan. Track yang paused/muted atau tidak berlangganan dicatat dalam `paused_tracks`/`unsubscribed_tracks`; saat dilanjutkan, delta paket memerlukan baseline baru. Jangan membuang seluruh baris yang memiliki `null` lalu menganggap cakupan lengkap.

Collector menggunakan API publik `room.remoteParticipants`, `participant.trackPublications`, `track.getRTCStatsReport()`, `room.on()` dan `room.off()`. Tidak mengakses `room.engine`, RTCPeerConnection private, atau menyamakan skor connection quality dengan loss/jitter/RTT. Adaptive subscription JUMPA tetap berlaku; collector hanya mengukur track yang benar-benar diterima. Uji UI dengan video terlihat terbatas tidak boleh dipresentasikan sebagai pengukuran 50 kamera penuh.

## Join dan reconnect

Join baru berhasil jika ada pertumbuhan counter media inbound pada dua snapshot dengan timestamp yang maju dan room tersambung. Semua jenis dalam `requiredMediaKinds` harus bertambah pada interval pengamatan yang sama: profil kamera membutuhkan audio dan video, sehingga audio yang pulih sendirian tidak meluluskan join/reconnect. Baris mengungkap `required_media_kinds` dan `fresh_media_kinds`; outcome mengungkap `received_media_kinds`. Default API mandiri adalah `['audio']` untuk skenario audio saja; runner profil kamera harus memasukkan `['audio', 'video']` secara eksplisit. Event `connected` atau adanya track saja belum cukup. Timeout join dan penghentian probe sebelum media menghasilkan attempt gagal. `joinTimeoutMs=30000` adalah konfigurasi harness awal, bukan ambang QA yang pernah disepakati.

Peserta yang dijadwalkan sebagai publisher juga harus pulih pada arah kirim. Atur `requiredPublishKinds` ke `['audio','video']` untuk kamera+mikrofon, `['audio']` untuk penerbit audio, atau `[]` untuk peserta yang hanya menerima. Probe membaca `localParticipant.trackPublications` dan public `LocalTrack.getRTCStatsReport()`, kemudian memeriksa pertumbuhan `packetsSent`/`bytesSent` outbound per jenis pada interval yang sama. Receiver sehat dengan sender macet tidak dapat lulus join/reconnect. `fresh_publish_kinds` ada pada sampel dan `confirmed_publish_kinds` pada outcome. `media_published` bernilai `null` bila publikasi tidak diwajibkan; nilainya tidak boleh ditafsirkan sebagai bukti kirim untuk peserta subscribe-only. Counter reset/stale/missing memerlukan baseline yang valid kembali. Ini membuktikan pengiriman RTP; pemeriksaan tampilan dan suara pada penerima tetap menjadi bagian QA fungsional.

```js
// Lakukan setelah probe.exportEvidence().join[0]?.success === true.
probe.beginReconnect({ attemptId: 'reconnect-01', kind: 'sdk-full-reconnect' });
// Hook pengujian SDK internal: harness wajib pin versi dan cek metode ini tersedia.
await room.simulateScenario('full-reconnect');
const attempt = await probe.finishReconnect(30000);
```

Jenis `sdk-full-reconnect` merekam jalur pemulihan yang dipicu hook pengujian SDK. `simulateScenario` ditandai `@internal` pada SDK 2.23.0; gunakan hanya di harness yang mem-pin versi dan memeriksa ketersediaan metodenya. Hook ini bukan API produksi yang stabil. Ia **bukan bukti gangguan jaringan fisik, TURN, Wi-Fi, atau perpindahan seluler**. Event `reconnecting`/`signalReconnecting` SDK menjadi observasi fault jenis ini. Kelulusan tetap memerlukan `reconnected` dan pertumbuhan media pada snapshot baru setelah event tersebut; statistik yang sedang dibaca sebelum event dibuang. Outcome menyertakan `duration_ms` (juga alias `elapsed_ms`).

Untuk skenario gangguan jaringan eksternal, beri `kind` berbeda seperti `network-outage`. Orkestrator wajib memanggil `markFaultObserved({source: 'external-observer'})` saat bukti gangguan telah terlihat, sebelum event `reconnected`. Probe tidak melakukan gangguannya. `finishReconnect()` memberikan hasil gagal bila batas waktu terlampaui, fault tidak teramati, event pemulihan tidak ada, atau media belum pulih. Pemanggilan `markFaultObserved()` setelah pemulihan ditolak. Satu attempt aktif pada satu waktu dan ID attempt tidak boleh diulang.

`stop()` melepas listener, menghentikan timer, membuang baseline, dan menyelesaikan attempt tertunda sebagai gagal. Simpan `exportEvidence()` **setelah** `stop()` untuk memperoleh seluruh outcome terminal. Tidak ada data yang otomatis dikirim ke server.

## Integrasi aplikasi JUMPA

`components/jumpa/JumpaQaProbe.tsx` dipasang di dalam `<LiveKitRoom>` pada `JumpaRoomView.tsx`. Collector dinonaktifkan secara default. Untuk build staging khusus, semua nilai berikut harus sesuai:

```dotenv
NEXT_PUBLIC_JUMPA_QA_ENABLED=true
NEXT_PUBLIC_JUMPA_QA_ENVIRONMENT=staging
NEXT_PUBLIC_JUMPA_QA_HOSTNAME=staging.example.test
NEXT_PUBLIC_JUMPA_QA_LIVEKIT_HOSTNAME=media-staging.example.test
```

Alamat tersebut placeholder, bukan target yang dijalankan. Host aplikasi dan media harus memuat label `staging`, cocok persis dengan konfigurasi, dan memakai HTTPS/WSS. Nama produksi yang diketahui serta alamat IP tidak lolos. Guard browser melengkapi preflight isolasi jaringan, Auth, Storage, DB, dan runtime; pencocokan hostname sendiri tidak membuktikan tujuan DNS terpisah.

**Nilai `NEXT_PUBLIC_*` ditanam saat build Next.js.** Mengubah environment container setelah build tidak mengubah nilai browser. Verifikasi hasil build staging dan jangan memakai artefak staging berisi opt-in sebagai artefak rilis produksi.

Selain build dan hostname, setiap browser harus memiliki opt-in eksplisit yang identitasnya cocok dengan pengguna yang sudah mendapat token:

```js
sessionStorage.setItem('jumpa.qa', JSON.stringify({
  runId: 'jumpa-staging-50-001',
  identity: '<userId akun QA pada token JUMPA>',
  scope: 'staging',
  intervalMs: 5000,
  requiredMediaKinds: ['audio', 'video'],
  requiredPublishKinds: ['audio', 'video'],
}));
```

Integrasi aplikasi mewajibkan penerimaan audio dan video secara default. Ubah `requiredMediaKinds` menjadi `['audio']` hanya untuk skenario audio-only yang dinyatakan dalam rencana uji. `requiredPublishKinds` default `[]` karena preferensi mikrofon/kamera pengguna berbeda; harness wajib mengisinya sesuai peran publisher yang direncanakan. Setelah komponen ruang dimount, harness dapat membaca `window.__JUMPA_QA__`. Hapus opt-in dengan `sessionStorage.removeItem('jumpa.qa')` kemudian keluar dari ruang; cleanup menghapus handle. Tidak ada halaman QA publik, endpoint pengumpulan baru, izin tambahan, atau perubahan kapasitas produk. Capture dan ekspor rekaman tetap memerlukan implementasi Egress/fitur produk tersendiri.

## Verifikasi lokal dan sumber

```sh
node --test tests/livekit-probe.test.mjs
```

Kasus uji meliputi loss berbobot, reset dan counter negatif, data jitter/RTT kosong, deduplikasi, sinyal tanpa media, reconnect tanpa fault, hasil async sebelum reconnect, cleanup, identitas salah, dan pemblokiran opt-in produksi.

- API Track: https://docs.livekit.io/reference/client-sdk-js/classes/RemoteTrack.html
- API Room: https://docs.livekit.io/reference/client-sdk-js/classes/Room.html
- Referensi JUMPA: `components/jumpa/JumpaRoomView.tsx`, `components/jumpa/room-controller.tsx`.
- Aturan Next.js lokal yang diperiksa: `node_modules/next/dist/docs/01-app/02-guides/environment-variables.md` dan `node_modules/next/dist/docs/01-app/03-api-reference/01-directives/use-client.md`.

Pengujian media staging, perangkat Android fisik, dan kualitas rekaman tetap `NOT_RUN` sampai ada bukti dari lingkungan tersebut.
