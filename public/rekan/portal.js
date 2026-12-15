"use strict";
(function () {
  const root = document.getElementById("rekan");
  if (!root) return;
  const pratinjau = document.body.dataset.pratinjau === "1";
  const awal = root.dataset.awal === "saji" ? "saji" : "rak";
  const q = new URLSearchParams(location.search);

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const tombol = (cls, teks) => {
    const b = el("button", cls, teks);
    b.type = "button";
    return b;
  };
  const bidang = (tag, cls) => {
    const node = document.createElement(tag);
    node.className = cls;
    return node;
  };

  const labelJenjang = { sd: "SD", smp: "SMP", sma: "SMA" };
  const labelEdisi = { umum: "Umum", kk: "Khusus (KK)" };
  const labelJenis = {
    buku_siswa: "Buku",
    ppt: "PPT",
    buku_guru: "Buku guru",
    kunci_jawaban: "Kunci jawaban",
    catatan_presenter: "Catatan presenter",
  };
  const labelVarian = (v) => (v === "full_color" ? "Full Color" : v.split("_").join(" "));

  function simpanPosisi(kode, n) {
    try { sessionStorage.setItem("rkpos:" + kode, String(n)); } catch { /* penyimpanan penuh */ }
  }
  function bacaPosisi(kode, awalPosisi) {
    try {
      const n = Number(sessionStorage.getItem("rkpos:" + kode));
      if (Number.isInteger(n) && n > 0) return n;
    } catch { /* abaikan */ }
    return awalPosisi;
  }

  async function api(jalur, opsi) {
    const res = await fetch(jalur, { credentials: "same-origin", ...opsi });
    const tipe = res.headers.get("content-type") || "";
    if (tipe.includes("image/jpeg")) return { res, jpeg: await res.blob() };
    const data = await res.json().catch(() => ({}));
    return { res, data };
  }

  function bungkus() {
    root.replaceChildren();
    const wrap = el("div", "rk-wrap");
    root.append(wrap);
    return wrap;
  }

  function kepala(wrap, judul) {
    const bar = el("div", "rk-bar");
    const kiri = el("div", "rk-judul");
    kiri.append(el("p", "ui-eyebrow", "BahasaCerdas"));
    const h = el("h1", "", judul);
    h.id = "judul-rekan";
    h.tabIndex = -1;
    kiri.append(h);
    bar.append(kiri);
    wrap.append(bar);
    return h;
  }

  async function mulai() {
    if (pratinjau) gambarPersona();
    const { res, data } = await api("/api/rekan/saya");
    if (res.status === 401) return gambarMasuk();
    if (!res.ok) return gambarPesan(data.pesan || "Layanan rekan belum siap.");
    if (awal === "saji" && q.get("kode")) return gambarSaji(data, q.get("kode"), Number(q.get("posisi")) || null, q.get("mode") === "kerja" ? "kerja" : "klien");
    if (!data.admin && data.status !== "aktif") return gambarGerbang(data);
    return gambarRak(data);
  }

  function gambarPersona() {
    const bar = el("div", "rk-persona rk-wrap");
    bar.append(el("p", "rk-banner", document.body.dataset.sumber === "asli" ? "Pratinjau lokal dengan master asli. Login disimulasikan." : "Pratinjau lokal. Berkas uji, bukan master penerbit."));
    for (const [id, label] of [["tamu", "Tamu"], ["menunggu", "Menunggu"], ["aktif", "Aktif"], ["dicabut", "Dicabut"], ["admin", "Admin"]]) {
      const b = tombol("ui-btn ui-btn--secondary ui-btn--sm", label);
      b.addEventListener("click", async () => {
        await fetch("/pratinjau/masuk", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ persona: id }) });
        if (location.pathname === "/rekan" || location.pathname === "/rekan/") location.reload();
        else location.href = "/rekan";
      });
      bar.append(b);
    }
    document.body.prepend(bar);
  }

  function gambarMasuk() {
    const wrap = bungkus();
    kepala(wrap, "Rak Rekan");
    const kotak = el("div", "rk-status");
    kotak.append(el("p", "", "Masuk dengan akun BahasaCerdas. Rak utuh terbuka setelah admin menyetujui."));
    const a = el("a", "ui-btn ui-btn--primary", "Masuk");
    a.href = "/login?next=/rekan";
    kotak.append(a);
    wrap.append(kotak);
  }

  function gambarPesan(teks) {
    const wrap = bungkus();
    kepala(wrap, "Rak Rekan");
    wrap.append(el("p", "rk-status", teks));
  }

  function gambarGerbang(data) {
    const wrap = bungkus();
    kepala(wrap, "Rak Rekan");
    const kotak = el("div", "rk-status");
    if (data.status === "menunggu") {
      kotak.append(el("p", "", "Pengajuan menunggu persetujuan admin."));
      wrap.append(kotak);
      return;
    }
    if (data.status === "dicabut") {
      kotak.append(el("p", "", "Akses rekan dicabut. Hubungi admin penerbit."));
      wrap.append(kotak);
      return;
    }
    kotak.append(el("p", "", "Ajukan akses rekan. Admin penerbit yang menyetujui."));
    const form = bidang("form", "rk-saring");
    const nama = bidang("input", "ui-input");
    nama.name = "nama";
    nama.required = true;
    nama.maxLength = 120;
    nama.placeholder = "Nama";
    nama.setAttribute("aria-label", "Nama");
    const sekolah = bidang("input", "ui-input");
    sekolah.name = "sekolah";
    sekolah.maxLength = 160;
    sekolah.placeholder = "Sekolah";
    sekolah.setAttribute("aria-label", "Sekolah");
    const kirim = tombol("ui-btn ui-btn--primary", "Ajukan");
    kirim.type = "submit";
    form.append(nama, sekolah, kirim);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const { res, data: jawab } = await api("/api/rekan/ajukan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nama: nama.value, sekolah: sekolah.value }),
      });
      kotak.append(el("p", "", res.ok ? "Pengajuan terkirim. Status: menunggu." : (jawab.pesan || "Pengajuan gagal.")));
    });
    kotak.append(form);
    wrap.append(kotak);
  }

  async function gambarRak(saya) {
    const wrap = bungkus();
    const h = kepala(wrap, "Rak Rekan");
    wrap.append(el("p", "", "Buku siswa dan PPT untuk rekan yang disetujui. Varian bawaan: Full Color."));
    const form = bidang("form", "rk-saring");
    const cari = bidang("input", "ui-input");
    cari.name = "q";
    cari.placeholder = "Cari judul";
    cari.setAttribute("aria-label", "Cari judul");
    const jenjang = pilih("Jenjang", [["", "Semua jenjang"], ["sd", "SD"], ["smp", "SMP"], ["sma", "SMA"]]);
    const kelas = pilih("Kelas", [["", "Semua kelas"], ...Array.from({ length: 12 }, (_, i) => [String(i + 1), "Kelas " + (i + 1)])]);
    const edisi = pilih("Edisi", [["", "Semua edisi"], ["umum", "Umum"], ["kk", "Khusus (KK)"]]);
    const varian = pilih("Varian", [["full_color", "Full Color"], ["semua", "Semua varian"]]);
    const bab = bidang("input", "ui-input");
    bab.name = "bab";
    bab.inputMode = "numeric";
    bab.placeholder = "Bab";
    bab.setAttribute("aria-label", "Bab");
    const go = tombol("ui-btn ui-btn--secondary", "Cari");
    go.type = "submit";
    form.append(cari, jenjang, kelas, edisi, varian, bab, go);
    const daftar = el("div", "rk-grid");
    wrap.append(form, daftar);
    form.addEventListener("submit", (e) => { e.preventDefault(); muat(); });

    async function muat() {
      const params = new URLSearchParams();
      if (cari.value.trim()) params.set("q", cari.value.trim());
      for (const [kunci, node] of [["jenjang", jenjang], ["kelas", kelas], ["edisi", edisi], ["varian", varian]]) {
        if (node.value) params.set(kunci, node.value);
      }
      if (/^[1-9]\d?$/.test(bab.value)) params.set("bab", bab.value);
      params.set("mode", "kerja");
      const { res, data } = await api("/api/rekan/rak?" + params);
      daftar.replaceChildren();
      if (!res.ok) {
        daftar.append(el("p", "", data.pesan || "Rak tidak dapat dibuka."));
        return;
      }
      const grup = kelompok(data.butir || []);
      if (!grup.length) {
        daftar.append(el("p", "rk-kosong", "Tidak ada judul untuk saringan ini."));
        return;
      }
      for (const item of grup) daftar.append(kartu(item));
    }

    if (saya.admin) await gambarAdmin(wrap);
    await muat();
    h.focus();
  }

  function pilih(label, opsi) {
    const node = bidang("select", "ui-select");
    node.setAttribute("aria-label", label);
    for (const [nilai, teks] of opsi) {
      const o = el("option", "", teks);
      o.value = nilai;
      node.append(o);
    }
    return node;
  }

  function kelompok(butir) {
    const peta = new Map();
    for (const item of butir) {
      const kunci = [item.judul, item.kelas, item.edisi, item.varian].join("|");
      if (!peta.has(kunci)) peta.set(kunci, []);
      peta.get(kunci).push(item);
    }
    return [...peta.values()];
  }

  function kartu(grup) {
    const utama = grup.find((g) => g.jenis === "buku_siswa") || grup[0];
    const kartuNode = el("article", "ui-card ui-card--pad rk-kartu");
    kartuNode.append(el("h2", "", utama.judul + " Kelas " + utama.kelas));
    const meta = el("div", "rk-meta");
    meta.append(el("span", "ui-badge ui-badge--accent", labelJenjang[utama.jenjang] || utama.jenjang));
    meta.append(el("span", "ui-badge ui-badge--neutral", labelEdisi[utama.edisi] || utama.edisi));
    meta.append(el("span", "ui-badge ui-badge--violet", labelVarian(utama.varian)));
    kartuNode.append(meta);
    const aksi = el("div", "rk-aksi");
    const buku = grup.find((g) => g.jenis === "buku_siswa");
    const ppts = grup.filter((g) => g.jenis === "ppt");
    if (buku) aksi.append(buka("Buka Buku", buku, "kerja"));
    if (ppts.length === 1) aksi.append(buka("Buka PPT", ppts[0], "kerja"));
    if (ppts.length > 1) {
      const pilihBab = bidang("select", "ui-select");
      pilihBab.setAttribute("aria-label", "Bab PPT");
      for (const ppt of ppts) {
        const o = el("option", "", "Bab " + (ppt.bab || "-") + (ppt.judulBab ? " · " + ppt.judulBab : ""));
        o.value = ppt.kode;
        pilihBab.append(o);
      }
      const b = tombol("ui-btn ui-btn--secondary", "Buka PPT");
      b.addEventListener("click", () => {
        const ppt = ppts.find((p) => p.kode === pilihBab.value) || ppts[0];
        location.href = tautan(ppt, "kerja", null);
      });
      aksi.append(pilihBab, b);
    }
    if (buku) aksi.append(buka("Mode Presentasi", buku, "klien"));
    for (const ekstra of grup.filter((g) => g.jenis !== "buku_siswa" && g.jenis !== "ppt")) {
      aksi.append(buka((labelJenis[ekstra.jenis] || ekstra.jenis) + (ekstra.bab ? " Bab " + ekstra.bab : ""), ekstra, "kerja"));
    }
    const status = el("p", "", grup.map((g) => (labelJenis[g.jenis] || g.jenis) + ": " + teksStatus(g.status)).join(" · "));
    kartuNode.append(aksi, status);
    return kartuNode;
  }

  function teksStatus(status) {
    if (status === "siap") return "Siap";
    if (status === "hilang") return "Belum ada";
    if (status === "menunggu") return "Menunggu berkas";
    return "Tidak dipakai";
  }

  function buka(teks, aset, mode) {
    const b = tombol(mode === "klien" ? "ui-btn ui-btn--primary" : "ui-btn ui-btn--secondary", teks);
    b.addEventListener("click", () => { location.href = tautan(aset, mode, null); });
    return b;
  }

  function tautan(aset, mode, posisi) {
    return "/rekan/saji?kode=" + encodeURIComponent(aset.kode) + "&jenis=" + encodeURIComponent(aset.jenis) + "&mode=" + mode + (posisi ? "&posisi=" + posisi : "");
  }

  async function gambarAdmin(wrap) {
    const { res, data } = await api("/api/rekan/admin/agen");
    if (!res.ok) return;
    const panel = el("section", "rk-panel");
    panel.append(el("h2", "", "Kelola rekan"));
    panel.append(el("p", "", "Setujui, cabut, atau beri izin buku guru, kunci jawaban, dan catatan presenter."));
    for (const agen of data.agen || []) {
      const baris = el("div", "rk-agen");
      baris.append(el("h3", "", agen.nama));
      baris.append(el("p", "", [agen.sekolah, agen.email, agen.status].filter(Boolean).join(" · ")));
      const aksi = el("div", "rk-aksi");
      const setujui = tombol("ui-btn ui-btn--secondary ui-btn--sm", "Setujui");
      const cabut = tombol("ui-btn ui-btn--ghost ui-btn--sm", "Cabut");
      setujui.addEventListener("click", () => ubahStatus(agen.userId, "aktif"));
      cabut.addEventListener("click", () => ubahStatus(agen.userId, "dicabut"));
      aksi.append(setujui, cabut);
      for (const [izin, label] of [["buku_guru", "Buku guru"], ["kunci_jawaban", "Kunci jawaban"], ["catatan_presenter", "Catatan presenter"]]) {
        const lab = el("label", "ui-label");
        const cek = bidang("input", "");
        cek.type = "checkbox";
        cek.checked = (agen.izin || []).includes(izin);
        cek.addEventListener("change", () => ubahIzin(agen.userId, izin, cek.checked));
        lab.append(cek, document.createTextNode(" " + label));
        aksi.append(lab);
      }
      baris.append(aksi);
      panel.append(baris);
    }
    wrap.append(panel);
  }

  async function ubahStatus(userId, status) {
    await api("/api/rekan/admin/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, status }) });
    location.reload();
  }
  async function ubahIzin(userId, izin, aktif) {
    await api("/api/rekan/admin/izin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, izin, aktif }) });
  }

  async function gambarSaji(saya, kode, posisiAwal, mode) {
    const wrap = bungkus();
    const layar = el("section", "rk-layar");
    layar.id = "layar";
    const bar = el("div", "rk-bar");
    const kembali = el("a", "ui-btn ui-btn--ghost", "Kembali ke Rak");
    kembali.href = "/rekan";
    const penuh = tombol("ui-btn ui-btn--secondary", "Layar penuh");
    penuh.setAttribute("aria-pressed", "false");
    bar.append(kembali, penuh);
    const info = el("div", "");
    const judul = el("h1", "");
    judul.id = "judul-rekan";
    judul.tabIndex = -1;
    const sub = el("p", "");
    info.append(judul, sub);
    const lembar = el("div", "rk-lembar");
    const pesan = el("p", "");
    pesan.setAttribute("role", "status");
    const gambar = bidang("img", "");
    gambar.alt = "";
    gambar.hidden = true;
    lembar.append(gambar, pesan);
    const nav = el("div", "rk-nav");
    const prev = tombol("ui-btn ui-btn--secondary", "Sebelumnya");
    const posisiTeks = el("p", "rk-posisi", "");
    posisiTeks.setAttribute("aria-live", "polite");
    const next = tombol("ui-btn ui-btn--secondary", "Lanjut");
    const lompat = el("div", "rk-lompat");
    const angka = bidang("input", "ui-input");
    angka.inputMode = "numeric";
    angka.setAttribute("aria-label", "Nomor posisi");
    const pergi = tombol("ui-btn ui-btn--ghost", "Pindah");
    const ganti = tombol("ui-btn ui-btn--primary", "Ke PPT");
    lompat.append(angka, pergi, ganti);
    nav.append(prev, posisiTeks, next);
    layar.append(bar, info, lembar, nav, lompat);
    wrap.append(layar);
    if (saya.admin && mode === "kerja") wrap.append(el("p", "", "Mode kerja. Izin admin tetap lewat rak, tidak di layar presentasi."));

    let meta = null;
    let posisi = posisiAwal || 1;
    let urlGambar = "";
    let dek = [];

    async function muatDek() {
      if (!meta || meta.jenis !== "buku_siswa") return;
      const p = new URLSearchParams({ jenjang: meta.jenjang, kelas: String(meta.kelas), edisi: meta.edisi, varian: meta.varian, mode });
      const { res, data } = await api("/api/rekan/rak?" + p);
      if (!res.ok) return;
      dek = (data.butir || []).filter((b) => b.jenis === "ppt" && b.pasangan === meta.kode).sort((a, b) => (a.bab || 0) - (b.bab || 0));
    }

    function dekUntuk(n) {
      let pilihan = null;
      for (const d of dek) {
        if (d.halamanBab && d.halamanBab <= n && (!pilihan || d.halamanBab > pilihan.halamanBab)) pilihan = d;
      }
      if (pilihan) return pilihan;
      let ingat = "";
      try { ingat = sessionStorage.getItem("rkppt:" + meta.kode) || ""; } catch { /* abaikan */ }
      return dek.find((d) => d.kode === ingat) || dek[0] || (meta.pasangan ? { kode: meta.pasangan, bab: null } : null);
    }

    function jenisTeks() {
      if (!meta) return "Halaman";
      // Kunci dan catatan dengan nomor bab berasal dari slide PPT.
      return meta.jenis === "ppt" || (meta.bab && (meta.jenis === "kunci_jawaban" || meta.jenis === "catatan_presenter")) ? "Slide" : "Halaman";
    }

    async function muatMeta(kodeBaru) {
      const { res, data } = await api("/api/rekan/aset/" + encodeURIComponent(kodeBaru) + "?mode=" + mode);
      if (!res.ok) {
        judul.textContent = "Materi";
        gambar.hidden = true;
        pesan.hidden = false;
        pesan.textContent = data.pesan || "Materi tidak dapat dibuka.";
        prev.disabled = true;
        next.disabled = true;
        ganti.disabled = true;
        return null;
      }
      return data;
    }

    async function tampil(n, gantiUrl) {
      if (!meta) return;
      const jumlah = meta.jumlah || 1;
      posisi = Math.min(Math.max(1, n), jumlah);
      simpanPosisi(meta.kode, posisi);
      judul.textContent = meta.judul + " Kelas " + meta.kelas;
      const bab = meta.bab ? "Bab " + meta.bab + (meta.judulBab ? " · " + meta.judulBab : "") : "Seluruh buku";
      sub.textContent = [labelJenjang[meta.jenjang], labelEdisi[meta.edisi], labelVarian(meta.varian), bab, labelJenis[meta.jenis]].filter(Boolean).join(" · ");
      if (meta.jenis === "ppt") {
        ganti.textContent = "Ke buku";
        ganti.disabled = !meta.pasangan;
      } else {
        const d = dekUntuk(posisi);
        ganti.textContent = d && d.bab ? "Ke PPT Bab " + d.bab : "Ke PPT";
        ganti.disabled = !d;
      }
      posisiTeks.textContent = jenisTeks() + " " + posisi + " dari " + (meta.jumlah || "–");
      angka.value = String(posisi);
      prev.disabled = posisi <= 1;
      next.disabled = !meta.jumlah || posisi >= meta.jumlah;
      if (gantiUrl) history.replaceState(null, "", tautan(meta, mode, posisi));
      if (meta.status !== "siap") {
        gambar.hidden = true;
        pesan.hidden = false;
        pesan.textContent = teksStatus(meta.status) + ". Edisi lain tidak dibuka sebagai pengganti.";
        return;
      }
      const { res, jpeg, data } = await api("/api/rekan/aset/" + encodeURIComponent(meta.kode) + "/halaman/" + posisi + "?mode=" + mode);
      if (jpeg) {
        if (urlGambar) URL.revokeObjectURL(urlGambar);
        urlGambar = URL.createObjectURL(jpeg);
        gambar.src = urlGambar;
        gambar.alt = jenisTeks() + " " + posisi + " " + meta.judul;
        gambar.hidden = false;
        pesan.hidden = true;
        pesan.textContent = "";
      } else {
        gambar.hidden = true;
        pesan.hidden = false;
        pesan.textContent = (data && data.pesan) || (res.status + "");
      }
    }

    meta = await muatMeta(kode);
    if (meta) {
      await muatDek();
      const mulaiDi = posisiAwal || bacaPosisi(meta.kode, 1);
      await tampil(mulaiDi, false);
      judul.focus();
    }

    prev.addEventListener("click", () => tampil(posisi - 1, true));
    next.addEventListener("click", () => tampil(posisi + 1, true));
    pergi.addEventListener("click", () => tampil(Number(angka.value), true));
    angka.addEventListener("keydown", (e) => { if (e.key === "Enter") tampil(Number(angka.value), true); });
    ganti.addEventListener("click", async () => {
      if (!meta) return;
      simpanPosisi(meta.kode, posisi);
      let tujuan = null;
      let n = 1;
      if (meta.jenis === "ppt") {
        if (!meta.pasangan) return;
        tujuan = meta.pasangan;
        let dari = "";
        try { dari = sessionStorage.getItem("rkppt:" + tujuan) || ""; } catch { /* abaikan */ }
        // Datang dari buku ini: kembali ke halaman terakhir. Selain itu: awal bab di buku.
        n = dari === meta.kode ? bacaPosisi(tujuan, meta.halamanBab || 1) : (meta.halamanBab || bacaPosisi(tujuan, 1));
      } else {
        const d = dekUntuk(posisi);
        if (!d) return;
        tujuan = d.kode;
        n = bacaPosisi(tujuan, 1);
      }
      try { sessionStorage.setItem("rkppt:" + (meta.jenis === "ppt" ? tujuan : meta.kode), meta.jenis === "ppt" ? meta.kode : tujuan); } catch { /* abaikan */ }
      location.href = "/rekan/saji?kode=" + encodeURIComponent(tujuan) + "&mode=" + mode + "&posisi=" + n;
    });
    penuh.addEventListener("click", async () => {
      if (!document.fullscreenElement) {
        await layar.requestFullscreen().catch(() => {});
      } else {
        await document.exitFullscreen();
      }
    });
    document.addEventListener("fullscreenchange", () => {
      const nyala = document.fullscreenElement === layar;
      penuh.textContent = nyala ? "Keluar layar penuh" : "Layar penuh";
      penuh.setAttribute("aria-pressed", String(nyala));
    });
    window.addEventListener("keydown", (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target === angka) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); tampil(posisi - 1, true); }
      if (e.key === "ArrowRight") { e.preventDefault(); tampil(posisi + 1, true); }
    });
    let sentuh = 0;
    lembar.addEventListener("touchstart", (e) => { sentuh = e.changedTouches[0].clientX; }, { passive: true });
    lembar.addEventListener("touchend", (e) => {
      const dx = e.changedTouches[0].clientX - sentuh;
      if (Math.abs(dx) < 40) return;
      tampil(posisi + (dx < 0 ? 1 : -1), true);
    }, { passive: true });
  }

  mulai();
})();
