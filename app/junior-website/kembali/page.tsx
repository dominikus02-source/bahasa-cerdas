import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { juniorDomainAccess } from "@/lib/supabase/server";
import { BC_ORIGIN, JUNIOR_ACCESS } from "@/lib/arena-junior/domain";
import { JuniorBrand } from "../brand";
import { JuniorLogout } from "../akses/logout";
import styles from "../landing.module.css";

export default async function JuniorReturnPage() {
  if (await juniorDomainAccess() !== "founder") redirect(JUNIOR_ACCESS);
  return <main id="main-content" className={styles.center}><Card variant="surface" className={styles.signCard}>
    <JuniorBrand /><h1>Kembali ke BahasaCerdas</h1><p>Dasbor pendiri berada di situs utama. Sesi Junior dan sesi situs utama terpisah.</p>
    <div className="mt-6 grid gap-3">
      <a href={BC_ORIGIN + "/guru/beranda"} className={buttonClass({variant:"primary",size:"lg",block:true})}>Buka dasbor pendiri</a>
      <Link href="/junior" prefetch={false} className={buttonClass({variant:"quiet",block:true})}>Tetap di Junior</Link>
      <JuniorLogout />
    </div>
  </Card></main>;
}
