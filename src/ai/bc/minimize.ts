// Minimisasi khusus percakapan NARA. Bukan anonimisasi lengkap teks bebas.
const learningFields = new Set(["skill", "level", "streak", "aktivitas"]);

const teacherCounts = new Set(["kelas", "murid", "karya", "penugasan"]);

export function learningContextOnly<T extends { key: string }>(items: T[], role: string): T[] {
  return items.filter(item => learningFields.has(item.key) || (role === "teacher" && teacherCounts.has(item.key)));
}

export function maskNaraText(text: string): string {
  return text
    .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, "[email]")
    .replace(/(?<!\d)\d(?:[ .-]?\d){15}(?!\d)/g, "[nomor identitas]")
    .replace(/(?<!\d)(?:\+?62[ .-]?|0)8[1-9](?:[ .-]?\d){6,12}(?!\d)/g, "[nomor HP]");
}

export function maskNaraHistory<R extends string>(messages: { role: R; content: string }[]) {
  return messages.map(({ role, content }) => ({ role, content: maskNaraText(content) }));
}
