/**
 * Pencarian kode QR SMP/SMA. Client-safe: tanpa Prisma atau Node.
 * Indeks SD tidak lewat sini — lihat `lib/buku/indeks-sd.ts`.
 */
import {
  QR_CHAPTERS,
  QR_PAKET,
  QR_SUMATIF,
  SMA_FEATURES,
  SMP_FEATURES,
  SUMATIF_FEATURE,
  TKA_FEATURE,
  type QrChapter,
  type QrFeatureRule,
  type QrPaket,
  type QrSumatif,
} from "@/data/qr-codes";

export interface QrEntry {
  kode: string;
  fitur: string;
  rule: QrFeatureRule;
  bab: QrChapter | null;
  sumatif: QrSumatif | null;
  paket: QrPaket | null;
}

export interface QrViewer {
  role: string;
  isFounder: boolean;
}

export type QrDestination =
  | { kind: "redirect"; href: string }
  | { kind: "login"; href: string }
  | { kind: "info"; href: string };

const FEATURE_SETS: Record<"SMP" | "SMA", Record<string, QrFeatureRule>> = {
  SMP: SMP_FEATURES,
  SMA: SMA_FEATURES,
};

function buildIndex(): Map<string, QrEntry> {
  const index = new Map<string, QrEntry>();
  const add = (alias: string, entry: QrEntry) => {
    const key = alias.toUpperCase();
    const existing = index.get(key);
    if (existing && existing.kode !== entry.kode) {
      throw new Error(`Kode QR ganda: ${key} (${existing.kode} vs ${entry.kode})`);
    }
    index.set(key, entry);
  };

  for (const bab of QR_CHAPTERS) {
    const jenjang = bab.prefix.startsWith("BC-SMA") ? "SMA" : "SMP";
    for (const fitur of bab.fitur) {
      const rule = FEATURE_SETS[jenjang][fitur];
      if (!rule) throw new Error(`Fitur QR tidak dikenal: ${bab.prefix}-${fitur}`);
      const kode = `${bab.prefix}-${fitur}`;
      add(kode, { kode, fitur, rule, bab, sumatif: null, paket: null });
    }
  }

  for (const sumatif of QR_SUMATIF) {
    const entry: QrEntry = {
      kode: sumatif.kode,
      fitur: "SUMATIF",
      rule: SUMATIF_FEATURE,
      bab: null,
      sumatif,
      paket: null,
    };
    add(sumatif.kode, entry);
    for (const alias of sumatif.alias) add(alias, entry);
  }

  for (const paket of QR_PAKET) {
    add(paket.kode, {
      kode: paket.kode,
      fitur: "TKA",
      rule: TKA_FEATURE,
      bab: null,
      sumatif: null,
      paket,
    });
  }

  return index;
}

const INDEX = buildIndex();

/** Kode kanonik (tanpa alias). Termasuk kode arsip yang tidak dicetak lagi. */
export function allQrCodes(): string[] {
  return [...new Set([...INDEX.values()].map((e) => e.kode))];
}

export function printedQrCodes(): string[] {
  return allQrCodes().filter((kode) => !findQrCode(kode)?.bab?.arsip);
}

export function archivedQrCodes(): string[] {
  return allQrCodes().filter((kode) => findQrCode(kode)?.bab?.arsip === true);
}

export function normalizeQrCode(raw: string): string {
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    // Biarkan bila bukan URI-encoded yang sah.
  }
  return value.trim().toUpperCase();
}

export function findQrCode(raw: string): QrEntry | null {
  if (!raw || raw.length > 80) return null;
  return INDEX.get(normalizeQrCode(raw)) ?? null;
}

export function qrShortPath(kode: string): string {
  return `/b/${kode}`;
}

function fill(path: string, entry: QrEntry): string | null {
  if (!path.includes("{unit}")) return path;
  if (!entry.bab?.unitId) return null;
  return path.replace("{unit}", entry.bab.unitId);
}

export type QrAudienceResolved = "murid" | "guru" | "tamu" | "lainnya";

export function audienceFor(viewer: QrViewer | null): QrAudienceResolved {
  if (!viewer) return "tamu";
  if (viewer.isFounder || viewer.role === "GURU") return "guru";
  if (viewer.role === "MURID") return "murid";
  return "lainnya";
}

export function targetFor(entry: QrEntry, audience: "murid" | "guru"): string | null {
  const path = entry.rule[audience];
  return path ? fill(path, entry) : null;
}

/**
 * Tamu ke halaman publik, atau login yang kembali ke `/b/{KODE}`.
 * Murid dan guru ke halaman peran. Tanpa halaman = info "Segera hadir"
 * di halaman kode yang sama (bukan rute terpisah).
 */
export function resolveQrDestination(entry: QrEntry, viewer: QrViewer | null): QrDestination {
  const audience = audienceFor(viewer);
  if (audience === "tamu") {
    if (entry.rule.tamu) {
      const href = fill(entry.rule.tamu, entry);
      if (href) return { kind: "redirect", href };
    }
    return { kind: "login", href: `/login?next=${encodeURIComponent(qrShortPath(entry.kode))}` };
  }
  if (audience === "lainnya") {
    if (entry.rule.tamu) {
      const href = fill(entry.rule.tamu, entry);
      if (href) return { kind: "redirect", href };
    }
    return { kind: "info", href: qrShortPath(entry.kode) };
  }
  const href = targetFor(entry, audience);
  return href ? { kind: "redirect", href } : { kind: "info", href: qrShortPath(entry.kode) };
}

export function describeQrEntry(entry: QrEntry): string {
  if (entry.bab) {
    const arsip = entry.bab.arsip ? " (naskah lama)" : "";
    return `${entry.bab.buku} Kelas ${entry.bab.kelas} · Bab ${entry.bab.bab} ${entry.bab.judul}${arsip}`;
  }
  if (entry.sumatif) {
    return `${entry.sumatif.buku} Kelas ${entry.sumatif.kelas} · Tes Sumatif Semester ${entry.sumatif.semester} (${entry.sumatif.cakupan})`;
  }
  if (entry.paket) return `${entry.paket.buku} Kelas ${entry.paket.kelas} · ${entry.paket.judul}`;
  return entry.kode;
}

export function infoCopy(entry: QrEntry): string {
  const adaHalaman = Boolean(entry.rule.tamu || targetFor(entry, "murid") || targetFor(entry, "guru"));
  if (entry.rule.status === "segera-hadir" || !adaHalaman) {
    return "Segera hadir. Fitur ini sedang disiapkan. Sementara itu, kerjakan kegiatannya di buku.";
  }
  return "Fitur ini dibuka untuk akun guru atau murid.";
}
