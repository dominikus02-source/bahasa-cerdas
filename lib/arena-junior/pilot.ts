/** Kandidat Arena Junior: khusus founder, gagal tertutup jika bendera tidak aktif. */
export type PilotGrade = "TK" | "K1" | "K2" | "K3" | "K4" | "K5" | "K6"
export const PILOT_GRADES: PilotGrade[] = ["TK", "K1", "K2", "K3", "K4", "K5", "K6"]
export const JUNIOR_PREVIEW_PATH = "/junior/pratinjau"

export function juniorPilotAllowed(user: { id: string; isFounder: boolean } | null | undefined, env: Record<string, string | undefined> = process.env) {
  return env.ARENA_JUNIOR_FOUNDER_PREVIEW_ENABLED === "true" && user?.isFounder === true && typeof user.id === "string" && user.id.length > 0
}

export function pilotGrade(value: unknown): PilotGrade {
  return typeof value === "string" && (PILOT_GRADES as string[]).includes(value) ? value as PilotGrade : "TK"
}

export const PILOT_LABELS: Record<PilotGrade, string> = {
  TK: "PAUD / TK", K1: "Kelas I", K2: "Kelas II", K3: "Kelas III",
  K4: "Kelas IV", K5: "Kelas V", K6: "Kelas VI",
}

export function pilotHref(grade: PilotGrade) {
  return JUNIOR_PREVIEW_PATH + "?jenjang=" + grade
}

export function pilotGames(grade: PilotGrade) {
  return {
    nalar: grade !== "TK" && grade !== "K5" && grade !== "K6",
    // PAUD/TK perlu stimulus konkret dan pendamping, bukan petunjuk abstrak.
    bermain: grade === "TK" ? null : grade === "K1" ? "mudah" as const
      : grade === "K2" || grade === "K3" ? "sedang" as const : "tantangan" as const,
  }
}

/** Separate developmental bands; the regular Arena stays VII–XII. */
export function pilotBand(grade: PilotGrade) {
  if (grade === "TK") return "PAUD/TK · prabaca bersama pendamping"
  if (grade === "K1" || grade === "K2" || grade === "K3") return "SD I–III · dasar literasi"
  return "SD IV–VI · membaca, menulis, dan bernalar"
}
