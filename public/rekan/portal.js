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
    const navPanduan = el("div", "rk-aksi");
    const tautanPanduan = el("a", "ui-btn ui-btn--secondary", "Panduan Rekan");
    tautanPanduan.href = "/rekan/panduan";
    navPanduan.append(tautanPanduan);
    wrap.append(navPanduan);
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

  // Penampil buku gaya flipbook: dua halaman di layar lebar (sampul sendiri), satu halaman di ponsel.
  // Gambar diambil lewat API berizin satu per satu, hanya halaman di sekitar posisi.
  function buatFlip(lembar, opsi) {
    const jumlah = opsi.jumlah;
    const kurangGerak = window.matchMedia("(prefers-reduced-motion: reduce)");
    const lebar = window.matchMedia("(min-width: 900px)");
    const buku = el("div", "rk-buku");
    buku.setAttribute("role", "group");
    buku.setAttribute("aria-roledescription", "buku");
    const kiri = halamanKosong("rk-hal rk-hal--kiri");
    const kanan = halamanKosong("rk-hal rk-hal--kanan");
    buku.append(kiri.node, kanan.node);
    lembar.prepend(buku);
    const cache = new Map();
    let sekarang = null;
    let sibuk = null;
    let rasio = 0.704;
    let seret = null;

    function halamanKosong(cls) {
      const node = el("div", cls);
      const img = bidang("img", "");
      img.alt = "";
      img.draggable = false;
      img.decoding = "async";
      node.append(img);
      return { node, img };
    }

    function muat(n) {
      if (!n || n < 1 || n > jumlah) return Promise.resolve(null);
      if (!cache.has(n)) cache.set(n, opsi.ambil(n).catch(() => null));
      return cache.get(n);
    }

    function buang(pusat) {
      for (const [n, janji] of cache) {
        if (Math.abs(n - pusat) <= 8) continue;
        cache.delete(n);
        janji.then((u) => { if (u) setTimeout(() => URL.revokeObjectURL(u), 2000); });
      }
    }

    function ganda() { return lebar.matches; }

    function bentang(p) {
      if (!ganda()) return { kiri: null, kanan: p };
      if (p <= 1) return { kiri: null, kanan: 1 };
      const a = p % 2 === 0 ? p : p - 1;
      return { kiri: a, kanan: a + 1 <= jumlah ? a + 1 : null };
    }

    function halamanDi(b) { return [b.kiri, b.kanan].filter(Boolean); }

    async function isi(h, n) {
      h.node.dataset.n = n ? String(n) : "";
      h.node.classList.toggle("rk-hal--kosong", !n);
      if (!n) { h.img.removeAttribute("src"); h.img.alt = ""; return; }
      const u = await muat(n);
      if (h.node.dataset.n !== String(n)) return;
      if (u) {
        h.img.src = u;
        h.img.alt = "Halaman " + n;
        if (h.img.decode) await h.img.decode().catch(() => {});
        if (h.img.naturalWidth && n === 1) { rasio = h.img.naturalWidth / h.img.naturalHeight; ukur(); }
      } else {
        h.img.removeAttribute("src");
        h.img.alt = "Halaman " + n + " gagal dimuat";
      }
    }

    function ukur() {
      const gaya = getComputedStyle(lembar);
      const w = lembar.clientWidth - parseFloat(gaya.paddingLeft) - parseFloat(gaya.paddingRight);
      const penuh = document.fullscreenElement && document.fullscreenElement.contains(lembar);
      const h = penuh ? window.innerHeight - 190 : Math.min(window.innerHeight * 0.72, 920);
      const kolom = ganda() ? 2 : 1;
      let hw = Math.min(w / kolom, h * rasio);
      hw = Math.max(120, Math.floor(hw));
      buku.style.setProperty("--hw", hw + "px");
      buku.style.setProperty("--hh", Math.floor(hw / rasio) + "px");
      buku.classList.toggle("rk-buku--ganda", ganda());
    }

    function prefetch(b) {
      const a = Math.min(...halamanDi(b));
      const z = Math.max(...halamanDi(b));
      for (let n = a - 2; n <= z + 3; n += 1) muat(n);
      buang(a);
    }

    async function pasang(b) {
      await Promise.all([isi(kiri, b.kiri), isi(kanan, b.kanan)]);
      sekarang = b;
      prefetch(b);
    }

    function daun(depan, belakang, sisi) {
      const d = el("div", "rk-daun rk-daun--" + sisi);
      const muka = el("div", "rk-daun-muka");
      const balik = el("div", "rk-daun-balik");
      for (const [wadah, n] of [[muka, depan], [balik, belakang]]) {
        const img = bidang("img", "");
        img.alt = "";
        img.draggable = false;
        wadah.append(img, el("span", "rk-daun-bayang"));
        if (n) muat(n).then((u) => { if (u) img.src = u; });
        else wadah.classList.add("rk-daun-polos");
      }
      d.append(muka, balik);
      buku.append(d);
      return d;
    }

    // Menyiapkan lembar yang dibalik. maju: sudut 0 -> -180 (poros kiri); mundur: 0 -> 180 (poros kanan).
    async function siapkan(lama, baru, arah) {
      await Promise.all(halamanDi(baru).map(muat));
      let d;
      if (ganda()) {
        if (arah > 0) {
          d = daun(lama.kanan, baru.kiri, "kanan");
          await isi(kanan, baru.kanan);
        } else {
          d = daun(lama.kiri, baru.kanan, "kiri");
          await isi(kiri, baru.kiri);
        }
      } else if (arah > 0) {
        d = daun(lama.kanan, null, "kanan");
        await isi(kanan, baru.kanan);
      } else {
        d = daun(baru.kanan, null, "kanan");
        d.dataset.masuk = "1";
      }
      return d;
    }

    function sudutAwal(d, arah) { return d.dataset.masuk ? -180 : 0; }
    function sudutAkhir(d, arah) { return d.dataset.masuk ? 0 : (arah > 0 ? -180 : 180); }

    function putar(d, dari, ke, ms) {
      d.style.setProperty("--sudut", ke + "deg");
      const anim = d.animate(
        [{ transform: "rotateY(" + dari + "deg)" }, { transform: "rotateY(" + ke + "deg)" }],
        { duration: ms, easing: "cubic-bezier(.3,.7,.25,1)", fill: "forwards" },
      );
      return anim.finished.catch(() => {});
    }

    async function tutup(d, baru) {
      await Promise.all([isi(kiri, baru.kiri), isi(kanan, baru.kanan)]);
      d.remove();
      sekarang = baru;
      prefetch(baru);
    }

    async function ke(p, arah) {
      if (sibuk) await sibuk;
      ukur();
      const baru = bentang(p);
      const lama = sekarang;
      const sama = lama && lama.kiri === baru.kiri && lama.kanan === baru.kanan;
      if (sama) return;
      const tugas = (async () => {
        if (!lama || !arah) {
          buku.classList.add("rk-buku--pudar");
          await pasang(baru);
          requestAnimationFrame(() => buku.classList.remove("rk-buku--pudar"));
          return;
        }
        if (kurangGerak.matches) {
          buku.classList.add("rk-buku--geser-" + (arah > 0 ? "maju" : "mundur"));
          await pasang(baru);
          setTimeout(() => buku.classList.remove("rk-buku--geser-maju", "rk-buku--geser-mundur"), 220);
          return;
        }
        const d = await siapkan(lama, baru, arah);
        await putar(d, sudutAwal(d, arah), sudutAkhir(d, arah), 620);
        await tutup(d, baru);
      })();
      sibuk = tugas;
      await tugas;
      if (sibuk === tugas) sibuk = null;
    }

    // Seret dengan jari atau tetikus; klik di sisi kanan/kiri juga membalik.
    buku.addEventListener("pointerdown", (e) => {
      if (sibuk || e.button > 0) return;
      seret = { x: e.clientX, y: e.clientY, id: e.pointerId, arah: 0, d: null, baru: null, sudut: 0, mulai: false };
    });
    buku.addEventListener("pointermove", async (e) => {
      if (!seret || e.pointerId !== seret.id) return;
      const dx = e.clientX - seret.x;
      if (!seret.mulai) {
        if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(e.clientY - seret.y)) return;
        seret.mulai = true;
        try { buku.setPointerCapture(e.pointerId); } catch { /* abaikan */ }
        const arah = dx < 0 ? 1 : -1;
        const target = opsi.tujuan(arah);
        if (!target || kurangGerak.matches) { seret.batal = true; seret.arah = arah; seret.target = target; return; }
        seret.arah = arah;
        seret.target = target;
        seret.baru = bentang(target);
        const s = seret;
        s.siap = siapkan(sekarang, s.baru, arah).then((d) => { s.d = d; s.awal = sudutAwal(d, arah); s.akhir = sudutAkhir(d, arah); });
      }
      if (!seret.d) return;
      const w = buku.getBoundingClientRect().width / (ganda() ? 2 : 1);
      const t = Math.min(1, Math.abs(dx) / w);
      seret.sudut = seret.awal + (seret.akhir - seret.awal) * t;
      seret.d.style.transform = "rotateY(" + seret.sudut + "deg)";
    });
    async function lepas(e) {
      if (!seret || e.pointerId !== seret.id) return;
      const s = seret;
      seret = null;
      if (!s.mulai) {
        const r = buku.getBoundingClientRect();
        const arah = e.clientX - r.left > r.width / 2 ? 1 : -1;
        opsi.minta(arah);
        return;
      }
      if (s.batal) { if (s.target) opsi.minta(s.arah); return; }
      const tugas = (async () => {
        await s.siap;
        const jauh = Math.abs(s.sudut - s.awal) > 45;
        if (jauh) {
          await putar(s.d, s.sudut, s.akhir, 320);
          await tutup(s.d, s.baru);
          opsi.selesai(s.target);
        } else {
          await putar(s.d, s.sudut, s.awal, 240);
          s.d.remove();
          await pasang(sekarang);
        }
      })();
      sibuk = tugas;
      await tugas;
      if (sibuk === tugas) sibuk = null;
    }
    buku.addEventListener("pointerup", lepas);
    buku.addEventListener("pointercancel", lepas);
    buku.addEventListener("contextmenu", (e) => e.preventDefault());

    const ulang = () => { if (!sekarang) return; const p = opsi.posisi(); sekarang = null; ke(p, 0); };
    lebar.addEventListener("change", ulang);
    window.addEventListener("resize", () => ukur());
    document.addEventListener("fullscreenchange", () => ukur());

    return { ke, bentang, ganda, halamanDi };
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
    pesan.hidden = true;
    const gambar = bidang("img", "");
    gambar.alt = "";
    gambar.hidden = true;
    gambar.draggable = false;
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
    let flip = null;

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

    async function ambilHalaman(n) {
      const { jpeg } = await api("/api/rekan/aset/" + encodeURIComponent(meta.kode) + "/halaman/" + n + "?mode=" + mode);
      return jpeg ? URL.createObjectURL(jpeg) : null;
    }

    function perbaruiUi(gantiUrl) {
      const jumlah = meta.jumlah || 1;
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
      let awalH = posisi;
      let akhirH = posisi;
      if (flip) {
        const h = flip.halamanDi(flip.bentang(posisi));
        awalH = Math.min(...h);
        akhirH = Math.max(...h);
      }
      posisiTeks.textContent = jenisTeks() + " " + (akhirH > awalH ? awalH + "–" + akhirH : awalH) + " dari " + (meta.jumlah || "–");
      angka.value = String(posisi);
      prev.disabled = awalH <= 1;
      next.disabled = !meta.jumlah || akhirH >= jumlah;
      if (gantiUrl) history.replaceState(null, "", tautan(meta, mode, posisi));
    }

    function tujuanArah(arah) {
      if (!meta) return null;
      const jumlah = meta.jumlah || 1;
      let t = posisi + arah;
      if (flip) {
        const h = flip.halamanDi(flip.bentang(posisi));
        t = arah > 0 ? Math.max(...h) + 1 : Math.min(...h) - 1;
      }
      return t >= 1 && t <= jumlah ? t : null;
    }

    function belok(arah) {
      const t = tujuanArah(arah);
      if (t) tampil(t, true, arah);
    }

    async function tampil(n, gantiUrl, arah) {
      if (!meta) return;
      const jumlah = meta.jumlah || 1;
      posisi = Math.min(Math.max(1, Number(n) || 1), jumlah);
      perbaruiUi(gantiUrl);
      if (meta.status !== "siap") {
        gambar.hidden = true;
        pesan.hidden = false;
        pesan.textContent = teksStatus(meta.status) + ". Edisi lain tidak dibuka sebagai pengganti.";
        return;
      }
      if (flip) {
        await flip.ke(posisi, arah || 0);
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

    prev.addEventListener("click", () => belok(-1));
    next.addEventListener("click", () => belok(1));
    pergi.addEventListener("click", () => tampil(Number(angka.value), true, 0));
    angka.addEventListener("keydown", (e) => { if (e.key === "Enter") tampil(Number(angka.value), true, 0); });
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
      if (e.key === "ArrowLeft") { e.preventDefault(); belok(-1); }
      if (e.key === "ArrowRight") { e.preventDefault(); belok(1); }
    });
    // Muat setelah semua pendengar terpasang, supaya tombol dan panah langsung bekerja.
    meta = await muatMeta(kode);
    if (meta) {
      const modelBuku = (meta.jenis === "buku_siswa" || meta.jenis === "buku_guru") && meta.status === "siap" && meta.jumlah;
      if (modelBuku) {
        lembar.classList.add("rk-lembar--buku");
        flip = buatFlip(lembar, {
          jumlah: meta.jumlah,
          ambil: ambilHalaman,
          posisi: () => posisi,
          tujuan: tujuanArah,
          minta: belok,
          selesai: (t) => { posisi = t; perbaruiUi(true); },
        });
      }
      await muatDek();
      const mulaiDi = posisiAwal || bacaPosisi(meta.kode, 1);
      await tampil(mulaiDi, false, 0);
      judul.focus();
    }

    if (!flip) {
      let sentuh = 0;
      lembar.addEventListener("touchstart", (e) => { sentuh = e.changedTouches[0].clientX; }, { passive: true });
      lembar.addEventListener("touchend", (e) => {
        const dx = e.changedTouches[0].clientX - sentuh;
        if (Math.abs(dx) < 40) return;
        belok(dx < 0 ? 1 : -1);
      }, { passive: true });
    }
  }

  mulai();
})();
