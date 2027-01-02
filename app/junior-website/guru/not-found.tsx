import Link from "next/link"
import { JUNIOR_TEACHER_HOME } from "@/lib/arena-junior/domain"
import { JuniorBrand } from "../brand"
import styles from "../landing.module.css"
export default function TeacherClassNotFound(){
 return <main id="main-content" className={styles.center}><div className={styles.signCard}><JuniorBrand/><h1>Kelas tidak tersedia</h1><p>Periksa kelas aktif yang dapat kamu kelola.</p><Link href={JUNIOR_TEACHER_HOME} className="mt-4 inline-block font-semibold underline" prefetch={false}>Kembali ke beranda Guru</Link></div></main>
}
