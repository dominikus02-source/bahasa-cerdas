import { db } from "@/lib/db";
import { PREMIUM_MONTH, serialDigest } from "./serial-batch";
import { satuBulanWib } from "./pilot-data";

type MyBook = {
  id: string; label: number; judul: string; edisi: string; kodeBuku: string; manfaat: string;
  claimedAt: Date; bonusFrom: Date | null; bonusUntil: Date | null;
};
type Candidate = Omit<MyBook, "claimedAt"> & { claimedAt: Date | null; owner: string | null };
type Stage = { id: string; releasedAt: Date | null };

export async function daftarPilot() {
  return db.$queryRaw<Stage[]>`
    SELECT id::text, released_at AS "releasedAt" FROM bc_book_serial.batch WHERE pilot ORDER BY dibuat DESC LIMIT 30`;
}

export async function rilisPilot(id: string, labels: number[]) {
  return db.$transaction(async tx => {
    const batch = (await tx.$queryRaw<{ jumlah: number; released_at: Date | null }[]>`
      SELECT jumlah, released_at FROM bc_book_serial.batch WHERE id = ${id}::uuid AND pilot FOR UPDATE`)[0];
    if (!batch) return "MISSING" as const;
    if (batch.released_at) return "RELEASED" as const;
    if (labels.length >= batch.jumlah || new Set(labels).size !== labels.length ||
      labels.some(i => !Number.isInteger(i) || i < 1 || i > batch.jumlah)) return "INVALID" as const;
    const count = await tx.$executeRaw`UPDATE bc_book_serial.code SET voided = true WHERE batch_id = ${id}::uuid
      AND label IN (SELECT value::int FROM jsonb_array_elements_text(${JSON.stringify(labels)}::jsonb))`;
    if (count !== labels.length) throw new Error("Rekonsiliasi label tidak cocok");
    await tx.$executeRaw`UPDATE bc_book_serial.batch SET released_at = now() WHERE id = ${id}::uuid`;
    return "OK" as const;
  });
}

export async function bukuPilotSaya(account: string) {
  return db.$queryRaw<MyBook[]>`
    SELECT b.id::text, c.label, b.judul, b.edisi, b.kode_buku AS "kodeBuku", b.manfaat,
           c.claimed_at AS "claimedAt", c.bonus_from AS "bonusFrom", c.bonus_until AS "bonusUntil"
    FROM bc_book_serial.code c JOIN bc_book_serial.batch b ON b.id=c.batch_id
    WHERE c.claimed_by=${account} AND b.pilot ORDER BY c.claimed_at DESC, c.label LIMIT 100`;
}

export async function klaimPilot(account: string, raw: string, simulasiPremiumSampai?: Date, kodeBukuTujuan?: string) {
  // Crockford alphabet excludes I, L, O and U. Reject malformed or huge inputs early.
  const serial = raw.trim().toUpperCase();
  if (!/^[0-9A-HJKMNP-TV-Z]{16}$|^(?:[0-9A-HJKMNP-TV-Z]{4}-){3}[0-9A-HJKMNP-TV-Z]{4}$/.test(serial)) return null;
  const digest = serialDigest(serial);
  return db.$transaction(async tx => {
    // Same account has one queue for its pilot bonus. A different account cannot take a locked code.
    await tx.$executeRaw`INSERT INTO bc_book_serial.pilot_account_lock(account_id)
      VALUES (${account}) ON CONFLICT DO NOTHING`;
    await tx.$queryRaw`SELECT account_id FROM bc_book_serial.pilot_account_lock WHERE account_id=${account} FOR UPDATE`;
    const hit = (await tx.$queryRaw<Candidate[]>`
      SELECT b.id::text, c.label, b.judul,b.edisi,b.kode_buku AS "kodeBuku",b.manfaat,
        c.claimed_by AS owner,c.claimed_at AS "claimedAt",c.bonus_from AS "bonusFrom",c.bonus_until AS "bonusUntil"
      FROM bc_book_serial.code c JOIN bc_book_serial.batch b ON b.id=c.batch_id
      WHERE c.digest=${digest} AND b.pilot AND b.released_at IS NOT NULL AND NOT c.voided FOR UPDATE OF c`)[0];
    if (!hit || (kodeBukuTujuan && hit.kodeBuku !== kodeBukuTujuan) || (hit.owner && hit.owner !== account)) return null;
    const { owner, ...safe } = hit;
    if (owner === account) return safe;
    const claimedAt = new Date();
    let bonusFrom: Date | null = null;
    let bonusUntil: Date | null = null;
    if (hit.manfaat === PREMIUM_MONTH) {
      const prior = (await tx.$queryRaw<{ last: Date | null }[]>`
        SELECT max(c.bonus_until) last
        FROM bc_book_serial.code c JOIN bc_book_serial.batch b ON b.id=c.batch_id
        WHERE c.claimed_by=${account} AND c.claimed_at IS NOT NULL
          AND b.pilot AND b.released_at IS NOT NULL AND NOT c.voided`)[0]?.last;
      bonusFrom = new Date(Math.max(claimedAt.valueOf(), prior?.valueOf() ?? 0, simulasiPremiumSampai?.valueOf() ?? 0));
      bonusUntil = satuBulanWib(bonusFrom);
    }
    await tx.$executeRaw`UPDATE bc_book_serial.code SET claimed_by=${account},claimed_at=${claimedAt},
      bonus_from=${bonusFrom},bonus_until=${bonusUntil} WHERE digest=${digest}`;
    return { ...safe, claimedAt, bonusFrom, bonusUntil };
  }, { isolationLevel: "ReadCommitted" });
}

export async function kodeBukuPilotAktif(account: string) {
  const daftar = await db.$queryRaw<{ kode: string }[]>`
    SELECT DISTINCT b.kode_buku AS kode
    FROM bc_book_serial.code c JOIN bc_book_serial.batch b ON b.id=c.batch_id
    WHERE c.claimed_by=${account} AND c.claimed_at IS NOT NULL
      AND b.pilot AND b.released_at IS NOT NULL AND NOT c.voided`;
  return daftar.map(row => row.kode);
}
