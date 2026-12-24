import Image from "next/image";
import { BRAND_ICON, BRAND_ICON_DARK } from "@/lib/brand";

/** Official local mark, selected for the shell surface theme. */
export function AdminBrandIcon() {
  return <span data-admin-brand aria-hidden="true" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-bc-icon bg-bc-surface">
    <Image src={BRAND_ICON_DARK} alt="" width={40} height={40} unoptimized className="h-9 w-9 object-contain dark:hidden" />
    <Image src={BRAND_ICON} alt="" width={40} height={40} unoptimized className="hidden h-9 w-9 object-contain dark:block" />
  </span>;
}
