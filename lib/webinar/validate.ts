import { z } from "zod";
import { JENJANG, PERAN, type JenjangWebinar, type PeranWebinar } from "@/lib/webinar/catalog";
import { isProvinsi } from "@/lib/webinar/provinces";
import { sanitizeTeks } from "@/lib/validations";

export function normalizeWhatsapp(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  let n = digits;
  if (n.startsWith("0")) n = `62${n.slice(1)}`;
  else if (n.startsWith("8")) n = `62${n}`;
  if (!n.startsWith("62") || n.length < 10 || n.length > 15) return null;
  return n;
}

const text = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .transform((v) => sanitizeTeks(v))
    .refine((v) => v.length >= min, "Teks terlalu pendek.");

export const registrationSchema = z.object({
  namaLengkap: text(3, 100),
  email: z.string().trim().email("Email tidak valid.").max(255).transform((v) => v.toLowerCase()),
  whatsapp: z.string().trim().min(8).max(20),
  peran: z.enum(PERAN as unknown as [PeranWebinar, ...PeranWebinar[]], { errorMap: () => ({ message: "Pilih peran." }) }),
  jenjang: z.enum(JENJANG as unknown as [JenjangWebinar, ...JenjangWebinar[]], { errorMap: () => ({ message: "Pilih jenjang." }) }),
  instansi: text(2, 120),
  kabupatenKota: text(2, 80),
  provinsi: z.string().trim().refine(isProvinsi, "Pilih provinsi."),
  consent: z.literal(true, { errorMap: () => ({ message: "Setujui penggunaan data untuk lanjut." }) }),
  password: z.string().min(8, "Kata sandi minimal 8 karakter.").max(128, "Kata sandi terlalu panjang.").optional(),
  website: z.string().max(200).optional(),
});

export type RegistrationInput = z.infer<typeof registrationSchema>;

export function parseRegistration(body: unknown):
  | { ok: true; data: RegistrationInput & { whatsapp: string } }
  | { ok: false; error: string; code: "INVALID" | "HONEYPOT" } {
  if (!body || typeof body !== "object") return { ok: false, error: "Data tidak valid.", code: "INVALID" };
  const raw = { ...(body as Record<string, unknown>) };
  const website = typeof raw.website === "string" ? raw.website : "";
  if (website.trim()) return { ok: false, error: "Data tidak valid.", code: "HONEYPOT" };
  if (raw.password === "") delete raw.password;

  const parsed = registrationSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.errors[0]?.message || "Data tidak valid.", code: "INVALID" };
  }
  const whatsapp = normalizeWhatsapp(parsed.data.whatsapp);
  if (!whatsapp) return { ok: false, error: "Nomor WhatsApp tidak valid.", code: "INVALID" };
  if (parsed.data.namaLengkap.length < 3 || parsed.data.instansi.length < 2 || parsed.data.kabupatenKota.length < 2) {
    return { ok: false, error: "Lengkapi data yang wajib.", code: "INVALID" };
  }
  return { ok: true, data: { ...parsed.data, whatsapp } };
}

export const evaluationSchema = z.object({
  email: z.string().trim().email().max(255).transform((v) => v.toLowerCase()),
  kode: z.string().trim().min(4).max(12),
  berguna: text(10, 1000),
  rencana: text(10, 1000),
  saran: text(10, 1000),
});
