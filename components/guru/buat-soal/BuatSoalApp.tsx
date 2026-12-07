"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Check, Library } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet } from "@/components/ui/modal";
import { SkeletonCard } from "@/components/ui/skeleton";
import { dariImporBerkas } from "@/lib/soal/import-adapter";
import { dariJawabanAiSoal, keBadanAiSoal, pesanGagalNara } from "@/lib/soal/nara-adapter";
import { kelasTersimpan, labelKelas } from "@/lib/kelas/nomor";
import { jenisSoal, simpanIsian } from "@/lib/soal/jenis";
import type { DrafSoal, JenisSoal } from "@/lib/soal/tinjau";
import LangkahBuat from "@/components/guru/buat-soal/LangkahBuat";
import LangkahPakai from "@/components/guru/buat-soal/LangkahPakai";
import LangkahTinjau from "@/components/guru/buat-soal/LangkahTinjau";

export type LayarPratinjau = "kosong" | "buat" | "tinjau" | "tinjau-kunci" | "pakai" | "bagikan";

type Langkah = "bank" | "buat" | "tinjau" | "pakai";
type Cara = "nara" | "berkas" | "ketik";

type SetRingkas = {
  id: string;
  title: string;
  kelas: string;
  topik: string | null;
  isPublic: boolean;
  _count?: { questions: number };
  creator?: { fullName: string | null };
};

type SetLengkap = SetRingkas & {
  questions: {
    id: string;
    text: string;
    type: string;
    options: string[];
    correctAnswer: string;
    explanation: string | null;
  }[];
};

function idBaru(): string {
  return globalThis.crypto.randomUUID();
}

function drafContoh(): DrafSoal[] {
  const pilihan = ["Kalimat efektif", "Kalimat rancu", "Kalimat majemuk", "Kalimat tunggal"];
  const isi: DrafSoal[] = [];
  for (let index = 0; index < 9; index += 1) {
    isi.push({
      clientId: `pg-${index}`,
      text: `Manakah kalimat yang efektif pada contoh ${index + 1}?`,
      type: "PILIHAN_GANDA",
      options: pilihan,
      correctAnswer: "0",
      explanation: "Kalimat efektif hemat dan jelas.",
    });
  }
  isi.push({
    clientId: "tanpa-kunci",
    text: "Manakah kalimat yang masih perlu kunci?",
    type: "PILIHAN_GANDA",
    options: pilihan,
    correctAnswer: "",
    explanation: "",
  });
  isi.push({
    clientId: "bs-1",
    text: "Kalimat 'Para hadirin dipersilakan duduk' sudah efektif.",
    type: "BENAR_SALAH",
    options: ["Benar", "Salah"],
    correctAnswer: "1",
    explanation: "Kata para dan hadirin bertumpuk.",
  });
  isi.push({
    clientId: "bs-2",
    text: "Tanda titik dipakai di akhir kalimat berita.",
    type: "BENAR_SALAH",
    options: ["Benar", "Salah"],
    correctAnswer: "0",
    explanation: "Kalimat berita diakhiri titik.",
  });
  return isi;
}

function dariSet(set: SetLengkap): DrafSoal[] {
  return set.questions.map((soal) => ({
    clientId: soal.id,
    id: soal.id,
    text: soal.text,
    type: jenisSoal(soal.type),
    options: soal.options,
    correctAnswer: soal.correctAnswer,
    explanation: soal.explanation ?? "",
  }));
}

export type ContohJenis = "pilihan" | "benar" | "isian" | "jodoh";

function drafContohJenis(contoh: ContohJenis): DrafSoal[] {
  if (contoh === "benar") {
    return [{ clientId: "bs-1", text: "Kalimat berita diakhiri tanda titik.", type: "BENAR_SALAH", options: ["Benar", "Salah"], correctAnswer: "0", explanation: "Kalimat berita diakhiri titik." }];
  }
  if (contoh === "isian") {
    return [{ clientId: "is-1", text: "Sinonim kata indah adalah...", type: "ISIAN_SINGKAT", options: [], correctAnswer: simpanIsian(["cantik", "elok"]), explanation: "Keduanya bermakna sama." }];
  }
  if (contoh === "jodoh") {
    return [{ clientId: "jd-1", text: "Jodohkan istilah dengan maknanya.", type: "MENJODOHKAN", options: ["Sinonim", "Antonim"], correctAnswer: simpanIsian(["Persamaan makna", "Lawan makna"]), explanation: "Sinonim sama, antonim berlawanan." }];
  }
  return [{ clientId: "pg-1", text: "Manakah kalimat yang efektif?", type: "PILIHAN_GANDA", options: ["Kalimat efektif", "Kalimat rancu", "Kalimat majemuk", "Kalimat tunggal"], correctAnswer: "0", explanation: "Kalimat efektif hemat dan jelas." }];
}

export default function BuatSoalApp({ pratinjau, contoh, ketik }: { pratinjau?: LayarPratinjau; contoh?: ContohJenis; ketik?: boolean }) {
  const router = useRouter();
  const contohAwal = useMemo(() => drafContoh(), []);
  const [langkah, setLangkah] = useState<Langkah>(ketik || pratinjau === "buat" ? "buat" : pratinjau === "tinjau" || pratinjau === "tinjau-kunci" ? "tinjau" : pratinjau === "pakai" || pratinjau === "bagikan" ? "pakai" : "bank");
  const [memuat, setMemuat] = useState(!pratinjau);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [setSaya, setSetSaya] = useState<SetRingkas[]>([]);
  const [publik, setPublik] = useState<SetRingkas[]>([]);
  const [lembarSalin, setLembarSalin] = useState(false);
  const [dialogBagikan, setDialogBagikan] = useState(pratinjau === "bagikan");
  const [setId, setSetId] = useState<string | null>(pratinjau === "pakai" || pratinjau === "bagikan" ? "pratinjau" : null);
  const [judul, setJudul] = useState(pratinjau && pratinjau !== "kosong" && pratinjau !== "buat" ? "Latihan kalimat efektif" : "");
  const [kelas, setKelas] = useState("7");
  const [materi, setMateri] = useState(pratinjau ? "Kalimat efektif" : "");
  const [jenis, setJenis] = useState<JenisSoal>(contoh === "benar" ? "BENAR_SALAH" : contoh === "isian" ? "ISIAN_SINGKAT" : contoh === "jodoh" ? "MENJODOHKAN" : "PILIHAN_GANDA");
  const [cara, setCara] = useState<Cara>(ketik ? "ketik" : "nara");
  const [jumlah, setJumlah] = useState(10);
  const [asal, setAsal] = useState<"AI" | "MANUAL">("MANUAL");
  const [isPublic, setIsPublic] = useState(false);
  const [tab, setTab] = useState<"murid" | "kunci">(pratinjau === "tinjau-kunci" ? "kunci" : "murid");
  const [soal, setSoal] = useState<DrafSoal[]>(contoh && pratinjau !== "buat" && pratinjau !== "kosong" ? drafContohJenis(contoh) : pratinjau === "tinjau" || pratinjau === "tinjau-kunci" || pratinjau === "pakai" || pratinjau === "bagikan" ? contohAwal : []);

  useEffect(() => {
    if (pratinjau) return;
    let batal = false;
    (async () => {
      try {
        const [bank, grup] = await Promise.all([
          fetch("/api/guru/soal-set").then((res) => res.json()),
          fetch("/api/group").then((res) => res.json()),
        ]);
        if (batal) return;
        if (Array.isArray(bank.data)) setSetSaya(bank.data);
        const nilai = Array.isArray(grup.groups)
          ? grup.groups.map((item: { grade?: string | null }) => kelasTersimpan(item.grade)).filter(Boolean)
          : [];
        if (nilai[0]) setKelas(nilai[0]);
      } catch {
        if (!batal) setGalat("Bank soal belum termuat. Muat ulang halaman.");
      } finally {
        if (!batal) setMemuat(false);
      }
    })();
    return () => {
      batal = true;
    };
  }, [pratinjau]);

  function mulaiBaru() {
    setGalat(null);
    setSetId(null);
    setJudul("");
    setSoal([]);
    setIsPublic(false);
    setAsal("MANUAL");
    setLangkah("buat");
  }

  function bukaDraf(berikut: DrafSoal[], meta: { id?: string | null; judul?: string; kelas?: string; materi?: string; publik?: boolean; asal?: "AI" | "MANUAL" }) {
    setSoal(berikut);
    if (meta.id !== undefined) setSetId(meta.id);
    if (meta.judul !== undefined) setJudul(meta.judul);
    if (meta.kelas) setKelas(kelasTersimpan(meta.kelas));
    if (meta.materi !== undefined) setMateri(meta.materi);
    if (meta.publik !== undefined) setIsPublic(meta.publik);
    if (meta.asal) setAsal(meta.asal);
    setTab("murid");
    setGalat(null);
    setLangkah("tinjau");
  }

  async function bukaSet(id: string) {
    setSibuk(true);
    setGalat(null);
    try {
      const res = await fetch(`/api/guru/soal-set/${id}`);
      const data = await res.json();
      if (!res.ok || !data.set) {
        setGalat(data.error ?? "Paket belum bisa dibuka.");
        return;
      }
      const set = data.set as SetLengkap;
      bukaDraf(dariSet(set), { id: set.id, judul: set.title, kelas: set.kelas, materi: set.topik ?? "", publik: set.isPublic });
    } catch {
      setGalat("Paket belum bisa dibuka.");
    } finally {
      setSibuk(false);
    }
  }

  async function buatNara() {
    if (pratinjau) {
      bukaDraf(contoh ? drafContohJenis(contoh) : contohAwal, { id: null, judul: judul || materi, asal: "AI" });
      return;
    }
    setSibuk(true);
    setGalat(null);
    try {
      const res = await fetch("/api/ai/soal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(keBadanAiSoal({ materi, kelas, jenis, jumlah })),
      });
      const data: unknown = await res.json();
      if (!res.ok) {
        setGalat(pesanGagalNara(res.status, data));
        return;
      }
      const hasil = dariJawabanAiSoal(data, jenis);
      if (hasil.peringatan) {
        setGalat(hasil.peringatan);
        return;
      }
      bukaDraf(hasil.soal, { id: null, judul: judul || `Soal ${materi}`, asal: "AI" });
    } catch {
      setGalat("NARA belum bisa membuat soal. Coba lagi.");
    } finally {
      setSibuk(false);
    }
  }

  async function unggah(berkas: File) {
    if (pratinjau) {
      bukaDraf(contoh ? drafContohJenis(contoh) : contohAwal, { id: null, judul: judul || berkas.name.replace(/\.[^.]+$/, ""), asal: "MANUAL" });
      return;
    }
    setSibuk(true);
    setGalat(null);
    try {
      const badan = new FormData();
      badan.set("file", berkas);
      const res = await fetch("/api/main-bersama/teacher/import-document", { method: "POST", body: badan });
      const data: unknown = await res.json();
      if (!res.ok) {
        const pesan = data && typeof data === "object" && "error" in data ? String((data as { error: unknown }).error) : "Berkas belum terbaca.";
        setGalat(pesan);
        return;
      }
      const hasil = dariImporBerkas(data);
      if (hasil.soal.length === 0) {
        setGalat(hasil.peringatan[0] ?? "Tidak ada soal pilihan yang terbaca.");
        return;
      }
      if (hasil.peringatan.length > 0) setGalat(hasil.peringatan[0]);
      bukaDraf(hasil.soal, { id: null, judul: judul || berkas.name.replace(/\.[^.]+$/, ""), asal: "MANUAL" });
    } catch {
      setGalat("Berkas belum terbaca.");
    } finally {
      setSibuk(false);
    }
  }

  async function muatPublik() {
    setLembarSalin(true);
    if (pratinjau) {
      setPublik([{ id: "publik-1", title: "Puisi kelas 8", kelas: "8", topik: "Puisi", isPublic: true, _count: { questions: 8 }, creator: { fullName: "Guru Bahasa" } }]);
      return;
    }
    setSibuk(true);
    try {
      const res = await fetch("/api/guru/soal-set?scope=publik");
      const data = await res.json();
      setPublik(Array.isArray(data.data) ? data.data : []);
    } catch {
      setGalat("Bank publik belum termuat.");
    } finally {
      setSibuk(false);
    }
  }

  async function salin(id: string) {
    if (pratinjau) {
      setLembarSalin(false);
      bukaDraf(contoh ? drafContohJenis(contoh) : contohAwal, { id: "salinan", judul: "Salinan puisi", publik: false });
      return;
    }
    setSibuk(true);
    setGalat(null);
    try {
      const res = await fetch(`/api/guru/soal-set/${id}/salin`, { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.set) {
        setGalat(data.error ?? "Soal belum tersalin.");
        return;
      }
      const set = data.set as SetLengkap;
      setSetSaya((prev) => [{ ...set, _count: set._count }, ...prev]);
      setLembarSalin(false);
      bukaDraf(dariSet(set), { id: set.id, judul: set.title, kelas: set.kelas, materi: set.topik ?? "", publik: false, asal: "MANUAL" });
    } catch {
      setGalat("Soal belum tersalin.");
    } finally {
      setSibuk(false);
    }
  }

  async function simpan() {
    if (pratinjau) {
      setSetId("pratinjau");
      setLangkah("pakai");
      return;
    }
    setSibuk(true);
    setGalat(null);
    const badan = {
      title: (judul || materi || "Soal baru").slice(0, 120),
      kelas,
      topik: materi,
      asal,
      questions: soal.map((item) => ({
        ...(item.id ? { id: item.id } : {}),
        text: item.text,
        type: item.type,
        options: item.options,
        correctAnswer: item.correctAnswer,
        explanation: item.explanation,
      })),
    };
    try {
      const res = await fetch(setId ? `/api/guru/soal-set/${setId}/isi` : "/api/guru/soal-set/simpan", {
        method: setId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(badan),
      });
      const data = await res.json();
      if (!res.ok || !data.set) {
        setGalat(data.error ?? "Soal belum tersimpan.");
        return;
      }
      const set = data.set as SetLengkap;
      setSetId(set.id);
      setIsPublic(set.isPublic);
      setSoal(dariSet(set));
      setSetSaya((prev) => {
        const lain = prev.filter((item) => item.id !== set.id);
        return [{ ...set, _count: set._count }, ...lain];
      });
      setLangkah("pakai");
    } catch {
      setGalat("Soal belum tersimpan.");
    } finally {
      setSibuk(false);
    }
  }

  async function kirim(jenisKirim: "LATIHAN" | "TUGAS" | "UJIAN") {
    if (!setId || pratinjau) return;
    setSibuk(true);
    setGalat(null);
    try {
      const res = await fetch(`/api/guru/soal-set/${setId}/kirim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jenis: jenisKirim }),
      });
      const data = await res.json();
      if (!res.ok || !data.quizId) {
        setGalat(data.error ?? "Kuis belum dibuat.");
        return;
      }
      router.push(`/guru/kuis/${data.quizId}/assign`);
    } catch {
      setGalat("Kuis belum dibuat.");
    } finally {
      setSibuk(false);
    }
  }

  async function ubahPublik() {
    if (pratinjau) {
      setIsPublic((nilai) => !nilai);
      setDialogBagikan(false);
      return;
    }
    if (!setId) return;
    setSibuk(true);
    setGalat(null);
    try {
      const berikutnya = !isPublic;
      const res = await fetch(`/api/guru/soal-set/${setId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublic: berikutnya }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGalat(data.error ?? "Akses paket belum berubah.");
        return;
      }
      setIsPublic(Boolean(data.set?.isPublic));
      setDialogBagikan(false);
    } catch {
      setGalat("Akses paket belum berubah.");
    } finally {
      setSibuk(false);
    }
  }

  const langkahIndex = langkah === "buat" ? 0 : langkah === "tinjau" ? 1 : langkah === "pakai" ? 2 : -1;

  return (
    <div className="dark">
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5 rounded-bc-card bg-bc-bg p-4 text-bc-text shadow-bc-depth sm:p-6">
        <PageHeader
          eyebrow="BahasaCerdas"
          title="Buat soal"
          description="Hanya kamu yang bisa melihatnya."
          icon={<BookOpen size={22} />}
        />

        {langkah !== "bank" ? (
          <ol className="grid grid-cols-3 gap-2">
            {["Buat soal", "Tinjau & simpan", "Pakai"].map((label, index) => {
              const aktif = index === langkahIndex;
              const selesai = index < langkahIndex;
              return (
                <li key={label}>
                  <button
                    type="button"
                    aria-current={aktif ? "step" : undefined}
                    aria-disabled={!aktif && !selesai}
                    onClick={() => {
                      if (!selesai) return;
                      setLangkah(index === 0 ? "buat" : "tinjau");
                    }}
                    className={`flex min-h-11 w-full flex-col items-center gap-1 rounded-bc-ctl border px-1 py-2 text-center ${aktif ? "border-transparent bg-bc-brand text-bc-on-brand" : selesai ? "border-bc-line bg-bc-surface text-bc-text" : "border-bc-line bg-bc-surface-2 text-bc-text"}`}
                  >
                    <span className={`inline-flex h-5 items-center justify-center text-xs font-bold ${aktif ? "" : "text-bc-accent"}`}>
                      {selesai ? <Check size={16} aria-hidden="true" /> : index + 1}
                    </span>
                    <span className="text-xs font-semibold leading-tight sm:text-sm">{label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        ) : null}

        {memuat ? <SkeletonCard /> : null}

        {!memuat && langkah === "bank" && setSaya.length === 0 ? (
          <EmptyState
            icon={<Library size={26} />}
            title="Bank soalmu masih kosong"
            description="Buat soal pertamamu. Hanya kamu yang bisa melihatnya."
            action={<Button type="button" variant="primary" onClick={mulaiBaru}>Mulai buat soal</Button>}
          />
        ) : null}

        {!memuat && langkah === "bank" && setSaya.length > 0 ? (
          <div className="flex flex-col gap-3">
            <Button type="button" variant="primary" onClick={mulaiBaru}>Mulai buat soal</Button>
            {setSaya.map((item) => (
              <article key={item.id} className="flex min-w-0 flex-col gap-2 rounded-bc-card border border-bc-line bg-bc-surface p-4 shadow-bc-1 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h2 className="break-words text-base font-bold text-bc-text">{item.title}</h2>
                  <p className="text-sm text-bc-text-2">
                    {item._count?.questions ?? 0} soal · {labelKelas(item.kelas)} · {item.isPublic ? "Publik" : "Pribadi"}
                  </p>
                </div>
                <Button type="button" variant="secondary" onClick={() => bukaSet(item.id)}>Tinjau</Button>
              </article>
            ))}
          </div>
        ) : null}

        {langkah === "buat" ? (
          <LangkahBuat
            kelas={kelas}
            materi={materi}
            jenis={jenis}
            cara={cara}
            jumlah={jumlah}
            judul={judul}
            sibuk={sibuk}
            galat={galat}
            adaSoal={soal.length > 0}
            onKelas={setKelas}
            onMateri={setMateri}
            onJenis={setJenis}
            onCara={setCara}
            onJumlah={setJumlah}
            onJudul={setJudul}
            onNara={buatNara}
            onBerkas={unggah}
            onSalin={muatPublik}
            onLanjut={() => { setGalat(null); setLangkah("tinjau"); }}
            onTambah={(baru) => {
              setSoal((prev) => [...prev, { clientId: idBaru(), text: baru.text, type: jenis, options: baru.options, correctAnswer: baru.correctAnswer, explanation: baru.explanation }]);
              setAsal("MANUAL");
              setGalat(null);
            }}
          />
        ) : null}

        {langkah === "tinjau" ? (
          <LangkahTinjau
            soal={soal}
            tab={tab}
            menyimpan={sibuk}
            galat={galat}
            onTab={setTab}
            onTeks={(clientId, nilai) => setSoal((prev) => prev.map((item) => item.clientId === clientId ? { ...item, text: nilai } : item))}
            onKunci={(clientId, indeks) => setSoal((prev) => prev.map((item) => item.clientId === clientId ? { ...item, correctAnswer: String(indeks) } : item))}
            onUbah={(clientId, ubah) => setSoal((prev) => prev.map((item) => item.clientId === clientId ? { ...item, ...ubah } : item))}
            onPembahasan={(clientId, nilai) => setSoal((prev) => prev.map((item) => item.clientId === clientId ? { ...item, explanation: nilai } : item))}
            onHapus={(clientId) => setSoal((prev) => prev.filter((item) => item.clientId !== clientId))}
            onSimpan={simpan}
            onKembali={() => setLangkah("buat")}
          />
        ) : null}

        {langkah === "pakai" && setId ? (
          <LangkahPakai
            judul={judul || "Paket soal"}
            catatanMain={soal.every((item) => item.type === "MENJODOHKAN") ? "Menjodohkan belum bisa dimainkan di Main Bersama." : soal.some((item) => item.type === "MENJODOHKAN") ? "Soal menjodohkan dilewati di Main Bersama." : null}
            mainMati={soal.length > 0 && soal.every((item) => item.type === "MENJODOHKAN")}
            isPublic={isPublic}
            mengirim={sibuk}
            galat={galat}
            dialogTerbuka={dialogBagikan}
            onKirim={kirim}
            onMain={() => {
              if (pratinjau || soal.every((item) => item.type === "MENJODOHKAN")) return;
              router.push(`/guru/game/main-bersama?paket=${setId}`);
            }}
            onMintaBagikan={() => setDialogBagikan(true)}
            onTutupBagikan={() => setDialogBagikan(false)}
            onKonfirmasiBagikan={ubahPublik}
            onKembali={() => setLangkah("tinjau")}
          />
        ) : null}

        <Sheet
          isOpen={lembarSalin}
          onClose={() => setLembarSalin(false)}
          title="Salin dari bank"
          description="Kamu mendapat salinan pribadi. Paket asal tidak berubah."
        >
          <div className="flex flex-col gap-3">
            {publik.length === 0 ? <p className="text-sm text-bc-text-2">Belum ada soal publik.</p> : null}
            {publik.map((item) => (
              <div key={item.id} className="flex min-w-0 flex-col gap-2 rounded-bc-ctl border border-bc-line p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="break-words font-semibold text-bc-text">{item.title}</p>
                  <p className="text-sm text-bc-text-3">{item.creator?.fullName || "Guru"} · {item._count?.questions ?? 0} soal</p>
                </div>
                <Button type="button" variant="secondary" loading={sibuk} onClick={() => salin(item.id)}>Salin</Button>
              </div>
            ))}
          </div>
        </Sheet>
      </div>
    </div>
  );
}
