import { notFound } from "next/navigation";
import BuatSoalApp, { type LayarPratinjau } from "@/components/guru/buat-soal/BuatSoalApp";

export const dynamic = "force-dynamic";

const LAYAR = new Set<LayarPratinjau>(["kosong", "buat", "tinjau", "tinjau-kunci", "pakai", "bagikan"]);

/** Pratinjau lokal alur Buat Soal. Hanya bila BC_UI_PREVIEW=1. */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ layar?: string }>;
}) {
  if (process.env.BC_UI_PREVIEW !== "1") notFound();
  const { layar } = await searchParams;
  const dipilih: LayarPratinjau = layar && LAYAR.has(layar as LayarPratinjau) ? (layar as LayarPratinjau) : "kosong";
  return (
    <div className="bc-guru-shell dark min-h-screen bg-bc-bg px-3 py-4">
      <BuatSoalApp pratinjau={dipilih} />
    </div>
  );
}
