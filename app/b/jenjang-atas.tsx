import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { getUser } from "@/lib/supabase/server";
import { describeQrEntry, findQrCode, infoCopy, resolveQrDestination, targetFor } from "@/lib/qr/resolve";

/** Kode Jelajah Kata dan Cakrawala Kata di halaman `/b/[kode]` yang sama dengan SD. */
export async function HalamanJenjangAtas({ mentah }: { mentah: string }) {
  const entry = findQrCode(mentah);
  if (!entry) notFound();

  const user = await getUser();
  const tujuan = resolveQrDestination(entry, user ? { role: user.role, isFounder: user.isFounder } : null);
  if (tujuan.kind !== "info") redirect(tujuan.href);

  const guruHref = targetFor(entry, "guru");
  const segera = infoCopy(entry).startsWith("Segera hadir");

  return (
    <>
      <p className="text-bc-text-2">{describeQrEntry(entry)}</p>
      <h1 className="text-bc-h1 break-words font-semibold">{entry.rule.label}</h1>
      {segera ? <Badge tone="info" className="self-start">Segera hadir</Badge> : null}
      <p role="status" className="rounded-lg bg-bc-surface-2 p-4">{infoCopy(entry)}</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/" className={buttonClass({ variant: "primary" })}>Ke Beranda</Link>
        {guruHref ? <Link href={guruHref} className={buttonClass({ variant: "secondary" })}>Halaman guru</Link> : null}
      </div>
      <p className="break-all text-sm">Kode: <code>{entry.kode}</code></p>
      <Link href="/b" className="underline">Cari kode lain</Link>
    </>
  );
}
