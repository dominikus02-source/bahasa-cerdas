import { hasSkill, SKILLS, type SkillId } from "./question-metadata/taxonomy";

const practice: Record<SkillId, [string, string, string]> = {
  READING: ["Setiap sore, Lani mengisi mangkuk di teras. Seekor kucing datang saat mendengar langkahnya. Menurutmu, mengapa kucing itu datang?", "Hubungkan bunyi langkah dengan kebiasaan Lani.", "Apakah jawabanmu memuat dugaan dan satu petunjuk dari cerita?"],
  WRITING: ["Tulis dua kalimat tentang suasana sebelum hujan tanpa memakai kata ‘hujan’.", "Coba mulai dari perubahan warna langit atau suara di sekitar rumah.", "Baca kembali. Bisakah pembaca membayangkan tempat dan suasananya?"],
  LISTENING: ["Minta teman membacakan dua kalimat dari buku. Tutup bukunya, lalu ceritakan kembali inti yang kamu dengar.", "Ingat siapa yang dibicarakan dan apa yang terjadi.", "Bandingkan dengan bacaan asli. Adakah informasi penting yang terlewat?"],
  SPEAKING: ["Ceritakan tempat favoritmu selama setengah menit. Jelaskan mengapa kamu menyukainya.", "Mulai dengan nama tempatnya, lalu ceritakan satu kenangan.", "Apakah pendengarmu bisa menyebutkan tempat itu dan alasanmu?"],
  GRAMMAR: ["Perbaiki kalimat ini agar lebih hemat. “Para siswa-siswa sedang membaca buku.”", "Ada dua penanda jamak. Pertahankan salah satunya.", "Coba baca kalimatmu tanpa ‘para’ atau tanpa pengulangan kata. Apakah maknanya tetap sama?"],
  VOCABULARY: ["“Setelah mendengar kabar itu, wajah Ibu berseri.” Cari kata lain untuk mengganti ‘berseri’.", "Bayangkan ekspresi Ibu ketika mendengar kabar baik.", "Masukkan kata pilihanmu. Apakah suasananya masih sama?"],
  LITERATURE: ["“Angin mengetuk jendela kamarku.” Apa yang membuat kalimat ini terasa hidup?", "Cari tindakan yang biasanya dilakukan manusia.", "Jelaskan perbedaan kesan antara ‘angin bertiup’ dan ‘angin mengetuk’."],
};

const transfer: Record<SkillId, [string, string, string, number, string]> = {
  READING: ["Rina melipat payung basah dan mengelap sepatunya di depan pintu. Apa yang paling mungkin terjadi?", "Rina baru pulang saat hujan.", "Rina sedang menjemur pakaian.", 0, "Payung basah dan sepatu yang perlu dilap mendukung dugaan bahwa Rina baru melewati hujan."],
  WRITING: ["Kalimat mana yang membantu pembaca membayangkan suasana pasar?", "Pasar itu sangat ramai.", "Suara tawar-menawar bersahutan di antara derit gerobak.", 1, "Bunyi percakapan dan gerobak membuat suasana terasa lebih nyata."],
  LISTENING: ["Temanmu membacakan pengumuman perubahan jadwal. Apa yang perlu kamu catat lebih dulu?", "Nama pembaca dan warna bajunya.", "Kegiatan, waktu lama, dan waktu pengganti.", 1, "Ketiga informasi itu membantumu menyampaikan perubahan jadwal secara tepat."],
  SPEAKING: ["Pembukaan mana yang langsung menyampaikan tujuan ajakan?", "Mari kita kurangi sampah dengan membawa botol minum sendiri.", "Aku ingin berbicara sebentar tentang banyak hal.", 0, "Pendengar langsung mengetahui tindakan yang diharapkan dan tujuannya."],
  GRAMMAR: ["Kalimat mana yang lebih hemat?", "Para peserta berbaris di halaman.", "Para peserta-peserta berbaris di halaman.", 0, "Kata para sudah menunjukkan jumlah jamak."],
  VOCABULARY: ["“Sari menatap panggung dengan mata berbinar.” Bagaimana perasaan Sari?", "Kecewa", "Antusias", 1, "Kata berbinar menggambarkan sorot mata yang cerah dan bersemangat."],
  LITERATURE: ["Kalimat mana yang memakai personifikasi?", "Kabut merangkul desa sepanjang pagi.", "Kabut tebal menutupi desa.", 0, "Merangkul adalah tindakan manusia yang dilekatkan pada kabut."],
};

export function mentorPractice(skill: unknown) {
  const id = typeof skill === "string" && hasSkill(skill) ? skill : "READING";
  const [question, hint, check] = practice[id];
  const [prompt, first, second, answer, reason] = transfer[id];
  return { title: SKILLS[id], question, hint, check, transfer: { prompt, options: [first, second], answer, reason } };
}

export function lessonPath(value: unknown) {
  if (typeof value !== "string" || !/^\/(arena|murid)(?:\/|$|\?)/.test(value) || /[\\\s]/.test(value)) return "/arena/jalur-cerdas";
  try {
    const url = new URL(value, "https://www.bahasacerdas.com");
    if (/^\/(arena|murid)(?:\/|$)/.test(url.pathname)) return value;
  } catch { /* Pilih jalur utama jika tautan rusak. */ }
  return "/arena/jalur-cerdas";
}
