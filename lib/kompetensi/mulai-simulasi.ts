/**
 * Aturan mulai simulasi UKBI/TKA.
 * Pratinjau tidak membuat sesi. Jam hanya jalan setelah Mulai.
 * Sesi yang sudah berjalan memakai expiresAt yang lama.
 */

export type ResumeGate = "none" | "replay" | "expired" | "completed";

export function snapshotPunyaSoal(sections: unknown): boolean {
  if (!Array.isArray(sections)) return false;
  return sections.some((section) => {
    if (!section || typeof section !== "object") return false;
    const questions = (section as { questions?: unknown }).questions;
    return Array.isArray(questions) && questions.length > 0;
  });
}

export function mulaiBaru(gate: ResumeGate): boolean {
  return gate === "expired" || gate === "completed";
}

export function resumeGate(
  existing: { status: string; expiresAt: Date | null } | null,
  now: Date
): ResumeGate {
  if (!existing) return "none";
  if (existing.status === "COMPLETED") return "completed";
  if (existing.status === "IN_PROGRESS") {
    if (existing.expiresAt && existing.expiresAt.getTime() < now.getTime()) return "expired";
    return "replay";
  }
  return "none";
}

export interface PaketRingkas {
  id: string;
  type: string;
  title: string;
  duration: number;
  totalQuestions: number | null;
  createdAt: Date;
}

export interface KartuPaket {
  id: string;
  track: string;
  label: string;
  packageTitle: string;
  questionCount: number;
  duration: number;
  paketId: string;
}

export function kartuDariPaket<T extends { id: string; label: string; track: string }>(
  pakets: PaketRingkas[],
  defs: Record<string, T>,
  trackOf: (type: string) => string
): KartuPaket[] {
  const sudah = new Set<string>();
  const keluar: KartuPaket[] = [];
  const urut = [...pakets].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  for (const paket of urut) {
    const track = trackOf(paket.type);
    const def = defs[track];
    if (!def) continue;
    if ((paket.totalQuestions ?? 0) <= 0) continue;
    const pertama = !sudah.has(track);
    sudah.add(track);
    keluar.push({
      id: pertama ? def.id : `${def.id}-${paket.id}`,
      track,
      label: def.label,
      packageTitle: paket.title,
      questionCount: paket.totalQuestions ?? 0,
      duration: paket.duration,
      paketId: paket.id,
    });
  }
  return keluar;
}
