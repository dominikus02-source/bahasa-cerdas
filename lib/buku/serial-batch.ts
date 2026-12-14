import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";

export const MAX_SERIAL_BATCH = 10_000;
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const PREMIUM_NONE = "BUKU_SAJA";
export const PREMIUM_MONTH = "PREMIUM_1_BULAN";

export function parseSerialBatch(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const kodeBuku = typeof o.kodeBuku === "string" ? o.kodeBuku.trim().toUpperCase() : "";
  const judul = typeof o.judul === "string" ? o.judul.trim() : "";
  const edisi = typeof o.edisi === "string" ? o.edisi.trim() : "";
  const jumlah = o.jumlah;
  const manfaat = o.manfaat;
  const bersih = (s: string, max: number) => s.length > 0 && s.length <= max && !/[\n\r\t]/.test(s) && ![...s].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127);
  if (typeof o.requestId !== "string" || !uuid.test(o.requestId) ||
      !/^[A-Z0-9][A-Z0-9-]{2,49}$/.test(kodeBuku) || !bersih(judul, 120) || !bersih(edisi, 50) ||
      typeof jumlah !== "number" || !Number.isSafeInteger(jumlah) || jumlah < 1 || jumlah > MAX_SERIAL_BATCH ||
      (manfaat !== PREMIUM_NONE && manfaat !== PREMIUM_MONTH)) return null;
  return { requestId: o.requestId.toLowerCase(), kodeBuku, judul, edisi, jumlah, manfaat };
}
export type SerialBatchInput = NonNullable<ReturnType<typeof parseSerialBatch>>;
export type PublicSerialBatch = Omit<SerialBatchInput, "requestId"> & { id: string; dibuat: Date };

export function serialKey(hex: string | undefined): Buffer | null {
  return hex && /^[a-f0-9]{64}$/i.test(hex) ? Buffer.from(hex, "hex") : null;
}

function buatNomor() {
  let out = "";
  for (const byte of randomBytes(16)) out += ALPHABET[byte & 31];
  return out;
}

export function serialDigest(nomor: string) {
  return createHash("sha256").update("bc-book-serial-v1:").update(nomor.toUpperCase().replaceAll("-", "")).digest("hex");
}

export function buatPaketBatch(input: SerialBatchInput, key: Buffer) {
  const id = randomUUID();
  const used = new Set<string>();
  const serial: { label: number; digest: string }[] = [];
  const lines = ["batch_id,no_label,kode_aktivasi"];
  for (let label = 1; label <= input.jumlah; label++) {
    let code = buatNomor();
    while (used.has(code)) code = buatNomor();
    used.add(code);
    serial.push({ label, digest: serialDigest(code) });
    const printable = code.replace(/(.{4})(?=.)/g, "$1-");
    lines.push(`${id},${String(label).padStart(5, "0")},${printable}`);
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(`bc-book-batch-v1:${id}`));
  const enc = Buffer.concat([cipher.update(lines.join("\r\n") + "\r\n", "ascii"), cipher.final()]);
  return { id, serial, encryptedCsv: Buffer.concat([Buffer.from([1]), iv, cipher.getAuthTag(), enc]) };
}

export function bukaCsvBatch(id: string, blob: Uint8Array, key: Buffer) {
  const bytes = Buffer.from(blob);
  if (bytes.length < 30 || bytes[0] !== 1) throw new Error("Versi paket tidak didukung");
  const dec = createDecipheriv("aes-256-gcm", key, bytes.subarray(1, 13));
  dec.setAAD(Buffer.from(`bc-book-batch-v1:${id}`));
  dec.setAuthTag(bytes.subarray(13, 29));
  return Buffer.concat([dec.update(bytes.subarray(29)), dec.final()]).toString("ascii");
}
