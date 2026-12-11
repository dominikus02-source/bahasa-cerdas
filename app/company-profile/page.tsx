import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, BookOpen, Globe2 } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { COMPANY } from "@/lib/company";
import styles from "./profile.module.css";

const catalog = "https://publikasi.bahasacerdas.com/#katalog";
const description = "Kenali PT Bahasa Cerdas Indonesia, perusahaan di balik platform BahasaCerdas dan penerbitan buku Bahasa Indonesia untuk kelas 1–12.";
const canonical = "https://www.bahasacerdas.com/company-profile";

export const metadata: Metadata = {
  title: "Company Profile | PT Bahasa Cerdas Indonesia",
  description,
  alternates: { canonical },
  openGraph: { title: "PT Bahasa Cerdas Indonesia | Bahasa Membuka Dunia", description, url: canonical, type: "website" },
  twitter: { card: "summary", title: "PT Bahasa Cerdas Indonesia", description },
};

const team = [
  { name: "Dominikus Wahyu Heru Cahyadi", role: "Pendiri & CEO" },
  { name: "Alexander Suryanta", role: "Co-Founder & Chief Learning Officer" },
  { name: "Sugeng Riyanto", role: "Chief Technology Officer" },
  { name: "Soleh Ahmad Nugraha", role: "Pengembangan bisnis" },
];

const partnerships = [
  { title: "Sekolah dan yayasan", detail: "Buku siswa, bahan ajar pendamping, dan pelatihan guru." },
  { title: "Perusahaan dan program CSR", detail: "Program literasi dan penerbitan cerita yang mengangkat kearifan lokal." },
  { title: "Lembaga dan mitra strategis", detail: "Pengembangan materi pembelajaran dan inisiatif literasi Bahasa Indonesia." },
];

export default function CompanyProfilePage() {
  return (
    <div className={styles.site}>
      <a href="#profil-utama" className="skip-link">Langsung ke konten utama</a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Image src="/brand/pt-bci-belah.webp" alt={COMPANY.legalName} width={740} height={94} unoptimized className={styles.wordmark} preload />
          <Link href="/" className={styles.navLink}>Buka Platform <ArrowUpRight size={16} aria-hidden="true" /></Link>
        </div>
      </header>
      <main id="profil-utama" tabIndex={-1}>
        <section className={styles.hero} aria-labelledby="judul-profil">
          <div className={styles.shell}>
            <div className={styles.heroLayout}>
              <div>
                <p className={styles.eyebrow}>{COMPANY.legalName}</p>
                <h1 id="judul-profil">Bahasa Membuka Dunia</h1>
                <p className={styles.intro}>Kami mengembangkan buku dan platform pembelajaran Bahasa Indonesia untuk kelas 1–12, serta membuka kemitraan literasi dengan sekolah, yayasan, dan perusahaan.</p>
                <div className={styles.actions}>
                  <a href="#kemitraan" className={buttonClass({ variant: "primary" })}>Bahas Kemitraan <ArrowDown size={16} aria-hidden="true" /></a>
                  <a href="#ekosistem-bci" className={buttonClass({ variant: "secondary" })}>Lihat Ekosistem</a>
                </div>
              </div>
              <div className={styles.statement}>
                <p className={styles.eyebrow}>Dari ruang kelas</p>
                <p>Bahasa dipelajari, dipakai, dan dibagikan.</p>
                <span>Buku memberi arah. Platform memberi ruang untuk berlatih dan berkarya.</span>
              </div>
            </div>
            <p className={styles.trust}>Perusahaan teknologi pendidikan dan penerbitan · Jakarta Selatan</p>
          </div>
        </section>
        <section id="ekosistem-bci" className={styles.section} aria-labelledby="judul-ekosistem">
          <div className={styles.shell}>
            <p className={styles.eyebrow}>Ekosistem</p>
            <h2 id="judul-ekosistem">Dari buku ke pengalaman belajar</h2>
            <div className={styles.split}>
              <article>
                <Globe2 className={styles.icon} size={28} aria-hidden="true" />
                <h3>Platform BahasaCerdas</h3>
                <p>Ruang digital untuk belajar, berlatih, dan berkarya, dengan perangkat mengajar bagi guru.</p>
                <Link href="/" className={styles.navLink}>Buka Platform <ArrowUpRight size={16} aria-hidden="true" /></Link>
              </article>
              <article>
                <BookOpen className={styles.icon} size={28} aria-hidden="true" />
                <h3>Publikasi Bahasa Cerdas Indonesia</h3>
                <p>Buku siswa Bahasa Indonesia untuk SD, SMP, dan SMA. Kenali seri serta pilihan edisinya di katalog penerbit.</p>
                <a href={catalog} className={styles.navLink}>Lihat Katalog <ArrowUpRight size={16} aria-hidden="true" /></a>
              </article>
            </div>
          </div>
        </section>
        <section className={styles.sectionAlt} aria-labelledby="judul-tim">
          <div className={styles.shell}>
            <p className={styles.eyebrow}>Perusahaan</p>
            <h2 id="judul-tim">Tim dan identitas perusahaan</h2>
            <div className={styles.split}>
              <div>
                <h3>Tim inti</h3>
                <dl className={styles.list}>
                  {team.map(({ name, role }) => <div key={name}><dt>{name}</dt><dd>{role}</dd></div>)}
                </dl>
              </div>
              <div>
                <h3>Legalitas</h3>
                <dl className={styles.list}>
                  <div><dt>Badan hukum</dt><dd>{COMPANY.legalName}</dd></div>
                  <div><dt>Nomor Induk Berusaha</dt><dd>{COMPANY.nib}</dd></div>
                  <div><dt>Kedudukan</dt><dd>Jakarta Selatan</dd></div>
                </dl>
                <p className={styles.note}>Untuk verifikasi dokumen perusahaan, hubungi {COMPANY.email}.</p>
              </div>
            </div>
          </div>
        </section>
        <section id="kemitraan" className={styles.section} aria-labelledby="judul-kemitraan">
          <div className={styles.shell}>
            <p className={styles.eyebrow}>Kemitraan</p>
            <h2 id="judul-kemitraan">Kerja sama untuk literasi</h2>
            <ul className={styles.partners}>
              {partnerships.map(({ title, detail }) => <li key={title}><h3>{title}</h3><p>{detail}</p></li>)}
            </ul>
            <a href={`mailto:${COMPANY.email}?subject=${encodeURIComponent("Kemitraan | PT Bahasa Cerdas Indonesia")}`} className={buttonClass({ variant: "primary" })}>Hubungi Kami <ArrowUpRight size={16} aria-hidden="true" /></a>
          </div>
        </section>
      </main>
      <footer className={styles.footer}>
        <div className={styles.shell}>
          <span>© {COMPANY.legalName}</span>
          <a className={styles.navLink} href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>
        </div>
      </footer>
    </div>
  );
}
