import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, BookOpen, ChevronRight, Search, ShieldCheck } from "lucide-react"
import { getUser } from "@/lib/supabase/server"
import { juniorPilotAllowed, pilotGrade, pilotHref, PILOT_LABELS, PILOT_GRADES } from "@/lib/arena-junior/pilot"
import { KATEGORI_SD } from "@/lib/buku/indeks-sd"
import { BOOK_PREVIEW_STATE, JUNIOR_BOOK_PREVIEW, listJuniorBookMetadata } from "@/lib/arena-junior/book-companion"
import styles from "./book.module.css"

export default async function JuniorBookShelf({searchParams}:{searchParams:Promise<{jenjang?:string;kategori?:string;q?:string;bagian?:string;halaman?:string}>}){
  const user=await getUser()
  if(!juniorPilotAllowed(user)) notFound()
  const search=await searchParams, grade=pilotGrade(search.jenjang)
  const category=typeof search.kategori==="string"&&Object.hasOwn(KATEGORI_SD,search.kategori)?search.kategori:""
  const query=typeof search.q==="string"?search.q.slice(0,80):""
  const all=listJuniorBookMetadata(grade)
  const parts=[...new Set(all.map(r=>r.bagian))]
  const part=typeof search.bagian==="string"&&parts.includes(search.bagian)?search.bagian:""
  const rows=listJuniorBookMetadata(grade,category,query).filter(r=>!part||r.bagian===part)
  const total=all.length,pageSize=12,pages=Math.max(1,Math.ceil(rows.length/pageSize))
  const requested=typeof search.halaman==="string"&&/^\d{1,4}$/.test(search.halaman)?Number(search.halaman):1
  const page=Math.max(1,Math.min(pages,requested)), shown=rows.slice((page-1)*pageSize,page*pageSize)
  const pageHref=(n:number)=>{const p=new URLSearchParams({jenjang:grade,halaman:String(n)});if(category)p.set("kategori",category);if(query)p.set("q",query);if(part)p.set("bagian",part);return JUNIOR_BOOK_PREVIEW+"?"+p.toString()}
  return <main className={styles.shelf}>
    <header className={styles.top}><Link href={pilotHref(grade)} className={styles.back}><ArrowLeft size={20} aria-hidden/> Junior</Link><span className={styles.private}><ShieldCheck size={16} aria-hidden/> Pratinjau pendiri</span></header>
    <section className={styles.hero}><span className={styles.label}>BUKU &amp; AKTIVITAS</span><h1>Rak buku Junior</h1><p>Temukan kegiatan belajar yang terhubung dengan kode QR buku BahasaCerdas.</p><BookOpen className={styles.heroIcon} size={100} aria-hidden/></section>
    <nav className={styles.grades} aria-label="Pilih jenjang buku">{PILOT_GRADES.map(g=><Link key={g} href={JUNIOR_BOOK_PREVIEW+"?jenjang="+g} aria-current={g===grade?"page":undefined} prefetch={false}>{PILOT_LABELS[g]}</Link>)}</nav>
    {grade==="TK"?<section className={styles.empty}><h2>Bersama pendamping</h2><p>Indeks buku Terang Kata SD untuk kelas I–VI. Untuk PAUD, gunakan cerita, benda nyata, dan aktivitas bersama pendamping.</p></section>:<>
      <section className={styles.catalog}><div className={styles.sectionHead}><div><h2>{PILOT_LABELS[grade]} · Buku SD</h2><p>{rows.length} dari {total} kode terdaftar</p></div></div>
        <form className={styles.filters} method="get" action={JUNIOR_BOOK_PREVIEW}><input type="hidden" name="jenjang" value={grade}/><label><span>Cari kode atau judul</span><input name="q" defaultValue={query} maxLength={80} placeholder="Misalnya BC-K1-B1-01"/></label><label><span>Bagian buku</span><select name="bagian" defaultValue={part}><option value="">Semua bab</option>{parts.map(v=><option key={v} value={v}>{v}</option>)}</select></label><label><span>Kategori</span><select name="kategori" defaultValue={category}><option value="">Semua kategori</option>{Object.entries(KATEGORI_SD).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><button type="submit"><Search size={18} aria-hidden/> Cari</button></form>
        <p className={styles.note}>Status berdasarkan sumber kode, belum membuktikan media asli atau akses murid telah siap. Aktivitas pratinjau tidak menyimpan jawaban atau nilai.</p>
        <div className={styles.list}>{shown.map(row=><Link key={row.kode} href={JUNIOR_BOOK_PREVIEW+"/"+row.kode} className={styles.card} prefetch={false}>
          <span className={styles.cardIcon} data-kind={row.kategori}><BookOpen size={22} aria-hidden/></span>
          <span className={styles.cardCopy}><strong>{row.judul}</strong><small>{row.kode} · {row.bagian} · {row.kategoriLabel}</small><span className={styles.state}>{BOOK_PREVIEW_STATE[row.state]}</span></span><ChevronRight size={19} aria-hidden/>
        </Link>)}</div>
        {rows.length>0&&<nav className={styles.pagination} aria-label="Halaman daftar buku">{page>1?<Link href={pageHref(page-1)} prefetch={false}>Sebelumnya</Link>:<span/>}<span>Halaman {page} dari {pages}</span>{page<pages?<Link href={pageHref(page+1)} prefetch={false}>Berikutnya <ChevronRight size={17} aria-hidden/></Link>:<span/>}</nav>}
        {rows.length===0&&<div className={styles.empty}><h3>Tidak ada kode yang cocok</h3><p>Coba kode lain atau pilih semua kategori.</p><Link href={JUNIOR_BOOK_PREVIEW+"?jenjang="+grade}>Tampilkan semua</Link></div>}
      </section>
    </>}
    <footer className={styles.foot}>Kode cetak dan edisi asli dipertahankan. Aktivasi akun murid dan pemindahan rute produksi belum dilakukan.</footer>
  </main>
}
