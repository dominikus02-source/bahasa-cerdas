import Image from "next/image";

/** Logo resmi JUMPA. Dipakai di kepala halaman yang menampilkan merek. */
export default function JumpaLogo({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <Image
      src="/jumpa/jumpa_logo.png"
      alt="Logo JUMPA"
      width={size}
      height={size}
      className={`jumpa-logo ${className}`.trim()}
    />
  );
}
