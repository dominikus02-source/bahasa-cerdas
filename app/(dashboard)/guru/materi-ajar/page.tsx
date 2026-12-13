import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { aksesRakFounder } from "@/lib/buku/founder-runtime";
import { rakFounderHref } from "@/lib/buku/founder-catalog";
import { RakBukuGuru } from "./rak-buku-guru";
import MateriAjarBank from "./materi-ajar-client";

export default async function MateriAjarPage() {
  const founder = await aksesRakFounder();
  return <>
    {founder ? <aside className="mb-4 rounded-xl border border-bc-border bg-bc-surface p-4">
      <Link href={rakFounderHref} className={buttonClass({variant:"primary"})} prefetch={false}>Rak Buku Saya</Link>
      <p className="mt-2 text-sm text-bc-text-2">Tinjau buku dan PPT sebagai founder, tanpa kode buku.</p>
    </aside> : <RakBukuGuru />}
    <MateriAjarBank/>
  </>;
}
