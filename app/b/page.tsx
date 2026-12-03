import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { normalisasiKodeBuku } from "@/lib/buku/audio";

export default async function CariAudio({ searchParams }: {
  searchParams: Promise<{ kode?: string | string[] }>;
}) {
  const { kode: input } = await searchParams;
  const kode = normalisasiKodeBuku(input);
  if (kode) redirect(`/b/${kode}`);
  return (
    <>
      <h1 className="text-bc-h1 font-semibold">Dengarkan dari bukumu</h1>
      <p className="text-bc-text-2">Pindai QR atau ketik kode yang tercetak di dekat aktivitas.</p>
      <form action="/b" method="get" className="grid gap-3">
        <label htmlFor="kode" className="font-semibold">Kode dari buku</label>
        <input id="kode" name="kode" autoComplete="off" maxLength={26} required
          className="min-h-12 w-full rounded-lg border border-bc-line bg-bc-field px-3 text-base focus-visible:ring-2 focus-visible:ring-bc-accent"
          placeholder="BC-K4-B1-03" aria-invalid={input !== undefined}
          aria-describedby={input === undefined ? undefined : "kode-error"} />
        {input !== undefined && <p id="kode-error" role="alert">Periksa penulisan kode di buku.</p>}
        <Button type="submit" variant="primary" size="lg">Cari audio</Button>
      </form>
    </>
  );
}
