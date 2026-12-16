import { wib } from "@/lib/webinar/window";

/** Nama yang tampil di halaman dan surel. Bukan nama lengkap. */
export const CEO_PUBLIC_NAME = "Dominikus Wahyu";
export const CEO_ROLE_LABEL = "Founder & CEO BahasaCerdas";

export const WEBINAR_SLUG = "literasi-bernalar";
export const WEBINAR_FEE = 25_000;
export const WEBINAR_PREMIUM_DAYS = 30;

export const PERAN = ["GURU", "KEPALA_SEKOLAH", "PEGIAT_LITERASI", "LAINNYA"] as const;
export type PeranWebinar = (typeof PERAN)[number];

export const JENJANG = ["SD", "SMP", "SMA", "SMK", "LAINNYA"] as const;
export type JenjangWebinar = (typeof JENJANG)[number];

export const PERAN_LABEL: Record<PeranWebinar, string> = {
  GURU: "Guru",
  KEPALA_SEKOLAH: "Kepala sekolah",
  PEGIAT_LITERASI: "Pegiat literasi",
  LAINNYA: "Lainnya",
};

export const JENJANG_LABEL: Record<JenjangWebinar, string> = {
  SD: "SD",
  SMP: "SMP",
  SMA: "SMA",
  SMK: "SMK",
  LAINNYA: "Lainnya",
};

export interface WebinarSpec {
  slug: string;
  title: string;
  subtitle: string;
  feeAmount: number;
  premiumDays: number;
  startsAt: Date;
  endsAt: Date;
  registrationOpensAt: Date;
  registrationClosesAt: Date;
  capacity: number | null;
  cancelled?: boolean;
  speakers: { name: string; role: string }[];
  host: { name: string; role: string };
}

const LITERASI: WebinarSpec = {
  slug: WEBINAR_SLUG,
  title: "Literasi Bernalar di Era AI",
  subtitle: "Strategi guru menyiapkan siswa menghadapi TKA dan tantangan masa depan.",
  feeAmount: WEBINAR_FEE,
  premiumDays: WEBINAR_PREMIUM_DAYS,
  startsAt: wib(2026, 12, 17, 10, 0),
  endsAt: wib(2026, 12, 17, 11, 45),
  registrationOpensAt: wib(2026, 12, 5, 0, 0),
  registrationClosesAt: wib(2026, 12, 16, 21, 0),
  capacity: null,
  cancelled: true,
  speakers: [
    { name: "B. Widharyanto", role: "Akademisi Universitas Sanata Dharma" },
    { name: CEO_PUBLIC_NAME, role: CEO_ROLE_LABEL },
  ],
  host: { name: "Soleh Ahmad Nugraha", role: "MC dan moderator" },
};

const CATALOG: Record<string, WebinarSpec> = {
  [WEBINAR_SLUG]: LITERASI,
};

export function getWebinarSpec(slug: string): WebinarSpec | null {
  return CATALOG[slug] ?? null;
}

export function formatRupiah(amount: number): string {
  return `Rp${amount.toLocaleString("id-ID")}`;
}
