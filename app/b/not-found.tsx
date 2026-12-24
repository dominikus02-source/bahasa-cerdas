import Link from "next/link";
export default function NotFoundAudio() {
  return (
    <>
      <h1 className="text-bc-h1 font-semibold">Kode belum ditemukan</h1>
      <p>Cocokkan kode dengan yang tercetak di buku.</p>
      <Link href="/b" className="underline">Masukkan kode lagi</Link>
    </>
  );
}
