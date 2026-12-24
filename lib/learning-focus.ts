import { hasSkill, SKILLS, type SkillId } from "./question-metadata/taxonomy";

const tasks: Record<SkillId, [string, string, string]> = {
  READING: ["Temukan gagasan utama sebuah bacaan di AKSARA. Kalimat mana yang mendukungnya?", "Tulis tanggapan singkat. Sertakan satu bukti dari bacaan.", "OPINI"],
  WRITING: ["Baca pembuka sebuah cerita. Apa yang membuatmu ingin membaca lebih jauh?", "Buka ceritamu dengan sebuah kejadian. Tunjukkan perasaan tokoh lewat tindakannya.", "CERPEN"],
  LISTENING: ["Minta teman membacakan satu paragraf dari AKSARA. Simak tanpa melihat teksnya.", "Tulis kembali inti yang kamu dengar. Cocokkan dua rincian dengan teks asli.", "ARTIKEL"],
  SPEAKING: ["Pilih satu pendapat dari AKSARA. Jelaskan secara lisan mengapa kamu setuju atau tidak.", "Catat pendapat dan alasanmu. Bacakan lagi tanpa melihat catatan.", "OPINI"],
  VOCABULARY: ["Cari satu kata yang belum kamu kenal di AKSARA. Tebak artinya dari kalimat di sekitarnya.", "Gunakan kata itu dalam cerita baru. Beri petunjuk agar pembaca bisa menebak maknanya.", "CERPEN"],
  GRAMMAR: ["Pilih satu kalimat panjang dari AKSARA. Bagian mana yang bisa dihapus tanpa mengubah makna?", "Tulis ulang dengan bahasamu sendiri. Bandingkan siapa yang melakukan apa pada kedua versi.", "ARTIKEL"],
  LITERATURE: ["Pilih satu ungkapan di AKSARA yang membuatmu membayangkan bunyi atau warna.", "Tulis puisi empat baris tentang tempat yang kamu kenal. Hadirkan satu bunyi dan satu warna.", "PUISI"],
};

export function validFocus(value: unknown) {
  return typeof value === "string" && hasSkill(value) ? value : null;
}

export function focusTask(skill: SkillId) {
  const [read, write, type] = tasks[skill];
  return {
    read, write, type,
    prompt: `Aku berlatih ${SKILLS[skill].toLowerCase()}. ${read} Ajukan satu pertanyaan pemandu dan tunggu jawabanku. Jangan langsung memberi jawaban.`,
  };
}
