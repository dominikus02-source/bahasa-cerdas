# Kerangka infrastruktur staging JUMPA

Paket menyediakan template dan renderer **offline**. Belum ada server/container
yang diprovisikan, image yang ditarik, sertifikat yang diuji, maupun staging yang
dijalankan. Status render selalu `RENDERED_NOT_DEPLOYED`; tidak membuktikan kapasitas
50, 100, atau 150 peserta.

## Cakupan dan batas layanan

| Bagian | Yang disiapkan |
|---|---|
| LiveKit Server | Image versi `1.13.10`, sama dengan diagnostik PR #306 |
| Redis media | Instance khusus LiveKit/Egress, tanpa port host publik, password terpisah |
| Egress | Config khusus staging, WSS memakai endpoint yang telah dideklarasikan, hasil di `/out` |
| TURN | Bawaan LiveKit; domain dan port TLS sama persis dengan `endpoints.turn` |
| Jaringan/volume | Project Compose `jumpa-qa-<environment_id>`, jaringan control internal dan media bridge; volume baru milik project |
| API LiveKit | Hanya diterbitkan ke `127.0.0.1:17880` pada host |
| App/auth/database/storage/mail | Template env terpisah; **tidak diprovisikan** oleh renderer |

HTTPS/WSS ingress di depan API loopback harus disediakan operator pada host staging
terpisah dari produksi. Proxy meneruskan HTTPS/WSS ke `127.0.0.1:17880`; renderer
tidak membuat proxy, DNS, sertifikat, akun, atau layanan cloud. App harus memakai
auth/database/storage kosong dan mail sink staging yang diaudit. Redis Compose ini
khusus media-plane; jangan memasang volume Redis aplikasi atau produksi ke dalamnya.

Berkas template memakai JSON, yang juga merupakan sintaks YAML valid. Renderer
tidak membutuhkan PyYAML, Docker, Node, ataupun akses jaringan.

## Input yang harus disiapkan operator

Salin konfigurasi `config/staging.example.json` dan isi seluruh endpoint, daftar
host/IP yang diizinkan, bukti isolasi, serta reviewer. Renderer memanggil preflight
mode offline; konfigurasi dengan isolasi belum diverifikasi tetap ditolak. Validasi
DNS serta firewall saat eksekusi dilakukan melalui preflight/runner secara terpisah.

Salin `infra/settings.example.json`, lalu isi:

- `node_ip`: IP staging yang diiklankan sebagai candidate media.
- `bind_ip`: IP staging host untuk RTC TCP 7881 dan UDP 7882.
- `turn_bind_ip`: IP staging host untuk TURN. Boleh sama dengan bind_ip untuk port
  5349. Bila `endpoints.turn` memilih 443, gunakan IP terpisah agar tidak bertabrakan
  dengan HTTPS media ingress.
- `turn_tls_directory`: direktori absolut khusus staging berisi `fullchain.pem`
  dan `privkey.pem`; direktori/file symlink ditolak.
- `redis_image`, `egress_image`: image resmi dengan tag versi lengkap atau digest
  SHA-256 yang telah diperiksa operator. `latest`, tag major/minor saja, dan placeholder
  teks seperti `CHANGE_ME` ditolak. Renderer hanya memeriksa format; tidak menarik image atau
  mengklaim digest/versi tersebut telah diuji bersama.

Ketiga IP wajib tercantum eksplisit pada `allowed_ips`. IP produksi yang dikenal,
bentuk IPv4-mapped IPv6 dari IP produksi, wildcard, loopback, multicast, serta
link-local ditolak. Firewall egress host tetap harus membatasi semua koneksi media,
ICE/TURN, dan akses layanan ke staging yang diizinkan.

Port TURN TLS diturunkan dari URL, dengan default URI 5349. Domain sertifikat harus
sesuai hostname endpoint TURN. Renderer hanya mengecek keberadaan berkas, **tidak
memvalidasi chain, expiry, hostname, atau trust TLS**. Pilihan 5349 belum membuktikan
konektivitas jaringan sekolah yang hanya mengizinkan 443. Rentang relay template
30000–30999/UDP adalah alokasi persiapan, bukan bukti kapasitas.

## Render lokal, tanpa deployment

Renderer Linux menggunakan tiga environment variable khusus:

```text
JUMPA_QA_LIVEKIT_API_KEY
JUMPA_QA_LIVEKIT_API_SECRET
JUMPA_QA_REDIS_PASSWORD
```

Isi dari pengelolaan secret staging; renderer tidak membaca `LIVEKIT_*` atau
`REDIS_PASSWORD` produksi. Secret minimal 32 karakter aman; gunakan nilai acak yang
unik. Jangan menyalin secret ke command history, tiket, atau repositori.

```bash
python3 render_infra.py \
  --config /path/to/staging-reviewed.json \
  --infra /path/to/infra-reviewed.json \
  --output /path/to/new-private-staging-bundle
```

Direktori induk output harus ada. Output baru dibuat mode 0700; config/secret mode
0600. Direktori yang sudah ada, symlink, dan path traversal ditolak. `compose.json`
merujuk berkas `runtime/`; secret tidak disisipkan ke environment Compose atau
laporan render. UID/GID container mengikuti user yang menjalankan renderer agar
file private dan bind volume dapat dibaca/tulis tanpa mengubahnya menjadi world
readable. Render langsung sebagai user layanan staging pada host tujuan; jangan
memindahkan hasil berisi secret ke repo.

Volume project memetakan direktori `state/redis` dan `recordings` yang baru dibuat
dan private. Hasil `/out` Egress tidak dilayani melalui HTTP atau storage publik.
Penyimpanan Egress pada permintaan rekaman harus mengarah ke `/out/<nama-file>`.
Kunci Egress memakai kredensial media staging yang sama dengan LiveKit dan Redis
khususnya, sesuai arsitektur antrean Egress.

Template Egress memakai Chromium tanpa sandbox untuk kerangka ini, tanpa memberi
`SYS_ADMIN` atau mode privileged. Hardening sandbox/container dan kecocokan UID,
codec, image, TLS, dan firewall masih memerlukan review serta uji nyata pada host
terisolasi. `depends_on` hanya mengatur urutan, tidak membuktikan readiness.

Tidak ada command Docker start/deploy otomatis. Operator harus meninjau struktur
render dan melengkapi HTTPS ingress sebelum eksekusi staging memperoleh izin.
Gate 50 → 100 → 150 tetap berada pada laporan QA; default kapasitas server 152
hanya menyediakan ruang untuk profil eksperimental dan dua koneksi alat tambahan,
bukan mengubah batas peserta aplikasi atau membuka tahap berikutnya.

## Sumber teknis

- [Workflow PR #306 pada commit acuan](https://github.com/dominikus02-source/bahasa-cerdas/blob/4a306eee03ef2823c0416205e8f0341bd122f350/.github/workflows/jumpa-isolated-media-diagnostic.yml)
- [Konfigurasi TURN pada repo](https://github.com/dominikus02-source/bahasa-cerdas/blob/4a306eee03ef2823c0416205e8f0341bd122f350/ops/vps/render-livekit-config.sh)
- [Dokumentasi resmi Egress](https://docs.livekit.io/transport/self-hosting/egress/)
- [Dokumentasi resmi deployment dan TURN](https://docs.livekit.io/transport/self-hosting/deployment/)

Pengujian otomatis paket ini memeriksa hasil render fixture, izin berkas, isolasi
struktur, penolakan input produksi, dan larangan overwrite. Tidak ada hasil
pengujian Docker, runtime staging, atau sertifikat yang diklaim.
