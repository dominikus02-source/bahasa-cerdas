import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { ArrowLeft, BookOpen, ClipboardList, GraduationCap, ShieldCheck, UsersRound } from "lucide-react"
import { getUser } from "@/lib/supabase/server"
import { loginUrlWithNext } from "@/lib/auth/login-next"
import { juniorPilotAllowed, PILOT_GRADES, PILOT_LABELS, pilotGrade, pilotHref } from "@/lib/arena-junior/pilot"
import { listJuniorBookMetadata, JUNIOR_BOOK_PREVIEW } from "@/lib/arena-junior/book-companion"
import { readPilotCurriculum } from "@/lib/arena-junior/pilot-curriculum"
import { readPlaygroundArt } from "@/lib/arena-junior/playground-art"
import { JuniorBrand } from "@/app/junior-website/brand"
import { LandingArt } from "@/app/junior-website/art"
import { TeacherPreviewTools } from "./tools"
import styles from "./teacher.module.css"

export const dynamic="force-dynamic"
const base="/junior/pratinjau/guru"
const tabs=[["kelas","Kelasku"],["tugas","Tugas & materi"],["buku","Buku & aktivitas"],["hasil","Hasil belajar"]] as const

export default async function TeacherPreview({searchParams}:{searchParams:Promise<{jenjang?:string;ruang?:string}>}){
 const user=await getUser()
 if(!user)redirect(loginUrlWithNext(base))
 if(!juniorPilotAllowed(user))notFound()
 const params=await searchParams,grade=pilotGrade(params.jenjang)
 const tab=tabs.some(t=>t[0]===params.ruang)?params.ruang:"kelas"
 const curriculum=await readPilotCurriculum(grade,user)
 const plans=curriculum.units.flatMap(unit=>unit.lessons).map(l=>({id:l.id,title:l.title,ready:l.ready}))
 const bookCount=listJuniorBookMetadata(grade).length
 const art=Boolean(await readPlaygroundArt(user,"register-guru"))
 return <main className={styles.page} id="main-content">
  <header className={styles.header}><JuniorBrand/><Link href={pilotHref(grade)} prefetch={false} className={styles.back}><ArrowLeft size={17} aria-hidden/> Pratinjau Murid</Link></header>
  <section className={styles.hero}><div><p className={styles.kicker}>BERANDA GURU</p><h1>Halo, Guru Cerdas!</h1><p>Kelola kelas, siapkan tugas, dan pantau hasil belajar murid dalam satu tempat.</p><span className={styles.pilot}><ShieldCheck size={16} aria-hidden/> Pratinjau tanpa data murid</span></div>{art?<LandingArt root="/api/arena-junior/pratinjau/art/" name="register-guru" className={styles.buddy} priority/>:<GraduationCap className={styles.buddy} aria-hidden/>}</section>
  <section className={styles.classbar}><h2>Jenjang kelas contoh</h2><nav aria-label="Jenjang kelas contoh">{PILOT_GRADES.map(g=><Link key={g} href={base+"?jenjang="+g+"&ruang="+tab} aria-current={g===grade?"page":undefined} prefetch={false}>{PILOT_LABELS[g]}</Link>)}</nav></section>
  <nav className={styles.tabs} aria-label="Ruang kerja Guru">{tabs.map(([key,label])=><Link key={key} href={base+"?jenjang="+grade+"&ruang="+key} aria-current={key===tab?"page":undefined} prefetch={false}>{label}</Link>)}</nav>
  <section className={styles.panel}>
   <p className={styles.kicker}>KELAS CONTOH · {PILOT_LABELS[grade]}</p>
   {tab==="kelas"?<><h2>Kelasku</h2><p>Tidak ada data kelas nyata pada pratinjau. Produksi hanya akan menampilkan kelas yang berhak dikelola guru.</p>
      <div className={styles.stats}><article><strong>—</strong><span>Murid terverifikasi</span></article><article><strong>{plans.length}</strong><span>Pelajaran dalam peta</span></article><article><strong>—</strong><span>Pengumpulan tugas</span></article></div>
      <div className={styles.cards}><article><UsersRound size={25} aria-hidden/><h3>Kelas dan murid</h3><p>Hak kelas, tahun ajaran, serta data yang dibutuhkan harus diperiksa sebelum ruang ini dibuka.</p></article><article><ClipboardList size={25} aria-hidden/><h3>Siapkan kegiatan</h3><p>Gunakan aktivitas yang sudah ada dari kurikulum BC, tanpa membuat bank yang berbeda.</p><Link className={styles.action} href={base+"?jenjang="+grade+"&ruang=tugas"}>Lihat tugas &amp; materi</Link></article></div>
   </>:tab==="tugas"?<><h2>Tugas &amp; materi</h2><p>Pilih pelajaran yang sudah tersedia di sistem. Draf hanya berada pada sesi pratinjau.</p><TeacherPreviewTools key={grade} options={plans.filter(l=>l.ready)}/></>:
   tab==="buku"?<><h2>Buku &amp; aktivitas</h2><p>Aktivitas memakai kode buku BahasaCerdas yang sama; tidak menyalin media atau kunci jawaban.</p><div className={styles.cards}><article><BookOpen size={26} aria-hidden/><h3>{grade==="TK"?"Cerita bersama pendamping":bookCount+" kode buku SD"}</h3><p>{grade==="TK"?"Belajar dari buku bergambar bersama orang dewasa.":"Telusuri kode dan status materi untuk jenjang ini."}</p><Link className={styles.action} href={JUNIOR_BOOK_PREVIEW+"?jenjang="+grade} prefetch={false}>Buka rak buku</Link></article><article><ClipboardList size={25} aria-hidden/><h3>Materi guru</h3><p>Materi resmi dan media mengikuti edisi, kelas dan hak akses. Materi yang belum ditelaah tidak diklaim siap.</p></article></div></>:
   <><h2>Hasil belajar</h2><p>Hasil murid nyata sengaja tidak diambil dalam pratinjau ini.</p><div className={styles.stats}>{["Kegiatan selesai","Perlu bantuan","Umpan balik"].map(l=><article key={l}><strong>—</strong><span>{l}</span></article>)}</div><article className={styles.empty}><h3>Belum ada hasil nyata</h3><p>Untuk penggunaan guru, hasil dibatasi pada kelas yang berhak dikelola akun guru. Tidak ada peringkat publik.</p></article></>}
  </section>
  <footer className={styles.footer}>Pratinjau khusus founder. Tidak menulis tugas, kelas, penilaian, atau data murid ke sistem produksi.</footer>
 </main>
}
