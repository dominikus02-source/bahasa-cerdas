import Image from "next/image";
import Link from "next/link";
import styles from "./landing.module.css";

export function JuniorBrand() {
  return <Link href="/" className={styles.brand} aria-label="Junior dari BahasaCerdas, beranda">
    <Image src="/brand/bc2026-icon.png" alt="" width={44} height={44} />
    <div><strong>Junior</strong><span>dari BahasaCerdas</span></div>
  </Link>;
}
