import Link from "next/link";
import { infoTugasBuku } from "@/lib/buku/tugas-kelas";
import { cariTugasKelasBuku } from "@/lib/buku/tugas-kelas-server";
import { BuatDrafKuisBuku } from "./tugas-buku-draft";

export async function TugasBuku({ kode, actor }: { kode: string; actor: { id:string; role:string; isFounder:boolean; supabaseId:string|null } }) {
  const info=infoTugasBuku(kode);
  if(!info)return null;
  if(actor.role==="GURU" || actor.role==="ADMIN" || actor.isFounder) {
    return info.jumlahSoalPendamping ? <BuatDrafKuisBuku kode={info.kode} jumlah={info.jumlahSoalPendamping}/> :
      <section className="space-y-2 rounded-xl border border-bc-line p-4"><h2 className="font-semibold">Untuk guru: kaitkan kuis</h2><p className="text-sm">Gunakan kode {info.kode} pada pengiriman kuis yang sudah ditinjau dan diterbitkan.</p><Link href="/guru/kuis" className="font-semibold text-bc-accent-strong">Buka kuis guru</Link></section>;
  }
  if(actor.role!=="MURID")return null;
  let rows: Awaited<ReturnType<typeof cariTugasKelasBuku>>;
  try{rows=await cariTugasKelasBuku(actor,info.kode)}
  catch{return <section className="rounded-xl border border-bc-line p-4" role="status">Daftar tugas kelas belum termuat. Muat ulang halaman untuk mencoba lagi.</section>}
  return <section className="space-y-3 rounded-xl border border-bc-line p-4">
    <h2 className="font-semibold">Tugas dari guru untuk kode ini</h2>
    {!rows.length ? <p className="text-sm text-bc-text-2">Belum ada tugas aktif untuk kode ini di kelasmu. Kamu tetap dapat memakai pendamping mandiri di halaman ini.</p> :
      <><p className="text-sm text-bc-text-2">Pilih tugas sesuai kelasmu. Nilai tugas kelas mengikuti penilaian guru, bukan hasil pendamping mandiri.</p>
        <ul className="space-y-2">{rows.map(row=><li key={row.id} className="rounded-lg bg-bc-surface-2 p-3">
          <p className="font-semibold">{row.title}</p><p className="text-sm text-bc-text-2">{row.groupName}</p>
          {row.dueDate&&<p className="text-xs text-bc-text-2">Tenggat {row.dueDate.toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})} WIB</p>}
          <Link href={row.href} prefetch={false} className="inline-flex min-h-11 items-center font-semibold text-bc-accent-strong">{row.label}</Link>
        </li>)}</ul></>}
  </section>;
}
