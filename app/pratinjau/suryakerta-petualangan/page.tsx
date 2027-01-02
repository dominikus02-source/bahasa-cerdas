import { notFound } from "next/navigation";
import SuryakertaGame from "@/src/game/suryakerta-petualangan/SuryakertaGame";

/**
 * Pratinjau lokal tanpa login.
 * Produksi menolak rute ini, kecuali SURYAKERTA_LOCAL_PREVIEW=1 untuk uji lokal.
 */
export default function SuryakertaPreviewPage() {
  const lokal = process.env.NODE_ENV !== "production" || process.env.SURYAKERTA_LOCAL_PREVIEW === "1";
  if (!lokal) notFound();
  return <SuryakertaGame />;
}
