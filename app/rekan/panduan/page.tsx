import type { Metadata } from "next";
import { getUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { PanduanRekan, PanduanTertutup } from "@/components/rekan/PanduanRekan";
import { bolehBukaPanduan } from "@/lib/rekan/panduan-akses";
import { PANDUAN, PANDUAN_META } from "@/lib/rekan/panduan-isi";
import { tokoPrisma } from "@/lib/rekan/prisma-toko";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Panduan Rekan",
  robots: { index: false, follow: false },
};

export default async function HalamanPanduanRekan() {
  const user = await getUser();
  if (!user) redirect("/login?next=/rekan/panduan");
  const pengguna = {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    isFounder: user.isFounder === true,
  };
  let agen = null;
  try {
    agen = await tokoPrisma(db).agen(user.id);
  } catch {
    return <PanduanTertutup pesan="Layanan rekan belum siap." />;
  }
  const akses = bolehBukaPanduan(pengguna, agen);
  if (!akses.boleh) {
    return <PanduanTertutup pesan="Panduan terbuka setelah admin menyetujui akses rekan." />;
  }
  return <PanduanRekan bagian={PANDUAN} meta={PANDUAN_META} />;
}
