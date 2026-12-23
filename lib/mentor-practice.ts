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

export function mentorPractice(skill: unknown) {
  const id = typeof skill === "string" && hasSkill(skill) ? skill : "READING";
  const [question, hint, check] = practice[id];
  return { title: SKILLS[id], question, hint, check };
}

export function lessonPath(value: unknown) {
  if (typeof value !== "string" || !/^\/(arena|murid)(?:\/|$|\?)/.test(value) || /[\\\s]/.test(value)) return "/arena/jalur-cerdas";
  try {
    const url = new URL(value, "https://www.bahasacerdas.com");
    if (/^\/(arena|murid)(?:\/|$)/.test(url.pathname)) return value;
  } catch { /* Pilih jalur utama jika tautan rusak. */ }
  return "/arena/jalur-cerdas";
}
