import { BookOpen, Headphones, PlayCircle, ListChecks, Gamepad2, PenLine, ClipboardList, Layers3 } from "lucide-react";
import type { ReactNode } from "react";

const ICONS = {
  audio: Headphones, video: PlayCircle, latihan: ListChecks, gim: Gamepad2,
  karya: PenLine, panduan: BookOpen, tka: ClipboardList, lainnya: Layers3,
};

export function BukuIcon({ kategori }: { kategori: string }) {
  const Icon = Object.hasOwn(ICONS, kategori) ? ICONS[kategori as keyof typeof ICONS] : BookOpen;
  return <span className="bb-card-icon" data-category={kategori}><Icon size={22} strokeWidth={1.9} aria-hidden="true"/></span>;
}

export function BukuPanelHeader({ kategori, title, id, detail }: { kategori: string; title: string; id?: string; detail?: ReactNode }) {
  return <header className="bb-panel-head">
    <BukuIcon kategori={kategori}/>
    <div><h2 id={id}>{title}</h2>{detail && <p>{detail}</p>}</div>
  </header>;
}

export function BukuProgress({ value, total, label }: { value: number; total: number; label: string }) {
  return <progress className="bb-progress" value={Math.max(0, Math.min(value, total))} max={Math.max(1,total)} aria-label={label}/>;
}
