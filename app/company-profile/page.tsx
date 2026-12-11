import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, BookOpen, Globe2, Handshake } from "lucide-react";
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

const partnerships = ["Sekolah dan yayasan", "Perusahaan dan CSR", "Lembaga dan komunitas"];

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
                <p className={styles.intro}>Buku dan platform belajar Bahasa Indonesia untuk kelas 1–12.</p>
                <div className={styles.actions}>
                  <Link href="/" className={buttonClass({ variant: "primary" })}>Buka Platform <ArrowUpRight size={16} aria-hidden="true" /></Link>
                  <a href={catalog} className={buttonClass({ variant: "secondary" })}>Lihat Publikasi <ArrowUpRight size={16} aria-hidden="true" /></a>
                </div>
                <a href="#kemitraan" className={styles.partnershipLink}>Bahas Kemitraan <ArrowDown size={15} aria-hidden="true" /></a>
              </div>
              <figure className={styles.visual}>
                <svg className={styles.flow} viewBox="0 0 600 540" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
                  <path d="M-34 463C156 460 138 295 295 263c151-31 247 27 354-213" stroke="currentColor" strokeWidth="96" opacity=".21" />
                  <path d="M-34 463C156 460 138 295 295 263c151-31 247 27 354-213" stroke="currentColor" strokeWidth="1" opacity=".7" />
                </svg>
                <div className={styles.device}>
                  <div className={styles.deviceBar} aria-hidden="true"><span></span><span></span><span></span><strong>BahasaCerdas</strong></div>
                  <Image src="/brand/bci-profil-perangkat-guru.webp" alt="Cuplikan perangkat mengajar BahasaCerdas" width={780} height={374} unoptimized preload />
                </div>
                <div className={styles.bookBack}>
                  <Image src="/brand/bci-profil-cakrawala.webp" alt="Sampul Cakrawala Kata kelas 11" width={360} height={511} unoptimized preload />
                </div>
                <div className={styles.bookFront}>
                  <Image src="/brand/bci-profil-terang.webp" alt="Sampul Terang Kata kelas 1" width={360} height={511} unoptimized preload />
                </div>
                <figcaption>Buku cetak <span aria-hidden="true">·</span> Platform belajar</figcaption>
              </figure>
            </div>
            <p className={styles.trust}>Teknologi pendidikan & penerbitan  ·  Jakarta Selatan</p>
          </div>
        </section>
        <section id="ekosistem-bci" className={styles.section} aria-labelledby="judul-ekosistem">
          <div className={styles.shell}>
            <p className={styles.eyebrow}>Ekosistem</p>
            <h2 id="judul-ekosistem">Dua cara belajar, satu ekosistem</h2>
            <div className={styles.split}>
              <article>
                <Globe2 className={styles.icon} size={28} aria-hidden="true" />
                <h3>Platform BahasaCerdas</h3>
                <p>Belajar, berlatih, dan berkarya. Guru bisa mengelola kelas dan memantau hasil belajar.</p>
                <Link href="/" className={styles.navLink}>Buka Platform <ArrowUpRight size={16} aria-hidden="true" /></Link>
              </article>
              <article>
                <BookOpen className={styles.icon} size={28} aria-hidden="true" />
                <h3>Buku Bahasa Indonesia</h3>
                <p>Jelajahi seri buku siswa untuk SD, SMP, dan SMA.</p>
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
        <section id="kemitraan" className={`${styles.section} ${styles.partnershipSection}`} aria-labelledby="judul-kemitraan">
          <div className={styles.shell}>
            <p className={styles.eyebrow}>Kemitraan</p>
            <h2 id="judul-kemitraan">Kerja sama untuk literasi</h2>
            <p className={styles.partnerIntro}>Mari kembangkan program literasi bersama, dari bahan ajar hingga pendampingan.</p>
            <ul className={styles.partners}>
              {partnerships.map((title) => <li key={title}><Handshake size={16} aria-hidden="true" />{title}</li>)}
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
