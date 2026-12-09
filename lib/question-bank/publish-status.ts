/**
 * Butir "blocked" tidak pernah masuk ujian.
 * Butir "needs-review" menunggu ahli sebelum dipakai sungguhan,
 * kecuali seed dijalankan dengan --include-needs-review.
 * Kolom reviewRecord.readyToActivate hanya rekomendasi tinjauan.
 * Seed tidak membaca kolom itu dan tidak mengaktifkan butir.
 */
export function isBankItemPublishable(status: string | undefined, includeNeedsReview: boolean): boolean {
  const value = (status || "approved").trim().toLowerCase();
  if (value === "blocked") return false;
  if (value === "needs-review" || value === "needs_review") return includeNeedsReview;
  return true;
}

/** Bentuk soal yang disimpan di kolom type. Pilihan ganda biasa tetap PILIHAN_GANDA. */
export function bankQuestionType(type: string | undefined): string {
  const value = (type || "").toUpperCase();
  if (value.includes("KATEGORI") || value.includes("TRUE_FALSE")) return "PGK_KATEGORI";
  if (value.includes("MCMA")) return "MCMA";
  if (value.includes("CONSTRUCT")) return "CONSTRUCTED";
  return "PILIHAN_GANDA";
}
