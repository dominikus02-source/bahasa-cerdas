import { CEO_PUBLIC_NAME, formatRupiah, type WebinarSpec } from "@/lib/webinar/catalog";
import { formatWib } from "@/lib/webinar/window";

export interface MailDraft {
  subject: string;
  text: string;
}

function facts(spec: WebinarSpec): string[] {
  return [
    spec.title,
    `${formatWib(spec.startsAt)} sampai ${formatWib(spec.endsAt).replace(/^.*pukul /, "pukul ")}`,
    "Daring. Tautan ruang dikirim H-1, bukan di surel ini.",
    `Biaya ${formatRupiah(spec.feeAmount)}, sudah termasuk Premium BahasaCerdas 1 bulan.`,
    `E-sertifikat 2 JP, ditandatangani ${CEO_PUBLIC_NAME}.`,
  ];
}

export function confirmationMail(name: string, spec: WebinarSpec): MailDraft {
  const lines = [
    `Halo ${name},`,
    "",
    "Pembayaran webinar BahasaCerdas sudah kami terima.",
    "",
    ...facts(spec).map((line) => `• ${line}`),
    "",
    "Premium 1 bulan aktif di akun dengan email ini.",
    "Simpan surel ini. Pengingat dan tautan ruang menyusul H-1.",
    "",
    "BahasaCerdas",
  ];
  return { subject: "Pendaftaran webinar BahasaCerdas tercatat", text: lines.join("\n") };
}

export function reminderMail(name: string, spec: WebinarSpec, eventLink: string): MailDraft {
  const lines = [
    `Halo ${name},`,
    "",
    "Webinar BahasaCerdas berlangsung besok.",
    "",
    ...facts(spec).map((line) => `• ${line}`),
    "",
    `Tautan ruang: ${eventLink}`,
    "",
    "BahasaCerdas",
  ];
  return { subject: "Pengingat webinar BahasaCerdas", text: lines.join("\n") };
}

export function whatsappConfirmationText(name: string, spec: WebinarSpec): string {
  return `Halo ${name}, pembayaran webinar ${spec.title} sudah tercatat. Premium 1 bulan aktif. Tautan ruang dikirim H-1. — BahasaCerdas`;
}
