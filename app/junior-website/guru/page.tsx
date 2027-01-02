import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { BookOpen, GraduationCap, ShieldCheck, UsersRound } from "lucide-react"
import { db } from "@/lib/db"
import { getJuniorTeacher } from "@/lib/supabase/server"
import { currentJuniorSchoolYear, JUNIOR_ACCESS, JUNIOR_TEACHER_HOME, BC_ORIGIN } from "@/lib/arena-junior/domain"
import { juniorTeacherGroupWhere, juniorTeacherGroupIsOwned, juniorTeacherLessonWhere } from "@/lib/arena-junior/teacher-home"
import { JuniorBrand } from "../brand"
import { JuniorLogout } from "../akses/logout"
import styles from "@/app/junior/pratinjau/guru/teacher.module.css"

export const dynamic="force-dynamic"
// Independent default-off teacher candidate. No learner-facing routes or write
// actions are enabled by this page. Class ownership and current year are verified
// again on each request; the query string never grants access.
export default async function JuniorTeacherHome({searchParams}:{searchParams:Promise<{kelas?:string;ruang?:string}>}){
 const teacher=await getJuniorTeacher()
 if(!teacher)redirect(JUNIOR_ACCESS)
 const params=await searchParams,year=currentJuniorSchoolYear()
 const groups=await db.group.findMany({where:juniorTeacherGroupWhere(teacher.id,year),select:{id:true,name:true,grade:true},orderBy:{name:"asc"},take:100})
 const selected=juniorTeacherGroupIsOwned(groups,params.kelas)
 if(!selected)notFound()
 const availableTabs=[["kelas","Kelasku"],["tugas","Tugas & materi"],["buku","Buku & aktivitas"],["hasil","Hasil belajar"]] as const
 const tab=availableTabs.some(t=>t[0]===params.ruang)?params.ruang:"kelas"
 // Titles and due dates only, no student names, marks, submission data or URLs.
 const assignments=tab==="tugas"?await db.penugasan.findMany({where:juniorTeacherLessonWhere(teacher.id,selected.id,year),select:{id:true,judul:true,tenggat:true},orderBy:{createdAt:"desc"},take:30}):[]
 const date=new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeZone:"Asia/Jakarta"})
 const href=(groupId:string,space:string)=>JUNIOR_TEACHER_HOME+"?kelas="+encodeURIComponent(groupId)+"&ruang="+space
 return <main id="main-content" className={styles.page}>
  <header className={styles.header}><JuniorBrand/><JuniorLogout/></header>
  <section className={styles.hero}><div><p className={styles.kicker}>BERANDA GURU</p><h1>Halo, {teacher.fullName?.trim().split(/\s+/)[0]||"Guru Cerdas"}!</h1><p>Kelas milikmu dalam tahun ajaran {year}. Gunakan BahasaCerdas untuk pengelolaan lengkap.</p><span className={styles.pilot}><ShieldCheck size={17} aria-hidden/> Pilot baca-saja</span></div><GraduationCap className={styles.buddy} aria-hidden/></section>
  <section className={styles.classbar}><h2>Kelasku</h2><nav aria-label="Kelas milik Guru">{groups.map(g=><Link key={g.id} href={href(g.id,tab||"kelas")} prefetch={false} aria-current={selected.id===g.id?"page":undefined}>{g.name} · {g.grade}</Link>)}</nav></section>
  <nav className={styles.tabs} aria-label="Ruang kerja Guru">{availableTabs.map(([key,label])=><Link key={key} href={href(selected.id,key)} prefetch={false} aria-current={key===tab?"page":undefined}>{label}</Link>)}</nav>
  <section className={styles.panel}><p className={styles.kicker}>{selected.name} · {selected.grade}</p>
   {tab==="kelas"?<><h2>Kelasku</h2><div className={styles.cards}><article><UsersRound size={23} aria-hidden/><h3>Kelas terverifikasi</h3><p>{selected.name} · Tahun ajaran {year}. Pilot tidak membuka daftar murid atau identitas pendamping.</p></article><article><BookOpen size={23} aria-hidden/><h3>Tugas &amp; materi</h3><p>Lihat daftar tugas yang sudah dibagikan dari kelas yang sama.</p><Link className={styles.action} href={href(selected.id,"tugas")} prefetch={false}>Lihat tugas</Link></article></div></>:
    tab==="tugas"?<><h2>Tugas &amp; materi</h2><p>Daftar tugas dari kelas milikmu. Pembuatan dan perubahan tugas tetap dilakukan di BahasaCerdas utama.</p><div className={styles.composer}>{assignments.length?assignments.map(a=><section key={a.id}><h3>{a.judul}</h3><p>{a.tenggat?"Tenggat "+date.format(a.tenggat):"Tanpa tenggat"}</p></section>):<section><h3>Belum ada tugas</h3><p>Daftar akan muncul setelah tugas dibagikan.</p></section>}</div></>:
    tab==="buku"?<><h2>Buku &amp; aktivitas</h2><p>Gunakan materi pendamping dari BahasaCerdas. Akses kode buku untuk guru belum diaktifkan di pilot baca-saja ini.</p></>:
    <><h2>Hasil belajar</h2><p>Data nilai dan identitas murid sengaja belum tersedia pada pilot. Gunakan sistem Guru BahasaCerdas yang sudah terverifikasi.</p></>}
    <a href={BC_ORIGIN+"/guru/beranda"} className={styles.action}>Buka BahasaCerdas Guru</a>
  </section><footer className={styles.footer}>Pilot baca-saja · tidak mengubah kelas, tugas, atau nilai.</footer>
 </main>
}
