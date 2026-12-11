// Report view and download share the same filter contract and page-size ceiling.
export const MAX_REKAP_ROWS = 100;

export const SIM_STATUS = [
  "BELUM_DIKERJAKAN",
  "SEDANG_DIKERJAKAN",
  "MENUNGGU_PENILAIAN_AI",
  "AI_SELESAI_MENILAI",
  "MENUNGGU_PERSETUJUAN_GURU",
  "SELESAI",
] as const;

export type SimStatus = (typeof SIM_STATUS)[number];

export function parseSimStatus(raw: string | null): SimStatus | undefined {
  return SIM_STATUS.find((status) => status === raw);
}

export function displayRekapScore(
  status: SimStatus,
  score: number | null,
  percentage: number | null
): { score: number | null; percentage: number | null } {
  if (status === "BELUM_DIKERJAKAN" || status === "SEDANG_DIKERJAKAN" || score === null) {
    return { score: null, percentage: null };
  }
  return { score, percentage };
}
