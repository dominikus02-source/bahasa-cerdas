import Link from "next/link";
import { ArrowDown, ArrowRight, ChevronRight } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import LandingIntroVideo from "@/components/landing/LandingIntroVideo";
import PromoVideoPlayer from "@/components/landing/PromoVideoPlayer";
import { COMPANY } from "@/lib/company";
import { BIGT_WEB_URL, BOOK_CATALOG_URL, NEW_TAB_LINK_PROPS } from "@/lib/public-links";
import { extractYouTubeId } from "@/lib/site-settings";
import type { LandingHomeContent } from "@/lib/landing-home";
import type { LandingFaq } from "@/lib/landing-faqs";
import s from "./dunia-aksi-home.module.css";

const art = "/brand/dunia-aksi";
const nextHref = (href: string) => href.startsWith("/") ? href : undefined;

const roles = [
  { id: "umum", name: "Umum", picture: "aksara", text: "Baca AKSARA, tanya NARA, dan temukan ide menulis.", href: "/register?role=umum" },
  { id: "murid", name: "Murid", picture: "jalur-cerdas", text: "Berlatih di Jalur Cerdas, main di Arena, dan buat karya.", href: "/register?role=murid" },
  { id: "guru", name: "Guru", picture: "kelasku", text: "Kelola kelas, buat soal, dan pantau nilai dalam satu dasbor.", href: "/register?role=guru" },
] as const;

const worlds = [
  { title: "Bermain", picture: "arena", links: [{ label: "GIM", href: "/arena" }, { label: "MAIN BERSAMA", href: "/main-bersama" }] },
  { title: "Belajar", picture: "aksara", links: [{ label: "AKSARA", href: "/artikel" }, { label: "BUKU", href: BOOK_CATALOG_URL }, { label: "Jalur Cerdas", href: "/arena/jalur-cerdas" }] },
  { title: "Berkarya", picture: "karya", links: [{ label: "AKU SASTRAWAN", href: "/aku-sastrawan" }, { label: "KARYA", href: "/murid/karya" }, { label: "TOKO KARYA", href: "/marketplace#toko-karya" }] },
  { title: "Terhubung", picture: "jumpa", links: [{ label: "JUMPA", href: "/jumpa" }, { label: "NARA", href: "/ai-bc" }, { label: "MGMP", href: "/guru/komunitas" }] },
] as const;

export function DuniaAksiHeroSection() {
  return (
    <section className={`${s.wrap} ${s.hero}`} aria-labelledby="hero-heading">
      <div>
        <p className={s.eyebrow}>Ekosistem Pembelajaran Bahasa Indonesia</p>
        <h1 id="hero-heading">Berawal dari <em>satu kata.</em></h1>
        <p className={s.lead}>Belajar, bermain, dan berkarya dalam Bahasa Indonesia. Dari buku di kelas sampai karya yang bisa kamu bagikan.</p>
        <div className={s.actions}>
          <Link href="/belajar-dulu" prefetch={false} className={buttonClass({ size: "lg", className: s.primary })}>
            Coba latihan gratis <ArrowRight aria-hidden="true" size={18} />
          </Link>
          <a href="#ekosistem" className={buttonClass({ variant: "secondary", size: "lg" })}>
            Jelajahi fitur <ArrowDown aria-hidden="true" size={18} />
          </a>
        </div>
      </div>
      <figure className={s.heroArt}>
        <img
          src={`${art}/hero-tarikan-kata-960.webp`}
          srcSet={`${art}/hero-tarikan-kata-480.webp 480w, ${art}/hero-tarikan-kata-960.webp 960w`}
          sizes="(max-width: 759px) calc(100vw - 48px), (max-width: 1100px) 46vw, 510px"
          width={960} height={640} fetchPriority="high"
          alt="Dua anak menyusun huruf menjadi kata."
        />
      </figure>
    </section>
  );
}

function Art({ file, size = 64 }: { file: string; size?: number }) {
  return <img className={s.tileArt} src={`${art}/${file}.webp`} alt="" width={size} height={size} loading="lazy" decoding="async" />;
}

function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  const content = <>{children}<ArrowRight size={16} aria-hidden="true" /></>;
  return nextHref(href) ? <Link href={href} prefetch={false} className={s.textLink}>{content}</Link> :
    <a href={href} className={s.textLink} {...(href === BOOK_CATALOG_URL ? NEW_TAB_LINK_PROPS : {})}>{content}</a>;
}

export function DuniaAksiPilihPeranmuSection() {
  return (
    <section className={`${s.wrap} ${s.section} ${s.audience}`} id="pilih-peranmu" aria-labelledby="peran-heading">
      <p className={s.eyebrow}>Mulai dari kebutuhanmu</p>
      <h2 id="peran-heading">Satu tempat, tiga cara memulai</h2>
      <div className={s.roleGrid}>
        {roles.map((role) => (
          <article key={role.id} id={`untuk-${role.id}`} className={s.role}>
            <Art file={role.picture} size={56} />
            <div>
              <h3>{role.name}</h3>
              <p>{role.text}</p>
              <TextLink href={role.href}>Daftar sebagai {role.name.toLowerCase()}</TextLink>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function DuniaAksiEcosystemSection() {
  return (
    <section className={s.band} id="produk" aria-labelledby="ekosistem-heading">
      <div id="ekosistem" className={`${s.wrap} ${s.section}`}>
        <p className={s.eyebrow}>Dunia AKSI</p>
        <h2 id="ekosistem-heading">Mau melakukan apa hari ini?</h2>
        <div className={s.worldGrid}>
          {worlds.map((world) => (
            <article className={s.world} key={world.title}>
              <div className={s.worldTitle}>
                <Art file={world.picture} />
                <h3>{world.title}</h3>
              </div>
              <ul>
                {world.links.map(({ label, href }) => (
                  <li key={label}><TextLink href={href}>{label}</TextLink></li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <div className={s.assessment} id="bigt">
          <div>
            <p className={s.eyebrow}>BIGT</p>
            <h3>Kenali kemampuan berbahasa Indonesiamu.</h3>
            <p>Temukan kekuatanmu dan lihat aspek berbahasa yang masih bisa kamu latih.</p>
          </div>
          <a href={BIGT_WEB_URL} className={buttonClass({ variant: "secondary" })}>
            Kunjungi BIGT <ArrowRight size={17} aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

export function BukuDanSekolah() {
  return (
    <section className={`${s.wrap} ${s.section} ${s.two}`} aria-label="Buku dan kemitraan">
      <article id="buku" className={s.offer}>
        <Art file="buku-bci" size={82} />
        <div>
          <p className={s.eyebrow}>Buku BCI · SD, SMP, SMA</p>
          <h2>Buku cetak, belajar juga di layar.</h2>
          <p>Dari contoh teks dan latihan terbimbing sampai menulis mandiri. Pilih buku dan lihat materi pendamping yang tersedia di katalog.</p>
          <TextLink href={BOOK_CATALOG_URL}>Lihat katalog buku</TextLink>
        </div>
      </article>
      <article id="kemitraan" className={s.offer}>
        <Art file="kemitraan" size={82} />
        <div>
          <p className={s.eyebrow}>Kemitraan Sekolah</p>
          <h2>Buku, platform, dan dukungan guru.</h2>
          <p>Untuk sekolah dan yayasan yang ingin memadukan buku Bahasa Indonesia, latihan digital, dan pendampingan guru.</p>
          <TextLink href={`mailto:${COMPANY.email}?subject=Kemitraan%20sekolah%3A%20%5Bnama%20sekolah%5D`}>Hubungi tim kemitraan</TextLink>
        </div>
      </article>
    </section>
  );
}

export function PilihanUntukmu({ data }: { data: LandingHomeContent }) {
  const { article, video, work } = data;
  const contents = [
    { label: "AKSARA", title: article?.title ?? "Baca artikel BahasaCerdas", description: article?.author?.fullName, href: article ? `/artikel/${encodeURIComponent(article.slug)}` : "/artikel" },
    { label: "Video pembelajaran", title: video?.title ?? "Jelajahi video pembelajaran", description: video?.isPremium ? "Premium" : null, href: video ? `/video-belajar/${encodeURIComponent(video.id)}` : "/video-belajar" },
    { label: "Toko Karya", title: work?.title ?? "Jelajahi Toko Karya", description: work?.seller?.fullName, href: work ? `/marketplace/${encodeURIComponent(work.id)}` : "/marketplace#toko-karya" },
  ];

  return (
    <section className={s.band} id="artikel" aria-labelledby="media-heading">
      <div className={`${s.wrap} ${s.section}`}>
        <p className={s.eyebrow}>Pilihan untukmu</p>
        <h2 id="media-heading">Baca, tonton, temukan inspirasi</h2>
        <div className={s.roleGrid}>
          {contents.map(({ label, title, description, href }) => (
            <Link key={label} className={s.sample} href={href} prefetch={false}>
              <div>
                <p className={s.eyebrow}>{label}</p>
                <h3>{title}</h3>
                {description && <p>{description}</p>}
              </div>
              <ChevronRight aria-hidden="true" size={20} />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function KenaliBahasaCerdas({ data, faqs, news }: {
  data: LandingHomeContent;
  faqs: LandingFaq[];
  news: { title: string; link?: string; buttonText?: string } | null;
}) {
  const { promoId, mgmp } = data;
  const photo = mgmp?.type === "photo" ? mgmp.photos[0] : null;
  const mgmpId = mgmp?.type === "video" ? extractYouTubeId(mgmp.videoId) : null;

  return (
    <section className={`${s.wrap} ${s.section} ${s.know}`} aria-label="Kenali BahasaCerdas">
      <div className={s.knowLeft}>
        <p className={s.eyebrow}>Di balik BahasaCerdas</p>
        <h2>Belajar bersama guru Indonesia</h2>
        <p>Kenali tim kami dan bertukar ide mengajar di MGMP digital.</p>
        <div className={s.links}>
          <TextLink href="/tentang#tim">Kenali tim</TextLink>
          <TextLink href="/guru/komunitas">Buka komunitas MGMP</TextLink>
        </div>
        {photo?.url ? <figure className={s.communityPhoto}>
          <img src={photo.url} alt="Kegiatan MGMP BahasaCerdas" width={420} height={236} loading="lazy" decoding="async" />
        </figure> : null}
        {mgmpId && <details className={s.disclosure}>
          <summary>Video kegiatan MGMP</summary>
          <PromoVideoPlayer videoId={mgmpId} title="Video kegiatan MGMP" localPoster={`${art}/kemitraan.webp`} />
        </details>}
        <LandingIntroVideo className={s.disclosure}>
          {promoId && <details className={`mt-2 ${s.disclosure}`}>
            <summary>Video lainnya</summary>
            <PromoVideoPlayer videoId={promoId} title="Video BahasaCerdas lainnya" localPoster={`${art}/hero-tarikan-kata-480.webp`} />
          </details>}
        </LandingIntroVideo>
        {news && <aside className={s.news} aria-label="Kabar terbaru">
          <p className={s.eyebrow}>Kabar terbaru</p>
          <strong>{news.title}</strong>
          {news.link && <TextLink href={news.link}>{news.buttonText || "Lihat kabar"}</TextLink>}
        </aside>}
      </div>
      <div className={s.questions}>
        <p className={s.eyebrow}>Tanya jawab</p>
        <h2>Masih ingin tahu?</h2>
        {faqs.map(({ q, a }) => <details className={s.disclosure} key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>)}
        <TextLink href="/faq">Lihat semua pertanyaan</TextLink>
      </div>
    </section>
  );
}
