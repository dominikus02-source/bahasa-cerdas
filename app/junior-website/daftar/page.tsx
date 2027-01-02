import Link from "next/link"
import { ArrowLeft, BookOpen, GraduationCap, ShieldCheck } from "lucide-react"
import { BC_ORIGIN, JUNIOR_LOGIN } from "@/lib/arena-junior/domain"
import { buttonClass } from "@/components/ui/button"
import { JuniorBrand } from "../brand"
import { LandingArt } from "../art"
import { landingArtwork } from "../landing-art"
import styles from "../landing.module.css"

export default async function JuniorRegisterPage(){
 const art=await landingArtwork()
 return <main className={styles.site} id="main-content">
  <header className={styles.wrap+" "+styles.header}><JuniorBrand/><Link href="/" prefetch={false} className={buttonClass({variant:"secondary"})}><ArrowLeft size={18} aria-hidden/> Kembali</Link></header>
  <section className={styles.wrap+" "+styles.registration}>
   <p className={styles.kicker}>MULAI PERJALANAN JUNIOR</p><h1 className={styles.sectionTitle}>Selamat datang di Junior!</h1>
   <p className={styles.sectionLead}>Akun yang sudah digunakan di BahasaCerdas tetap berlaku. Jika belum memiliki akun, ikuti alur berikut. Hak akses selalu diperiksa di server.</p>
   <div className={styles.roleGrid+" mt-6"}>
    <article className={styles.roleCard}><div><p className={styles.kicker}>UNTUK GURU</p><h2>Saya Guru</h2><p>Daftar melalui sistem akun BahasaCerdas, verifikasi email, lalu hubungkan kelas yang sah. Peran tidak ditentukan oleh pilihan tampilan ini.</p><a className={buttonClass({variant:"primary"})} href={BC_ORIGIN+"/register?role=guru"}>Daftar Guru di BahasaCerdas</a></div>
      {art?<LandingArt root={art.root} name={art.registration?"register-guru":"cerdas"} className={styles.roleIllustration}/>:<GraduationCap className={styles.roleIllustration} aria-hidden/>}</article>
    <article className={styles.roleCard}><div><p className={styles.kicker}>UNTUK MURID</p><h2>Saya Murid</h2><p>Minta guru atau orang tua/wali membantu. Pendaftaran mandiri anak belum dibuka dari Junior; kode kelas dan persetujuan pendamping perlu diperiksa.</p><Link href={JUNIOR_LOGIN} prefetch={false} className={buttonClass({variant:"secondary"})}>Masuk bersama pendamping</Link></div>
      {art?<LandingArt root={art.root} name={art.registration?"register-murid":"grade-momo"} className={styles.roleIllustration}/>:<BookOpen className={styles.roleIllustration} aria-hidden/>}</article>
   </div>
   <div className={styles.trustStrip}><div><ShieldCheck aria-hidden size={22}/><span><strong>Satu identitas akun</strong><small>Tidak ada basis data akun kedua.</small></span></div><div><ShieldCheck aria-hidden size={22}/><span><strong>Persetujuan wali</strong><small>Akses Junior diperiksa setelah masuk.</small></span></div><div><ShieldCheck aria-hidden size={22}/><span><strong>Kelas terverifikasi</strong><small>Jenjang sesuai kelas aktif.</small></span></div></div>
   <p className="mt-6 text-sm">Sudah punya akun? <Link href={JUNIOR_LOGIN} prefetch={false} className="font-bold underline">Masuk ke Junior</Link>.</p>
  </section>
 </main>
}
