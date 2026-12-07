import { notFound } from "next/navigation";
import BuatSoalApp, { type ContohJenis, type LayarPratinjau } from "@/components/guru/buat-soal/BuatSoalApp";

export const dynamic = "force-dynamic";

const LAYAR = new Set<LayarPratinjau>(["kosong", "buat", "tinjau", "tinjau-kunci", "pakai", "bagikan"]);
const CONTOH = new Set<ContohJenis>(["pilihan", "benar", "isian", "jodoh"]);

/** Pratinjau lokal alur Buat Soal. Hanya bila BC_UI_PREVIEW=1. */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ layar?: string; contoh?: string; susun?: string }>;
}) {
  if (process.env.BC_UI_PREVIEW !== "1") notFound();
  const { layar, contoh, susun } = await searchParams;
  const dipilih: LayarPratinjau = layar && LAYAR.has(layar as LayarPratinjau) ? (layar as LayarPratinjau) : "kosong";
  const jenis = contoh && CONTOH.has(contoh as ContohJenis) ? (contoh as ContohJenis) : undefined;
  return (
    <div className="bc-guru-shell dark min-h-screen bg-bc-bg px-3 py-4">
      <BuatSoalApp pratinjau={dipilih} contoh={jenis} ketik={susun === "ketik"} />
    </div>
  );
}
