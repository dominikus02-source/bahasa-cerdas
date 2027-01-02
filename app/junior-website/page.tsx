import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, Headphones, HeartHandshake, ShieldCheck, Sparkles, Sprout, Puzzle, PenLine, CheckCircle2 } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BC_ORIGIN, JUNIOR_LOGIN } from "@/lib/arena-junior/domain";
import { JuniorBrand } from "./brand";
import styles from "./landing.module.css";

const lanes = [
  { label: "PAUD / TK", title: "Kenali dunia", description: "Mendengar, mengenali benda, dan bermain bunyi bersama pendamping. Tanpa skor dan tekanan waktu.", Icon: Sprout },
  { label: "SD kelas I–III", title: "Rangkai bahasa", description: "Mengenal huruf dan suku kata, menambah kosakata, serta mulai membaca kalimat pendek.", Icon: Puzzle },
  { label: "SD kelas IV–VI", title: "Gali makna", description: "Memahami bacaan, memperbaiki tulisan, dan belajar menyampaikan alasan dengan jelas.", Icon: PenLine },
];

export default function JuniorLanding() {
  return <div className={styles.site}>
    <header className={styles.wrap + " " + styles.header}>
      <JuniorBrand />
      <Link href={JUNIOR_LOGIN} prefetch={false} className={buttonClass({ variant: "secondary" })}>Masuk <ArrowRight size={17} aria-hidden /></Link>
    </header>
    <main id="main-content">
      <section className={styles.wrap + " " + styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}><Sparkles size={16} aria-hidden /> Ruang belajar PAUD–SD</p>
          <h1 id="hero-title">Langkah kecil,<em>bahasa besar.</em></h1>
          <p className={styles.lead}>Tempat anak tumbuh mengenal bahasa Indonesia melalui gambar, suara, kata, bacaan, dan permainan sesuai usia.</p>
          <div className={styles.cta}>
            <Link href={JUNIOR_LOGIN} prefetch={false} className={buttonClass({ variant: "primary", size: "lg" })}>Masuk dengan akun BahasaCerdas <ArrowRight size={19} aria-hidden /></Link>
            <a href="#jenjang" className={buttonClass({ variant:"quiet", size:"lg" })}>Kenali jalur belajar</a>
          </div>
          <p className={styles.muted}>Satu akun BahasaCerdas. Jalur belajar ditentukan dari kelas yang terverifikasi. Pratinjau pendiri sebelum peluncuran murid.</p>
        </div>
        <div className={styles.scene} role="img" aria-label="Tiga karakter Junior: Master Zelby menyapa, Hazel membaca, dan Alby tersenyum.">
          <div className={styles.sun} />
          <div className={styles.floatNote} aria-hidden><Headphones size={19} /> Dengar</div>
          <div className={styles.floatWord} aria-hidden><BookOpen size={18} /> Baca</div>
          <Image src="/junior/karakter/zelby_wave.webp" alt="" width={320} height={340} priority className={styles.sceneMain} />
          <Image src="/junior/karakter/hazel_reading.webp" alt="" width={180} height={190} className={styles.sceneSide + " " + styles.hazel} />
          <Image src="/junior/karakter/alby_happy.webp" alt="" width={180} height={190} className={styles.sceneSide + " " + styles.alby} />
          <div className={styles.sceneCaption}>Bermain, membaca, dan menemukan makna.</div>
        </div>
      </section>
      <section className={styles.band} id="jenjang" aria-labelledby="levels-title">
        <div className={styles.wrap}>
          <p className={styles.kicker}>Jalur sesuai jenjang</p>
          <h2 id="levels-title" className={styles.sectionTitle}>Setiap anak, dunia belajar yang berbeda.</h2>
          <p className={styles.sectionLead}>Kegiatan dirancang bertahap. Murid tidak perlu memilih kelas sendiri atau berpindah ke menu untuk remaja dan dewasa.</p>
          <div className={styles.lanes}>
            {lanes.map(({label,title,description,Icon}) => <Card key={label} as="article" variant="surface" className={styles.lane}>
              <div className={styles.laneIcon}><Icon size={26} aria-hidden /></div>
              <p className="mt-4 font-bold">{label}</p><h3>{title}</h3><p>{description}</p>
            </Card>)}
          </div>
        </div>
      </section>
      <section className={styles.wrap + " " + styles.adults} aria-labelledby="adults-title">
        <div><p className={styles.kicker}>Untuk orang tua dan guru</p>
          <h2 id="adults-title" className={styles.sectionTitle}>Ruang yang sederhana, dengan pendampingan.</h2>
          <p className={styles.sectionLead}>Junior dirancang sebagai pengalaman terpisah dari Arena SMP–SMA, tetapi tetap bagian dari BahasaCerdas.</p>
        </div>
        <div className={styles.rules}>
          <div className={styles.rule}><HeartHandshake size={25} aria-hidden /><div><strong>Belajar ditemani</strong><p>PAUD dan TK menggunakan kegiatan bersama orang dewasa, tanpa penilaian kompetitif.</p></div></div>
          <div className={styles.rule}><ShieldCheck size={25} aria-hidden /><div><strong>Akses sesuai kelas</strong><p>Akun, kelas aktif, dan persetujuan wali diperiksa sebelum akses murid dibuka.</p></div></div>
          <div className={styles.rule}><CheckCircle2 size={25} aria-hidden /><div><strong>Riwayat tetap satu</strong><p>Ketika jenjang anak berubah, akun dan riwayat tetap berada di ekosistem BahasaCerdas.</p></div></div>
        </div>
      </section>
    </main>
    <footer className={styles.footer}><div className={styles.wrap + " " + styles.footerRow}><p>Junior dari BahasaCerdas · Pratinjau pendiri</p><div className="flex flex-wrap gap-4"><a href={BC_ORIGIN + "/kebijakan-privasi"}>Kebijakan privasi</a><a href={BC_ORIGIN}>BahasaCerdas</a></div></div></footer>
  </div>;
}
