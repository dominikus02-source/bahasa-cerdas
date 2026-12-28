import type { KodeBukuMenengah } from "./indeks-menengah";
import { cariKodeBukuMenengah } from "./indeks-menengah";
import { normalisasiKodeBuku } from "./audio";

type ActorBuku = { role: string; isFounder?: boolean };
const topik: Record<string,string> = {
  ARTIKEL:"artikel ilmiah populer", BERITA:"teks berita", CERITARAKYAT:"cerita rakyat", CERPEN:"cerpen", DESKRIPSI:"teks deskripsi", DISKUSI:"teks diskusi",
  DRAMA:"drama", EKSPLANASI:"teks eksplanasi", EKSPOSISI:"teks eksposisi", FANTASI:"cerita fantasi", LHO:"laporan hasil observasi", PERCOBAAN:"laporan percobaan",
  PERSUASIF:"teks persuasif", PIDATO:"pidato", PROSEDUR:"teks prosedur", PUISI:"puisi", PUISIRAKYAT:"puisi rakyat", TEKSSURAT:"surat", ULASAN:"teks ulasan",
  ANEKDOT:"anekdot", BIOGRAFI:"biografi", CERAMAH:"ceramah", EDITORIAL:"editorial", ESAI:"esai", HIKAYAT:"hikayat", ILMIAH:"karya ilmiah", LAMARAN:"surat lamaran pekerjaan", NEGOSIASI:"teks negosiasi", NOVEL:"novel",
};
const guruBab: Record<string,string> = {
  "BC-SMA10-LHO-BAB":"x-lho","BC-SMA10-ANEKDOT-BAB":"x-anekdot","BC-SMA10-NEGOSIASI-BAB":"x-negosiasi","BC-SMA10-HIKAYAT-BAB":"x-hikayat","BC-SMA10-BIOGRAFI-BAB":"x-biografi",
  "BC-SMA11-CERAMAH-BAB":"xi-ceramah","BC-SMA11-PROSEDUR-BAB":"xi-prosedur","BC-SMA11-ILMIAH-BAB":"xi-karya-ilmiah","BC-SMA11-EKSPLANASI-BAB":"xi-eksplanasi","BC-SMA11-DRAMA-BAB":"xi-drama",
  "BC-SMA12-LAMARAN-BAB":"xii-surat-lamaran","BC-SMA12-EDITORIAL-BAB":"xii-editorial","BC-SMA12-NOVEL-BAB":"xii-novel","BC-SMA12-ARTIKEL-BAB":"xii-artikel-ilmiah","BC-SMA12-ESAI-BAB":"xii-esai",
};
export function adalahNara(e:KodeBukuMenengah) {return e.aksi==="AI"||e.aksi==="NARA"}
export function promptNaraBuku(input:unknown, actor:ActorBuku|null, mode:"guru"|"murid") {
  const code=normalisasiKodeBuku(input);
  const e=cariKodeBukuMenengah(code);
  if(!actor || !e || !adalahNara(e))return "";
  if(mode==="guru"&&actor.role!=="GURU"&&!actor.isFounder)return "";
  if(mode==="murid"&&!["MURID","UMUM","GURU","ADMIN"].includes(actor.role))return "";
  const tema=topik[e.kode.split("-")[2]];
  if(!tema)return "";
  return mode==="guru"
    ? `Bantu saya memandu latihan buku kelas ${e.kelas} tentang ${tema}. Berikan satu contoh orisinal dan langkah umpan balik. Jangan tampilkan kunci penilaian resmi. Kode kegiatan: ${e.kode}.`
    : `Aku berlatih ${tema} untuk kelas ${e.kelas}. Bantu aku memperbaiki struktur, pilihan kata, dan kejelasan. Beri satu pertanyaan pemandu, tunggu jawabanku, dan jangan langsung memberi jawaban. Kode kegiatan: ${e.kode}.`;
}
const tipeKarya:Record<string,string>={PUISI:"PUISI",PUISIRAKYAT:"PANTUN",CERPEN:"CERPEN",FANTASI:"CERPEN",ANEKDOT:"ANEKDOT",ARTIKEL:"ARTIKEL",ILMIAH:"ARTIKEL",EDITORIAL:"OPINI",ESAI:"OPINI",DISKUSI:"OPINI",PERSUASIF:"OPINI",BERITA:"ARTIKEL",LHO:"ARTIKEL"};
export function handoffBuku(e:KodeBukuMenengah,actor:ActorBuku) {
  const guru=actor.role==="GURU"||Boolean(actor.isFounder);
  const murid=actor.role==="MURID"&&!actor.isFounder;
  if(adalahNara(e)&&(guru||murid||actor.role==="UMUM"||actor.role==="ADMIN"))return {
    href:`${guru?"/guru/ai-bc":"/arena/ai"}?buku=${encodeURIComponent(e.kode)}`,
    label:"Buka NARA dengan topik buku",
    note:"Draf pertanyaan disiapkan, kamu tetap memilih Kirim. Ini pendamping teks, bukan penilaian suara otomatis atau jawaban resmi.",
  };
  if(e.aksi==="KARYA"&&murid)return {
    href:`/murid/karya/tulis?type=${tipeKarya[e.kode.split("-")[2]]??"KARYA_BEBAS"}`,
    label:"Buka ruang Tulis Karya",
    note:"Gunakan petunjuk buku sebagai tugasmu. Penerbitan tetap melalui tinjauan dan aturan Karya; tidak ada unggahan atau publikasi otomatis.",
  };
  if(guru&&Object.hasOwn(guruBab,e.kode))return {
    href:`/guru/panduan-guru/${guruBab[e.kode]}`,
    label:"Buka Panduan Guru sesuai tema",
    note:"Panduan platform yang sudah ada untuk topik ini; nomor bab bisa berbeda dari edisi cetak. Hak materi guru dan PPT tidak berubah.",
  };
  if(murid&&["EVALUASI","UJI","SUMATIF"].includes(e.aksi??""))return {
    href:"/murid/tugasku",
    label:"Periksa tugas dari guru",
    note:"Kerjakan penilaian resmi hanya jika guru mengaktifkan tugas yang sesuai. Tautan ini bukan paket ujian QR yang otomatis tersedia.",
  };
  return null;
}
