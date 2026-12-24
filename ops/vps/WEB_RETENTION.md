# Retensi versi web

Kebijakan berlaku hanya untuk tag otomatis bahasacerdas/web dengan format prev-YYYYMMDDTHHMMSSZ dan akhiran opsional -live. Satu ID image dapat memiliki beberapa tag. Simpan sedikitnya tujuh ID terbaru, tujuh pin live terbaru, serta semua ID dengan tag berumur paling lama 72 jam. Lindungi semua image yang dipakai kontainer, termasuk yang berhenti, serta semua ID dengan tag lain seperti stable, rescue atau tag manual. Jika pin aktif hilang, proses berhenti. Tag lama yang dihapus tidak tersedia lagi untuk rollback lokal.

Pemeliharaan umum tetap tidak boleh membuang tag. Hanya timer ini yang merotasi versi web. Timer juga membersihkan tiga lapisan kompilasi web yang terhubung dengan penanda web-build-fingerprint, berumur lebih dari 30 menit, tidak dibagikan dan dapat dibuang oleh BuildKit. Cache npm, volume, berkas pengguna dan cadangan database tidak menjadi sasaran.

## Instalasi

Gunakan akun pemeliharaan dengan akses Docker, akses baca lock deploy dan systemd pengguna yang aktif setelah logout. Jalankan dari root repositori. Periksa simulasi sebelum mengaktifkan timer.

```bash
python3 ops/vps/test_web_retention.py
python3 ops/vps/web_retention.py
install -d -m 700 ~/.local/lib/bc-web-retention ~/.config/systemd/user
install -m 600 ops/vps/web_retention.py ~/.local/lib/bc-web-retention/retention.py
install -m 600 ops/vps/bc-web-retention.{service,timer} ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now bc-web-retention.timer
systemctl --user list-timers bc-web-retention.timer
journalctl --user -u bc-web-retention.service -n 30
```

Proses berjalan setiap jam. Proses melewati deployment aktif. Periksa log bila ruang kosong di bawah 12 GB. Jika jumlah rilis dalam 72 jam terus meningkat, tambah kapasitas disk sebelum ruang mencapai ambang deployment. Untuk menonaktifkan jadwal, jalankan `systemctl --user disable --now bc-web-retention.timer`.
