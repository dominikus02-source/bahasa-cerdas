/**
 * Pratinjau lokal Panduan Rekan. Bukan produksi. Login disimulasikan lewat cookie persona
 * yang sama dengan scripts/rekan-pratinjau.mjs; gerbang akses dan pembaca PDF memakai kode route.
 *
 *   REKAN_STORAGE_ROOT=/jalur/privat/berisi/panduan PORT=4178 node --import tsx scripts/rekan-panduan-pratinjau.tsx
 */
import { createServer } from "node:http";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TokoMemori } from "../lib/rekan/toko-memori.ts";
import { PanduanRekan, PanduanTertutup } from "../components/rekan/PanduanRekan.tsx";
import { bolehBukaPanduan } from "../lib/rekan/panduan-akses.ts";
import { PANDUAN, PANDUAN_META } from "../lib/rekan/panduan-isi.ts";
import { bacaPdfPanduan } from "../lib/rekan/panduan-berkas.ts";
import { layaniBerkasPanduan } from "../lib/rekan/panduan-http.ts";

const akarRepo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
type Orang = { id: string; role: string; isFounder: boolean };
const orang: Record<string, Orang> = {
  menunggu: { id: "user-menunggu", role: "GURU", isFounder: false },
  aktif: { id: "user-aktif", role: "GURU", isFounder: false },
  dicabut: { id: "user-dicabut", role: "GURU", isFounder: false },
  admin: { id: "user-admin", role: "ADMIN", isFounder: false },
};
const toko = new TokoMemori();
async function siapkan() {
  for (const k of ["menunggu", "aktif", "dicabut"]) await toko.ajukan(orang[k].id, k, null, null);
  await toko.ubahStatus(orang.aktif.id, "aktif", orang.admin.id);
  await toko.ubahStatus(orang.dicabut.id, "dicabut", orang.admin.id);
}

const publik: Record<string, string> = {
  "/rekan/portal.css": "public/rekan/portal.css",
  "/rekan/panduan.css": "public/rekan/panduan.css",
  "/rekan/portal.js": "public/rekan/portal.js",
  "/tema/tokens.css": "app/theme/tokens.css",
  "/tema/ui.css": "app/theme/ui.css",
};

function dokumen(isi: string) {
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Panduan Rekan | BahasaCerdas</title><link rel="stylesheet" href="/tema/tokens.css"><link rel="stylesheet" href="/tema/ui.css"></head><body data-pratinjau="1">${isi}</body></html>`;
}

const port = Number(process.env.PORT || 4178);
const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  if (publik[url.pathname]) {
    res.writeHead(200, { "Content-Type": url.pathname.endsWith(".js") ? "text/javascript" : "text/css" });
    res.end(readFileSync(path.join(akarRepo, publik[url.pathname])));
    return;
  }
  const cookie = (req.headers.cookie || "").split(";").map((s) => s.trim()).find((s) => s.startsWith("rekan_pratinjau="));
  const id = cookie ? decodeURIComponent(cookie.split("=")[1] || "") : "";
  const pengguna = Object.values(orang).find((o) => o.id === id) || null;
  if (url.pathname === "/pratinjau/masuk" && req.method === "POST") {
    let tubuh = "";
    for await (const b of req) tubuh += b;
    const persona = JSON.parse(tubuh || "{}").persona;
    res.writeHead(200, { "Set-Cookie": `rekan_pratinjau=${orang[persona]?.id ?? ""}; HttpOnly; Path=/`, "Content-Type": "application/json" });
    res.end("{}");
    return;
  }
  const api = url.pathname.match(/^\/api\/rekan\/panduan\/([^/]+)$/);
  if (api) {
    const jawab = await layaniBerkasPanduan(decodeURIComponent(api[1]), {
      pengguna, toko, bacaPdf: bacaPdfPanduan, unduh: url.searchParams.get("unduh") === "1",
    });
    res.writeHead(jawab.status, Object.fromEntries(jawab.headers));
    res.end(Buffer.from(await jawab.arrayBuffer()));
    return;
  }
  if (url.pathname === "/rekan/panduan") {
    if (!pengguna) {
      res.writeHead(307, { Location: "/login?next=/rekan/panduan" });
      res.end();
      return;
    }
    const agen = await toko.agen(pengguna.id);
    const akses = bolehBukaPanduan(pengguna, agen);
    const isi = akses.boleh
      ? renderToStaticMarkup(createElement(PanduanRekan, { bagian: PANDUAN, meta: PANDUAN_META }))
      : renderToStaticMarkup(createElement(PanduanTertutup, { pesan: "Panduan terbuka setelah admin menyetujui akses rekan." }));
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" });
    res.end(dokumen(isi));
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Tidak ada");
});
void siapkan().then(() => server.listen(port, "127.0.0.1", () => console.log(`pratinjau panduan http://127.0.0.1:${port}/rekan/panduan`)));
