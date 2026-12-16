import type { Blok, BagianPanduan } from "@/lib/rekan/panduan-isi";

function IsiBlok({ blok }: { blok: Blok }) {
  switch (blok.jenis) {
    case "teks":
      return <p>{blok.isi}</p>;
    case "kutipan":
      return <blockquote className="rp-kutipan">{blok.isi}</blockquote>;
    case "catatan":
      return <p className="rp-catatan">{blok.isi}</p>;
    case "daftar":
      return (
        <ul className="rp-daftar">
          {blok.butir.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      );
    case "langkah":
      return (
        <ol className="rp-langkah">
          {blok.butir.map((b, i) => (
            <li key={b.judul}>
              <span className="rp-nomor" aria-hidden="true">{i + 1}</span>
              <div>
                <b>{b.judul}</b>
                {b.isi ? <p>{b.isi}</p> : null}
              </div>
            </li>
          ))}
        </ol>
      );
    case "tautan":
      return (
        <div className="rp-tautan">
          {blok.butir.map((b) => (
            <a
              key={b.href}
              className={b.unduh ? "ui-btn ui-btn--primary" : "ui-btn ui-btn--secondary"}
              href={b.unduh ? `${b.href}?unduh=1` : b.href}
            >
              {b.label}
            </a>
          ))}
        </div>
      );
    case "tabel":
      return (
        <div className="rp-tabel" role="region" aria-label={blok.kolom.join(", ")}>
          <table>
            <thead>
              <tr>
                {blok.kolom.map((k) => (
                  <th key={k} scope="col">{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {blok.baris.map((baris) => (
                <tr key={baris.join("|")}>
                  {baris.map((sel, i) =>
                    i === 0 ? (
                      <th key={i} scope="row">{sel}</th>
                    ) : (
                      <td key={i}>{sel}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function PanduanRekan({
  bagian,
  meta,
}: {
  bagian: BagianPanduan[];
  meta: { judul: string; subjudul: string; sumber: string; status: string };
}) {
  return (
    <main id="main-content" className="rk rp">
      {/* eslint-disable-next-line @next/next/no-css-tags -- berkas yang sama dipakai pratinjau lokal */}
            <link rel="stylesheet" href="/rekan/portal.css" />
      {/* eslint-disable-next-line @next/next/no-css-tags -- berkas yang sama dipakai pratinjau lokal */}
            <link rel="stylesheet" href="/rekan/panduan.css" />
      <div className="rk-wrap">
        <header className="rp-kepala">
          <a className="rp-kembali" href="/rekan">← Rak Rekan</a>
          <p className="ui-eyebrow">BahasaCerdas · Internal rekan</p>
          <h1>{meta.judul}</h1>
          <p>{meta.subjudul}</p>
          <p className="rp-catatan">{meta.status}</p>
        </header>

        <details className="rp-nav-kotak">
          <summary>Daftar bagian</summary>
          <nav className="rp-nav" aria-label="Daftar bagian">
            {bagian.map((b) => (
              <a key={b.id} href={`#${b.id}`}>{b.judul}</a>
            ))}
          </nav>
        </details>
        <nav className="rp-nav rp-nav--lebar" aria-label="Daftar bagian">
          {bagian.map((b) => (
            <a key={b.id} href={`#${b.id}`}>{b.judul}</a>
          ))}
        </nav>

        <div className="rp-isi">
          {bagian.map((b) => (
            <section key={b.id} id={b.id} className="rp-bagian" aria-labelledby={`judul-${b.id}`}>
              <h2 id={`judul-${b.id}`}>{b.judul}</h2>
              {b.ringkas ? <p className="rp-ringkas">{b.ringkas}</p> : null}
              {b.blok.map((blok, i) => (
                <IsiBlok key={i} blok={blok} />
              ))}
            </section>
          ))}
          <p className="rp-sumber">{meta.sumber}</p>
          <a className="rp-atas" href="#main-content">Ke atas</a>
        </div>
      </div>
    </main>
  );
}

export function PanduanTertutup({ pesan }: { pesan: string }) {
  return (
    <main id="main-content" className="rk rp">
      {/* eslint-disable-next-line @next/next/no-css-tags -- berkas yang sama dipakai pratinjau lokal */}
            <link rel="stylesheet" href="/rekan/portal.css" />
      {/* eslint-disable-next-line @next/next/no-css-tags -- berkas yang sama dipakai pratinjau lokal */}
            <link rel="stylesheet" href="/rekan/panduan.css" />
      <div className="rk-wrap">
        <header className="rp-kepala">
          <p className="ui-eyebrow">BahasaCerdas</p>
          <h1>Panduan Rekan</h1>
        </header>
        <div className="rk-status">
          <p>{pesan}</p>
          <a className="ui-btn ui-btn--secondary" href="/rekan">Ke halaman Rekan</a>
        </div>
      </div>
    </main>
  );
}
