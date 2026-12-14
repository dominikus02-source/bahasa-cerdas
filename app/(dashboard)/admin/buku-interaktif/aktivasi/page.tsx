import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { isSuperFounder } from "@/lib/auth/super-founder";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { identitasEdisiBuku } from "@/lib/buku/book-editions";
import { lingkupLaporanAktivasi } from "@/lib/buku/pilot-access";
import { ringkasanAktivasiBuku } from "@/lib/buku/pilot-report";

export const dynamic = "force-dynamic";
export const metadata = { title: "Aktivasi Buku", robots: { index: false, follow: false } };

const format = new Intl.NumberFormat("id-ID");
const kolom = [
  { key: "aktif", label: "Buku aktif" },
  { key: "siap", label: "Kode siap dipakai" },
  { key: "dibuat", label: "Total kode dibuat" },
  { key: "batal", label: "Kode batal" },
] as const;

export default async function AktivasiBukuDireksi() {
  const user = await getUser();
  const lingkup = lingkupLaporanAktivasi(user);
  if (!lingkup) notFound();
  const pilot = lingkup === "pilot";
  const rows = await ringkasanAktivasiBuku(lingkup).catch(() => null);
  const total = rows?.reduce((s, r) => ({
    aktif: s.aktif + r.aktif, siap: s.siap + r.siap,
    dibuat: s.dibuat + r.dibuat, batal: s.batal + r.batal,
  }), { aktif: 0, siap: 0, dibuat: 0, batal: 0 });
  return <main className="mx-auto max-w-4xl space-y-5 text-bc-text">
    <Link className={buttonClass({ variant: "quiet" })} href="/admin">Kembali ke Panel Admin</Link>
    <header className="space-y-2">
      <h1 className="text-2xl font-bold">Aktivasi Buku</h1>
      <p className="text-sm text-bc-text-2">{pilot
        ? "Uji coba: hanya kode dummy. Satu klaim sah dihitung sebagai satu buku aktif. Kode siap dipakai setelah batch dirilis."
        : "Ini rekap kode produksi, tanpa data uji. Klaim kode buku belum dibuka. Angka 0 berarti belum ada aktivasi yang tercatat."}</p>
      {isSuperFounder(user) && <Link href={pilot ? "/penerbitan/batch-cetak" : "/admin/buku-interaktif"} className={buttonClass({ variant: "secondary" })}>{pilot ? "Kelola batch uji" : "Batch Cetak"}</Link>}
    </header>
    {rows === null || !total ? <Card variant="surface" className="p-4"><p role="alert">Data belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.</p></Card> : <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kolom.map(({ key, label }) => <div key={key} className="rounded-xl border border-bc-line bg-bc-surface p-3 sm:p-4">
          <dt className="text-sm text-bc-text-2">{label}</dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums">{format.format(total[key])}</dd>
        </div>)}
      </dl>
      <section aria-labelledby="per-edisi" className="space-y-3">
        <h2 id="per-edisi" className="text-lg font-bold">Rincian per edisi</h2>
        {rows.length === 0 ? <p>{pilot ? "Belum ada batch uji." : "Belum ada batch produksi."}</p> : <ul className="space-y-3">
          {rows.map(row => {
            const buku = identitasEdisiBuku(row.kodeBuku);
            return <li key={row.kodeBuku} className="space-y-2 rounded-xl border border-bc-line bg-bc-surface p-4">
              <p className="break-words font-semibold">{buku ? `${buku.judul} · ${buku.edisi}` : row.kodeBuku}</p>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {kolom.map(({ key, label }) => <div key={key}>
                  <dt className="text-sm text-bc-text-2">{label}</dt>
                  <dd className="font-semibold tabular-nums">{format.format(row[key])}</dd>
                </div>)}
              </dl>
            </li>;
          })}
        </ul>}
      </section>
    </>}
  </main>;
}
