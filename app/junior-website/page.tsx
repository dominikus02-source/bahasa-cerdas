import "@fontsource-variable/nunito";
import Link from "next/link";
import { ArrowRight, BookOpen, Headphones, HeartHandshake, ShieldCheck, MessageCircle, Sprout, PenLine, CheckCircle2 } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BC_ORIGIN, JUNIOR_LOGIN, JUNIOR_REGISTER } from "@/lib/arena-junior/domain";
import { JuniorBrand } from "./brand";
import { LandingArt } from "./art";
import { landingArtwork } from "./landing-art";
import type { PlaygroundArt } from "@/lib/arena-junior/playground-art";
import styles from "./landing.module.css";

const lanes:{label:string;name:string;art:PlaygroundArt;description:string}[] = [
  { label:"PAUD / TK",name:"Momo",art:"grade-momo",description:"Kenali benda, bunyi, dan gambar bersama pendamping." },
  { label:"Kelas I",name:"Suku",art:"grade-suku",description:"Huruf, bunyi, suku kata, dan kata yang akrab." },
  { label:"Kelas II",name:"Rara",art:"grade-rara",description:"Susun kata dan pahami kalimat sederhana." },
  { label:"Kelas III",name:"Rima",art:"grade-rima",description:"Temukan informasi dan ceritakan kembali." },
  { label:"Kelas IV",name:"Loka",art:"grade-loka",description:"Gali gagasan utama, hubungan dan makna." },
  { label:"Kelas V",name:"Pijar",art:"grade-pijar",description:"Telusuri petunjuk, periksa informasi dan berpendapat." },
  { label:"Kelas VI",name:"Aksa",art:"grade-aksa",description:"Gunakan bukti, susun gagasan dan persiapkan jenjang berikutnya." },
];
const skills = [
 {name:"Menyimak",art:"dengar-scene",desc:"Dengarkan bunyi, kata dan cerita.",Icon:Headphones},
 {name:"Membaca",art:"baca-scene",desc:"Temukan makna dalam bacaan.",Icon:BookOpen},
 {name:"Berbicara",art:"bicara-scene",desc:"Ceritakan gagasan dengan percaya diri.",Icon:MessageCircle},
 {name:"Menulis",art:"tulis-scene",desc:"Rangkai kata dan buat karya.",Icon:PenLine},
] as const;

export default async function JuniorLanding() {
  const art=await landingArtwork();
  return <div className={styles.site}>
    <header className={styles.wrap+" "+styles.header}>
      <JuniorBrand />
      <nav className={styles.landingNav} aria-label="Menu Junior">
        <a href="#jenjang">Jenjang</a><a href="#guru">Untuk guru</a>
        <Link href={JUNIOR_REGISTER} prefetch={false} className={buttonClass({variant:"secondary"})}>Daftar</Link>
        <Link href={JUNIOR_LOGIN} prefetch={false} className={buttonClass({variant:"primary"})}>Masuk</Link>
      </nav>
    </header>
    <main id="main-content">
      <section className={styles.wrap+" "+styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Bahasa Indonesia untuk anak</p>
          <h1 id="hero-title">Serunya belajar bahasa!</h1>
          <p className={styles.lead}>Kenali kata, baca cerita, berani berbicara, dan belajar menulis. Bersama sahabat Junior, anak belajar sesuai usia, dari PAUD hingga kelas VI SD.</p>
          <div className={styles.cta}>
            <Link href={JUNIOR_LOGIN} prefetch={false} className={buttonClass({variant:"primary",size:"lg"})}>Mulai belajar <ArrowRight size={19} aria-hidden/></Link>
            <a href="#keterampilan" className={buttonClass({variant:"secondary",size:"lg"})}>Kenali Junior</a>
          </div>
          <p className={styles.muted}>PAUD hingga kelas VI SD · Satu akun BahasaCerdas</p>
        </div>
        <div className={styles.scene} role="img" aria-label="Sahabat belajar Junior">
          {art?<LandingArt root={art.root} name="hero-play" className={styles.heroIllustration} alt="Tujuh sahabat Junior bermain bersama" priority/>:
            <><div aria-hidden className={styles.letterScene}><span>A</span><span>B</span><span>C</span><div><BookOpen size={98}/></div></div><div className={styles.sceneCaption}>Bermain, membaca, dan menemukan makna.</div></>}
        </div>
      </section>
      <section className={styles.wrap+" "+styles.trustStrip} aria-label="Ruang belajar Junior">
        {[["Belajar sesuai usia","PAUD hingga kelas VI"],["Empat keterampilan","Bahasa yang dipakai sehari-hari"],["Terhubung ke kelas","Satu ekosistem BahasaCerdas"]].map(([title,sub])=><div key={title}><CheckCircle2 size={19} aria-hidden/><span><strong>{title}</strong><small>{sub}</small></span></div>)}
      </section>
      <section id="keterampilan" className={styles.wrap+" "+styles.skillSection} aria-labelledby="skills-title">
        <p className={styles.kicker}>EMPAT KETERAMPILAN BERBAHASA</p><h2 className={styles.sectionTitle} id="skills-title">Yuk, belajar bahasa!</h2>
        <div className={styles.illustratedSkills}>{skills.map(({name,art:asset,desc,Icon})=><article key={name}>
          {art?<LandingArt root={art.root} name={asset} className={styles.skillIllustration}/>:<div className={styles.skillPlaceholder}><Icon size={45} aria-hidden/></div>}
          <h3>{name}</h3><p>{desc}</p></article>)}</div>
      </section>
      <section className={styles.band} id="jenjang" aria-labelledby="levels-title"><div className={styles.wrap}>
        <p className={styles.kicker}>SAHABAT BELAJAR</p><h2 className={styles.sectionTitle} id="levels-title">Kenali teman belajarmu</h2>
        <p className={styles.sectionLead}>Kelas ditentukan oleh akun yang terverifikasi. Anak tidak perlu memilih atau berpindah ke ruang belajar untuk remaja.</p>
        <div className={styles.buddyGrid}>{lanes.map(l=><details key={l.name} className={styles.buddyCard}>
          <summary>{art?<LandingArt root={art.root} name={l.art} className={styles.buddyImage}/>:<Sprout size={42} aria-hidden className={styles.buddyImage}/>}<strong>{l.name}</strong><span>{l.label}</span></summary><p>{l.description}</p></details>)}</div>
      </div></section>
      <section className={styles.wrap+" "+styles.skillSection} aria-labelledby="flow-title">
        <p className={styles.kicker}>CARA BELAJAR DI JUNIOR</p><h2 id="flow-title" className={styles.sectionTitle}>Belajar itu menyenangkan.</h2>
        <div className={styles.flowGrid}>{[["Kenali","Kenali kata, gambar, dan cerita dengan petunjuk singkat."],["Berlatih","Berlatih dan bermain. Boleh mencoba lagi tanpa tekanan waktu."],["Ceritakan","Gunakan bahasa dalam percakapan, tulisan dan kegiatan bersama guru."]].map(([title,desc],i)=><Card as="article" key={title} variant="surface" className={styles.flowCard}><span>0{i+1}</span><h3>{title}</h3><p>{desc}</p></Card>)}</div>
      </section>
      <section id="guru" className={styles.wrap+" "+styles.roleGrid}>
        <article className={styles.roleCard}><div><p className={styles.kicker}>UNTUK MURID</p><h2>Belajar dan bermain bersama.</h2><p>Baca buku, coba latihan, main gim bahasa, dan buat karya sesuai kelasmu.</p><Link href={JUNIOR_REGISTER} className={buttonClass({variant:"secondary"})} prefetch={false}>Mulai sebagai Murid</Link></div>{art?<LandingArt root={art.root} name={art.registration?"register-murid":"grade-momo"} className={styles.roleIllustration}/>:<BookOpen className={styles.roleIllustration} aria-hidden/>}</article>
        <article className={styles.roleCard}><div><p className={styles.kicker}>UNTUK GURU</p><h2>Bantu murid belajar lebih baik.</h2><p>Siapkan tugas, gunakan materi ajar, dan pantau perkembangan murid dalam satu tempat.</p><Link href={JUNIOR_REGISTER} className={buttonClass({variant:"secondary"})} prefetch={false}>Mulai sebagai Guru</Link></div>{art?<LandingArt root={art.root} name={art.registration?"register-guru":"cerdas"} className={styles.roleIllustration}/>:<HeartHandshake className={styles.roleIllustration} aria-hidden/>}</article>
      </section>
      <section className={styles.wrap+" "+styles.adults} aria-labelledby="adults-title">
        <div><p className={styles.kicker}>UNTUK PENDAMPING</p><h2 id="adults-title" className={styles.sectionTitle}>Ruang yang sederhana, dengan pendampingan.</h2><p className={styles.sectionLead}>Junior bagian dari BahasaCerdas, dengan pengalaman khusus PAUD–SD. Arena reguler tetap menjadi ruang belajar SMP dan SMA.</p></div>
        <div className={styles.rules}>
          <div className={styles.rule}><HeartHandshake size={25} aria-hidden/><div><strong>Belajar ditemani</strong><p>PAUD dan TK bersama orang dewasa, tanpa penilaian kompetitif.</p></div></div>
          <div className={styles.rule}><ShieldCheck size={25} aria-hidden/><div><strong>Akses sesuai kelas</strong><p>Akun, kelas aktif, dan persetujuan wali diperiksa sebelum akses murid dibuka.</p></div></div>
          <div className={styles.rule}><CheckCircle2 size={25} aria-hidden/><div><strong>Riwayat tetap satu</strong><p>Akun dan riwayat tetap berada di ekosistem BahasaCerdas.</p></div></div>
        </div>
      </section>
      <section className={styles.wrap+" "+styles.faqSection} aria-labelledby="faq-title"><h2 id="faq-title" className={styles.sectionTitle}>Pertanyaan yang sering muncul.</h2>
        {[
          ["Perlu akun baru?","Tidak, gunakan akun BahasaCerdas yang sama. Peran dan hak akses diperiksa oleh sistem."],
          ["Apakah PAUD belajar sendiri?","PAUD memakai kegiatan bersama pendamping. Untuk usia di bawah tiga tahun, pilih kegiatan langsung tanpa layar."],
          ["Bagaimana aktivitas dari buku?","Kode pada buku tetap sama; materi pendamping mengikuti edisi dan jenjang."],
          ["Bagaimana murid SMP dan SMA?","BahasaCerdas utama tetap menjadi ruang belajar kelas VII–XII, umum, dan guru."],
        ].map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}
      </section>
    </main>
    <footer className={styles.footer}><div className={styles.wrap+" "+styles.footerRow}><p>Junior dari BahasaCerdas · Pratinjau pendiri</p><div className="flex flex-wrap gap-4"><a href={BC_ORIGIN+"/kebijakan-privasi"}>Kebijakan privasi</a><a href={BC_ORIGIN}>BahasaCerdas</a></div></div></footer>
  </div>;
}
