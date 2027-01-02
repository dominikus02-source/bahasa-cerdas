import Link from "next/link";
import { ArrowRight, BookOpen, Headphones, HeartHandshake, ShieldCheck, Sparkles, Sprout, Puzzle, PenLine, CheckCircle2 } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BC_ORIGIN, JUNIOR_LOGIN } from "@/lib/arena-junior/domain";
import { JuniorBrand } from "./brand";
import styles from "./landing.module.css";

const lanes = [
  { label: "Playgroup", title: "Usia 3–4 tahun", description: "Kenali bunyi dan benda nyata bersama pendamping, tanpa skor.", Icon: Sprout },
  { label: "TK A / TK B", title: "Dunia kata", description: "Bermain bunyi, gambar, kosakata, dan pra-literasi bersama orang dewasa.", Icon: Headphones },
  { label: "SD kelas I–II", title: "Rangkai bahasa", description: "Mengenal huruf dan suku kata, menambah kosakata, dan mulai membaca kalimat.", Icon: Puzzle },
  { label: "SD kelas III–IV", title: "Pahami cerita", description: "Membaca, menemukan gagasan, dan mengembangkan kalimat yang runtut.", Icon: BookOpen },
  { label: "SD kelas V–VI", title: "Nalar dan karya", description: "Memahami bacaan, memperbaiki tulisan, dan belajar menyampaikan alasan dengan jelas.", Icon: PenLine },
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
          <h1 id="hero-title">Belajar Bahasa Jadi Seru!</h1>
          <p className={styles.lead}>Teman pintar buat si kecil yang suka bermain sambil belajar bahasa.</p>
          <div className={styles.cta}>
            <Link href={JUNIOR_LOGIN} prefetch={false} className={buttonClass({ variant: "primary", size: "lg" })}>Mulai Belajar <ArrowRight size={19} aria-hidden /></Link>
            <a href="#jenjang" className={buttonClass({ variant:"quiet", size:"lg" })}>Lihat program</a>
          </div>
          <p className={styles.muted}>Satu akun BahasaCerdas. Jalur belajar ditentukan dari kelas yang terverifikasi. Pratinjau pendiri sebelum peluncuran murid.</p>
        </div>
        <div className={styles.scene} role="img" aria-label="Keping huruf warna-warni dan buku terbuka.">
          <div className={styles.sun} />
          <div className={styles.floatNote} aria-hidden><Headphones size={19} /> Dengar</div>
          <div className={styles.floatWord} aria-hidden><BookOpen size={18} /> Baca</div>
          <div className={styles.letterScene} aria-hidden><span>A</span><span>B</span><span>C</span><div><BookOpen size={98}/></div></div>
          <div className={styles.sceneCaption}>Bermain, membaca, dan menemukan makna.</div>
        </div>
      </section>
      <section className={styles.wrap+" "+styles.featureGrid} aria-label="Keunggulan Junior">
        {[
          {Icon:Puzzle,title:"Belajar sambil bermain",copy:"Eksplorasi kata tanpa tekanan waktu."},
          {Icon:Sprout,title:"Materi sesuai usia",copy:"Rangkaian belajar bertahap hingga kelas VI."},
          {Icon:HeartHandshake,title:"Teman belajar",copy:"Karakter ramah untuk menemani eksplorasi."},
          {Icon:BookOpen,title:"Tahapan yang jelas",copy:"Lihat aktivitas dan langkah belajar sesuai jenjang."},
        ].map(({Icon,title,copy})=><Card key={title} as="article" variant="surface" className={styles.featureTile}><div className={styles.laneIcon}><Icon size={22} aria-hidden/></div><h3>{title}</h3><p>{copy}</p></Card>)}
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
