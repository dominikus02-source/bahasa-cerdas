/* PT Bahasa Cerdas Indonesia: web induk */
// TODO: SITE_URL masih sementara. Bila berubah, ganti juga canonical, og:url, og:image, twitter:image, dan JSON-LD di index.html.
var SITE_URL = "https://www.bahasacerdas.com/company-profile";
var PLATFORM_URL = "/";
var PUBLIKASI_URL = "https://publikasi.bahasacerdas.com";

(function () {
  var doc = document.documentElement;
  doc.classList.add("js");

  // Exit links
  var map = { platform: PLATFORM_URL, publikasi: PUBLIKASI_URL };
  document.querySelectorAll("[data-link]").forEach(function (a) {
    var url = map[a.getAttribute("data-link")];
    if (url) a.setAttribute("href", url);
  });
  var canon = document.querySelector('link[rel="canonical"]');
  if (canon) canon.setAttribute("href", SITE_URL);

  // Mobile menu
  var btn = document.querySelector(".menu-btn");
  var menu = document.getElementById("menu-seluler");
  if (btn && menu) {
    var setOpen = function (open) {
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      menu.hidden = !open;
      btn.querySelector("span:last-child").textContent = open ? "Tutup" : "Menu";
    };
    btn.addEventListener("click", function () { setOpen(menu.hidden); });
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) setOpen(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !menu.hidden) { setOpen(false); btn.focus(); }
    });
    window.matchMedia("(min-width:1180px)").addEventListener("change", function (m) { if (m.matches) setOpen(false); });
  }

  // Subtle reveal on scroll (off for reduced motion)
  var els = document.querySelectorAll(".reveal");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("IntersectionObserver" in window)) {
    els.forEach(function (el) { el.classList.add("is-in"); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  els.forEach(function (el) { io.observe(el); });
})();
