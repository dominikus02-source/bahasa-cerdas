import Link from "next/link";
import Image from "next/image";
import { Instagram, Youtube, Mail } from "lucide-react";
import { BRAND_ICON } from "@/lib/brand";
import { COMPANY } from "@/lib/company";
import { BIGT_WEB_URL, BOOK_CATALOG_URL, NEW_TAB_LINK_PROPS } from "@/lib/public-links";

const footerLinkClass =
  "text-sm text-white/70 hover:text-white transition-colors duration-200 focus-ring rounded";

const footerLinks = [
  {
    title: "Produk",
    links: [
      { href: "/#untuk-umum", label: "Untuk Umum" },
      { href: "/#untuk-murid", label: "Untuk Murid" },
      { href: "/#untuk-guru", label: "Untuk Guru" },
      { href: "/#ekosistem", label: "Ekosistem" },
      { href: "/arena", label: "Arena" },
      { href: "/aplikasi", label: "Aplikasi" },
      { href: "/arena/jalur-cerdas", label: "Jalur Cerdas" },
      { href: "/#bigt", label: "BIGT" },
      { href: BOOK_CATALOG_URL, label: "Buku" },
      { href: "/marketplace#toko-karya", label: "Toko Karya" },
    ],
  },
  {
    title: "Perusahaan",
    links: [
      { href: "/tentang", label: "Tentang BahasaCerdas" },
      { href: "/tentang#tim", label: "Tim" },
      { href: "/loker", label: "Kontak & Karier" },
      { href: "/faq", label: "FAQ" },
      { href: "/artikel", label: "AKSARA" },
      // Static HTML in public/, not a Next route — full navigation, not the client router.
      { href: "/company-profile", label: "Company Profile", plain: true },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/kebijakan-privasi", label: "Kebijakan Privasi" },
      { href: "/syarat-ketentuan", label: "Syarat & Ketentuan" },
      { href: `mailto:${COMPANY.email}`, label: "Kontak" },
    ],
  },
];

const socialLinks = [
  { href: COMPANY.social.instagram, label: "Instagram", icon: Instagram, hoverColor: "hover:text-pink-400" },
  { href: COMPANY.social.youtube, label: "YouTube", icon: Youtube, hoverColor: "hover:text-red-400" },
];

export default function PageFooter({ compact = false }: { compact?: boolean }) {
  return (
    <footer id="site-footer" role="contentinfo" className="relative z-10 block w-full shrink-0 bg-[#111827] text-white/80" style={{ backgroundColor: "var(--bc-guru-header-night, #111827)" }}>
      <div className={compact ? "section-container max-w-6xl py-8 lg:py-10" : "section-container py-16 lg:py-20"}>
        {/* Satu baris horizontal — tidak pernah pecah jadi 2 kolom */}
        <div className={compact ? "grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-5 lg:gap-6" : "grid grid-cols-1 lg:grid-cols-5 gap-10 lg:gap-12"}>
          <div className={compact ? "col-span-2 min-w-0" : "lg:col-span-2"}>
            <Link href="/" className="flex items-center gap-3 mb-4" aria-label="BahasaCerdas - Beranda">
              <div className="relative w-9 h-9 shrink-0">
                <Image
                  src={compact ? BRAND_ICON : "/brand/bc2026-icon-dark.png"}
                  alt="BahasaCerdas"
                  fill
                  sizes="36px"
                  className="object-contain"
                />
              </div>
              <div>
                <span className="text-xl font-bold text-white">BahasaCerdas</span>
                <p className="text-xs text-white/70">Ekosistem Belajar Bahasa Indonesia</p>
              </div>
            </Link>
            <p className="text-sm text-white/70 leading-relaxed mb-5 max-w-sm">
              {compact ? "Belajar, bermain, dan berkarya dalam Bahasa Indonesia." : "Satu ekosistem untuk belajar, berlatih, bermain, berkarya, dan bertumbuh — terbuka untuk masyarakat umum, murid, dan guru."}
            </p>
            <div data-footer-social className={compact ? "flex min-w-0 flex-nowrap items-center gap-1.5 sm:gap-2" : "flex flex-wrap items-center gap-2 sm:gap-3"}>
              <a
                href={`mailto:${COMPANY.email}`}
                className={`inline-flex min-w-0 items-center gap-2 rounded-xl bg-white/10 border border-white/15 text-xs font-medium text-white/80 hover:text-white hover:border-white/50 transition-colors focus-ring ${compact ? "min-h-11 px-2 whitespace-nowrap" : "px-3.5 py-2"}`}
                title={COMPANY.email}
              >
                <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className={compact ? "truncate" : undefined}>{COMPANY.email}</span>
              </a>
              {socialLinks.map(({ href, label, icon: Icon, hoverColor }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className={`flex ${compact ? "h-11 w-11" : "h-9 w-9"} shrink-0 items-center justify-center rounded-xl bg-white/10 border border-white/15 text-white/80 ${hoverColor} transition-colors focus-ring`}
                >
                  <Icon className="w-4 h-4" />
                </a>
              ))}
            </div>
          </div>

          {footerLinks.map((group) => (
            <div key={group.title}>
              <h4 className={`font-semibold text-white text-sm tracking-wide ${compact ? "mb-2" : "mb-4"}`}>{group.title}</h4>
              <nav aria-label={`Tautan ${group.title}`}>
                <ul className={compact ? "space-y-1.5" : "space-y-2.5"}>
                  {group.links.map((link) => (
                    <li key={link.label}>
                      {compact && link.href === "/#bigt" ? (
                        <a href={BIGT_WEB_URL} className={footerLinkClass}>{link.label}</a>
                      ) : compact && link.href === BOOK_CATALOG_URL ? (
                        <a href={BOOK_CATALOG_URL} className={footerLinkClass} {...NEW_TAB_LINK_PROPS}>{link.label}</a>
                      ) : "plain" in link && link.plain ? (
                        <a href={link.href} className={footerLinkClass}>
                          {link.label}
                        </a>
                      ) : (
                        <Link href={link.href} className={footerLinkClass}>
                          {link.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="section-container py-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-white/70">
            &copy; {new Date().getFullYear()} {COMPANY.legalName}. NIB {COMPANY.nib}.
            <br />
            {COMPANY.address}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-white/70">
            <Link href="/kebijakan-privasi" className="hover:text-white transition-colors focus-ring rounded">
              Privasi
            </Link>
            <span aria-hidden="true">&bull;</span>
            <Link href="/syarat-ketentuan" className="hover:text-white transition-colors focus-ring rounded">
              Ketentuan
            </Link>
            <span aria-hidden="true">&bull;</span>
            <span>Dibuat dengan cinta di Indonesia</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
