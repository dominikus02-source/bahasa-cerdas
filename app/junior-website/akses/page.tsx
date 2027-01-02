import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { juniorDomainAccess } from "@/lib/supabase/server";
import { BC_ORIGIN, JUNIOR_LOGIN, JUNIOR_MFA, JUNIOR_TEACHER_HOME } from "@/lib/arena-junior/domain";
import { JuniorBrand } from "../brand";
import { JuniorLogout } from "./logout";
import styles from "../landing.module.css";

const text = {
  senior: ["Lanjut ke Arena", "Jenjang SMP atau SMA telah terverifikasi. Buka Arena reguler dengan akun BahasaCerdas yang sama."],
  consent: ["Bersama pendamping", "Akses murid memerlukan persetujuan orang tua atau wali yang masih berlaku. Minta bantuan guru atau pendamping."],
  class: ["Kelas perlu diperiksa", "Kelas aktif saat ini belum dapat dipastikan. Guru atau pendamping dapat membantu memeriksa kelasmu."],
  closed: ["Junior sedang disiapkan", "Kelas telah dikenali. Akses murid belum dibuka pada tahap pratinjau ini."],
  role: ["Junior sedang disiapkan", "Pratinjau pendiri belum tersedia untuk akun ini. Gunakan BahasaCerdas untuk kebutuhan guru atau orang dewasa."],
} as const;

export default async function JuniorAccessPage() {
  const access = await juniorDomainAccess();
  if (access === "teacher") redirect(JUNIOR_TEACHER_HOME);
  if (access === "founder" || access === "student") redirect("/junior");
  if (access === "anonymous") redirect(JUNIOR_LOGIN + "?periksa=1");
  if (access === "mfa") redirect(JUNIOR_MFA);
  const copy = text[access];
  return <main className={styles.center} id="main-content"><Card variant="surface" className={styles.signCard}>
    <JuniorBrand /><h1>{copy[0]}</h1><p>{copy[1]}</p>
    <div className="mt-6 grid gap-3">
      {access === "senior" || access === "role" ? <a href={BC_ORIGIN + (access === "senior" ? "/arena" : "")} className={buttonClass({variant:"primary",block:true,size:"lg"})}>Buka BahasaCerdas</a> : null}
      <JuniorLogout />
    </div>
  </Card></main>;
}
