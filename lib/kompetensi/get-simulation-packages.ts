/**
 * Simulation Package Resolver
 *
 * Provides runtime wiring between UI simulation pages and PaketKompetensi records.
 * Distinguishes UKBI_SD/SMP/SMA/GURU and TKA_SD/SMP/SMA/UTBK/GURU tracks.
 * Handles legacy pakets with limited data and marks them appropriately.
 */

import { db } from "@/lib/db";
import type { KompetensiType } from "@prisma/client";
import { kartuDariPaket } from "@/lib/kompetensi/mulai-simulasi";

// ── UKBI Type Registry ──
const UKBI_TYPES: KompetensiType[] = [
  "UKBI_SD", "UKBI_SMP", "UKBI_SMA", "UKBI", "UKBI_SIMULASI", "UKBI_LATIHAN",
  "UKBI_LATIHAN_SD", "UKBI_LATIHAN_SMP", "UKBI_LATIHAN_SMA",
  "UKBI_GURU_SIMULASI", "UKBI_GURU_LATIHAN",
];

// ── TKA Type Registry ──
const TKA_TYPES: KompetensiType[] = [
  "TKA_SD", "TKA_SMP", "TKA_SMA", "TKA_UTBK",
  "TKA_GURU", "TKA_GURU_SIMULASI", "TKA_GURU_LATIHAN",
];

export function isUKBIType(type: string): boolean {
  return (UKBI_TYPES as string[]).includes(type);
}

export function isTKAType(type: string): boolean {
  return (TKA_TYPES as string[]).includes(type);
}

export function getUKBITrack(type: string): "SD" | "SMP" | "SMA" | "GURU" | "UMUM" {
  if (type.includes("SD")) return "SD";
  if (type.includes("SMP")) return "SMP";
  if (type.includes("SMA")) return "SMA";
  if (type.includes("GURU")) return "GURU";
  return "UMUM";
}

export function getTKATrack(type: string): "SD" | "SMP" | "SMA" | "UTBK" | "GURU" {
  if (type.includes("SD")) return "SD";
  if (type.includes("SMP")) return "SMP";
  if (type.includes("SMA")) return "SMA";
  if (type.includes("UTBK")) return "UTBK";
  if (type.includes("GURU")) return "GURU";
  return "SMA";
}

export interface SimulationTrack {
  id: string
  label: string
  description: string
  target: string
  questionCount: number
  duration: number
  icon: string
  bgGradient: string
  paketId?: string
  available: boolean
  isLegacy?: boolean
  track: string
  type: string
  href?: string
  statusLabel?: string
  /** Judul paket yang benar-benar dibuka tombol, bukan jumlah semua paket setingkat. */
  packageTitle?: string
}

const UKBI_TRACK_DEFS: Record<string, Omit<SimulationTrack, "questionCount" | "duration" | "paketId" | "available" | "isLegacy">> = {
  SD:   { id: "ukbi-sd", label: "UKBI SD Practice", description: "Latihan Bahasa Indonesia untuk peserta SD", target: "Peserta SD kelas 4–6", icon: "School", bgGradient: "from-cyan-500 to-blue-500", track: "SD", type: "UKBI_SD" },
  SMP:  { id: "ukbi-smp", label: "UKBI SMP", description: "Latihan Bahasa Indonesia untuk peserta SMP", target: "Peserta SMP kelas 7–9", icon: "BookOpen", bgGradient: "from-indigo-500 to-blue-600", track: "SMP", type: "UKBI_SMP" },
  SMA:  { id: "ukbi-sma", label: "UKBI SMA", description: "Latihan Bahasa Indonesia untuk peserta SMA", target: "Peserta SMA kelas 10–12", icon: "GraduationCap", bgGradient: "from-violet-500 to-purple-600", track: "SMA", type: "UKBI_SMA" },
  GURU: { id: "ukbi-guru", label: "UKBI Guru/Umum", description: "Latihan Bahasa Indonesia untuk guru dan umum", target: "Guru & masyarakat umum", icon: "Award", bgGradient: "from-emerald-500 to-teal-600", track: "GURU", type: "UKBI_GURU_SIMULASI" },
};

const TKA_TRACK_DEFS: Record<string, Omit<SimulationTrack, "questionCount" | "duration" | "paketId" | "available" | "isLegacy">> = {
  SD:   { id: "tka-sd", label: "TKA Kelas 6", description: "Latihan soal Bahasa Indonesia untuk persiapan ujian SD", target: "Siswa kelas 6 SD", icon: "PencilRuler", bgGradient: "from-rose-500 to-pink-500", track: "SD", type: "TKA_SD" },
  SMP:  { id: "tka-smp", label: "TKA Kelas 9", description: "Latihan soal Bahasa Indonesia untuk persiapan ujian SMP", target: "Siswa kelas 9 SMP", icon: "Layers", bgGradient: "from-teal-500 to-emerald-600", track: "SMP", type: "TKA_SMP" },
  SMA:  { id: "tka-sma", label: "TKA Kelas 12", description: "Latihan soal Bahasa Indonesia untuk persiapan ujian SMA/SMK/MA", target: "Siswa kelas 12 SMA", icon: "GraduationCap", bgGradient: "from-purple-500 to-fuchsia-600", track: "SMA", type: "TKA_SMA" },
  UTBK: { id: "tka-utbk", label: "TKA UTBK", description: "Latihan soal Bahasa Indonesia untuk persiapan UTBK", target: "Peserta UTBK", icon: "Target", bgGradient: "from-orange-500 to-amber-600", track: "UTBK", type: "TKA_UTBK" },
  GURU: { id: "tka-guru", label: "TKA Bahasa Indonesia Lanjutan", description: "Latihan Bahasa Indonesia tingkat lanjut", target: "Guru & profesional", icon: "UserCheck", bgGradient: "from-emerald-500 to-teal-600", track: "GURU", type: "TKA_GURU" },
};

export async function getUKBIPackages(): Promise<SimulationTrack[]> {
  const pakets = await db.paketKompetensi.findMany({
    where: { isActive: true, type: { in: UKBI_TYPES } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      type: true,
      title: true,
      totalQuestions: true,
      duration: true,
      createdAt: true,
    },
  });

  const kartu = kartuDariPaket(pakets, UKBI_TRACK_DEFS, getUKBITrack);
  const trackMap: Record<string, SimulationTrack> = {};
  const ada = new Set(kartu.map((item) => item.track));
  for (const [trackKey, def] of Object.entries(UKBI_TRACK_DEFS)) {
    if (!ada.has(trackKey)) trackMap[trackKey] = { ...def, questionCount: 0, duration: 0, available: false };
  }
  for (const kartuItem of kartu) {
    const def = UKBI_TRACK_DEFS[kartuItem.track];
    if (!def) continue;
    trackMap[kartuItem.id] = {
      ...def,
      id: kartuItem.id,
      questionCount: kartuItem.questionCount,
      duration: kartuItem.duration,
      paketId: kartuItem.paketId,
      available: true,
      packageTitle: kartuItem.packageTitle,
    };
  }

  // Set href and statusLabel
  for (const t of Object.values(trackMap)) {
    if (t.available && t.paketId) {
      t.href = `/kompetisi/${t.paketId}`;
      t.statusLabel = t.isLegacy ? "Paket awal tersedia" : "Tersedia";
    } else {
      t.statusLabel = "Segera tersedia";
    }
  }

  return Object.values(trackMap);
}

export async function getTKAPackages(): Promise<SimulationTrack[]> {
  const pakets = await db.paketKompetensi.findMany({
    where: { isActive: true, type: { in: TKA_TYPES } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      type: true,
      title: true,
      totalQuestions: true,
      duration: true,
      createdAt: true,
    },
  });

  const kartu = kartuDariPaket(pakets, TKA_TRACK_DEFS, getTKATrack);
  const trackMap: Record<string, SimulationTrack> = {};
  const ada = new Set(kartu.map((item) => item.track));
  for (const [trackKey, def] of Object.entries(TKA_TRACK_DEFS)) {
    if (!ada.has(trackKey)) trackMap[trackKey] = { ...def, questionCount: 0, duration: 0, available: false };
  }
  for (const kartuItem of kartu) {
    const def = TKA_TRACK_DEFS[kartuItem.track];
    if (!def) continue;
    trackMap[kartuItem.id] = {
      ...def,
      id: kartuItem.id,
      questionCount: kartuItem.questionCount,
      duration: kartuItem.duration,
      paketId: kartuItem.paketId,
      available: true,
      packageTitle: kartuItem.packageTitle,
    };
  }

  // Set href and statusLabel
  for (const t of Object.values(trackMap)) {
    if (t.available && t.paketId) {
      t.href = `/kompetisi/${t.paketId}`;
      t.statusLabel = t.isLegacy ? "Paket awal tersedia" : "Tersedia";
    } else {
      t.statusLabel = "Segera tersedia";
    }
  }

  return Object.values(trackMap);
}

export async function getSimulationPackageByTrack(track: string, product: "UKBI" | "TKA"): Promise<SimulationTrack | null> {
  const packages = product === "UKBI" ? await getUKBIPackages() : await getTKAPackages();
  return packages.find(p => p.track === track) || null;
}

export function normalizeSimulationPackage(pkg: SimulationTrack): SimulationTrack {
  return {
    ...pkg,
    description: pkg.available
      ? pkg.description
      : `${pkg.label} — Segera tersedia`,
  };
}
