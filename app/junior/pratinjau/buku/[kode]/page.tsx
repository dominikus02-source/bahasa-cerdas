import { notFound } from "next/navigation"
import { ArrowLeft, ShieldCheck } from "lucide-react"
import { getUser } from "@/lib/supabase/server"
import { juniorPilotAllowed } from "@/lib/arena-junior/pilot"
import { juniorBookEntry, juniorBookMetadata, JUNIOR_BOOK_PREVIEW, BOOK_PREVIEW_STATE } from "@/lib/arena-junior/book-companion"
import { kontenBukuInteraktif } from "@/lib/buku/status-sd"
import { cariAktivitasSD } from "@/lib/buku/aktivitas-menengah"
import { cariPaketTkaSD } from "@/lib/buku/tka-sd"
import { MateriBukuSD } from "@/app/b/materi-sd"
import { PanduanKaryaBukuSD } from "@/app/b/karya-sd"
import { RondeGimBukuSD } from "@/app/b/gim-sd"
import { KamusTumbuhBesar } from "@/app/b/kamus-tumbuh-besar"
import { AktivitasBukuMenengah } from "@/app/b/aktivitas-menengah"
import { PilihanTkaSD } from "@/app/b/tka-sd-pilihan"
import { TkaExitBoundary, TkaIndexLink } from "@/app/b/tka-exit"
import "@/app/b/buku.css"
import styles from "../book.module.css"

export default async function JuniorBookActivity({params}:{params:Promise<{kode:string}>}){
  const user=await getUser()
  if(!juniorPilotAllowed(user)) notFound()
  const entry=juniorBookEntry((await params).kode)
  if(!entry) notFound()
  const row=juniorBookMetadata(entry), c=kontenBukuInteraktif(entry),
    a=c.status!=="siap"?cariAktivitasSD(entry.kode):undefined, t=cariPaketTkaSD(entry.kode)
  const returnHref=JUNIOR_BOOK_PREVIEW+"?jenjang=K"+entry.kelas
  const mediaHold=entry.kategori==="audio"||entry.kategori==="video"
  const content=<main className={styles.shelf}>
    <header className={styles.top}><TkaIndexLink href={returnHref} className={styles.back}><ArrowLeft size={20} aria-hidden/> Rak buku</TkaIndexLink><span className={styles.private}><ShieldCheck size={16} aria-hidden/> Pratinjau pendiri</span></header>
    <section className={styles.detailTitle}><span className={styles.label}>KELAS {entry.kelas} · {row.kategoriLabel.toUpperCase()}</span><h1>{row.judul}</h1><p>{row.kode} · {row.bagian} · {row.edisi}</p><span className={styles.state}>{BOOK_PREVIEW_STATE[row.state]}</span></section>
    <p className={styles.note}>Konten menggunakan sumber BC yang sudah ada. Tidak ada penyimpanan jawaban, nilai, atau hasil penugasan. Media asli dan kesesuaian cetak masih diperiksa.</p>
    <section className={styles.activity+" bc-book"}>
      {mediaHold?<div className={styles.empty}><h2>Media masih ditelaah</h2><p>Audio dan video tidak diputar pada tahap ini. Rekaman manusia, izin pakai dan kecocokan dengan buku harus diverifikasi. Tidak ada skor dari stimulus yang belum tersedia.</p></div>:
       entry.kategori==="tka"?t.length?<PilihanTkaSD paket={t}/>:<div className={styles.empty}><h2>Paket TKA masih diperiksa</h2><p>Kode terdaftar, tetapi paket khusus untuk kode ini belum terhubung.</p></div>:
       c.kamusTumbuhBesar?<KamusTumbuhBesar/>:c.materi?<MateriBukuSD materi={c.materi}/>:c.panduan?<PanduanKaryaBukuSD panduan={c.panduan}/>:c.gim?<RondeGimBukuSD gim={c.gim}/>:a&&a.jenis!=="panduan"?<AktivitasBukuMenengah aktivitas={a}/>:<div className={styles.empty}><h2>Kegiatan masih disiapkan</h2><p>Kode sudah dikenali. Gunakan petunjuk pada buku fisik.</p></div>}
    </section>
    <footer className={styles.foot}><TkaIndexLink href={returnHref} prefetch={false}>Kembali ke buku kelas {entry.kelas}</TkaIndexLink></footer>
  </main>
  return <TkaExitBoundary>{content}</TkaExitBoundary>
}
