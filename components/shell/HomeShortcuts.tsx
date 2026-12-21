import Link from "next/link";
import {
  ArrowUpRight, BookOpen, GraduationCap, NotebookPen,
} from "lucide-react";
import { AksaraIcon, GimIcon, KomunitasIcon, NaraIcon } from "@/components/shared/FeatureIcons";
import { cardClass } from "@/components/ui/card";

const shortcuts = {
  guru: [
    { label: "NARA", detail: "Siapkan bahan ajar", href: "/guru/ai-bc", icon: NaraIcon },
    { label: "Main Bersama", detail: "Ajak kelas bermain", href: "/guru/game/main-bersama", icon: GimIcon },
    { label: "AKSARA", detail: "Tulis artikel atau puisi", href: "/guru/artikel", icon: AksaraIcon },
    { label: "Dasbor murid", detail: "Lihat sisi murid", href: "/murid/beranda", icon: GraduationCap },
  ],
  murid: [
    { label: "Materi", detail: "Buka bahan belajar", href: "/arena/materi", icon: BookOpen },
    { label: "NARA", detail: "Tanyakan pelajaran", href: "/arena/ai", icon: NaraIcon },
    { label: "Karya saya", detail: "Lihat tulisanmu", href: "/murid/karya", icon: NotebookPen },
    { label: "Gabung kelas", detail: "Masukkan kode kelas", href: "/murid/gabung-kelas", icon: KomunitasIcon },
  ],
} as const;

export function HomeShortcuts({ audience }: { audience: keyof typeof shortcuts }) {
  return (
    <nav className="bc-home-links" aria-label={audience === "guru" ? "Pintasan mengajar" : "Pintasan belajar"}>
      <ul>
        {shortcuts[audience].map(({ label, detail, href, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className={cardClass({ variant: "flat", pad: false })}>
              <span className="bc-home-symbol"><Icon aria-hidden size={28} /></span>
              <span className="min-w-0">
                <strong>{label}</strong>
                <span className="bc-home-detail">{detail}</span>
              </span>
              <ArrowUpRight aria-hidden className="bc-home-arrow" size={16} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
