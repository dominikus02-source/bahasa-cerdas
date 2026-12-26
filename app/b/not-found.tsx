import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { BukuIcon } from "./buku-ui";
export default function NotFoundAudio() {
  return (
    <Card variant="surface" as="section" className="bb-empty">
      <BukuIcon kategori="lainnya"/>
      <h1 className="text-bc-h1 font-bold">Kode belum ditemukan</h1>
      <p>Cocokkan kode dengan yang tercetak di buku.</p>
      <Link href="/b" className={buttonClass({variant:"primary",size:"lg"})}><ArrowLeft size={16} aria-hidden="true"/> Masukkan kode lagi</Link>
    </Card>
  );
}

