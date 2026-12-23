# Laporan QA JUMPA

**Status: NOT_RUN**

Target: 150 peserta; cakupan: staging; skenario: baseline-and-sdk-full-reconnect.

| Pemeriksaan | Status | Nilai | Ambang | Catatan |
|---|---|---:|---:|---|
| metadata | NOT_RUN | — | — | start_ms has not been observed; end_ms has not been observed; manifest.steady_start_ms has not been observed |
| loss_pct | NOT_RUN | — | <= 1 | Expected identities/hosts and steady window are required |
| jitter_ms | NOT_RUN | — | <= 30 | Expected identities/hosts and steady window are required |
| rtt_ms | NOT_RUN | — | <= 150 | Expected identities/hosts and steady window are required |
| cpu_pct | NOT_RUN | — | <= 70 | Expected identities/hosts and steady window are required |
| ram_pct | NOT_RUN | — | <= 80 | Expected identities/hosts and steady window are required |
| tx_pct | NOT_RUN | — | <= 60 | Expected identities/hosts and steady window are required |
| join | NOT_RUN | — | >= 99 | No join attempts |
| reconnect | NOT_RUN | — | >= 99 | No reconnect attempts |
| isolation | NOT_RUN | — | — | isolation has not been verified |
| admission | NOT_RUN | — | — | admission has not been verified |
| recording | NOT_RUN | — | — | recording has not been verified |
| android | NOT_RUN | — | — | android has not been verified |
| sustained_roster | NOT_RUN | — | — | sustained_roster has not been verified |
| network_reconnect | NOT_RUN | — | — | network_reconnect has not been verified |
| progression | NOT_RUN | — | — | Verified preceding staging report for 100 participants required |

p95 memakai nearest-rank atas sampel valid pada jendela steady-state; RAM memakai maksimum.
Data yang tidak tersedia tidak diubah menjadi nol. Percobaan ulang join/reconnect tetap masuk denominator.

Laporan ini memeriksa kelengkapan dan konsistensi bukti; reviewer tetap harus memverifikasi asal bukti.
