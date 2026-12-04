import { db } from "@/lib/db";
import { buatPaketBatch, type PublicSerialBatch, type SerialBatchInput } from "./serial-batch";

export async function daftarBatchSerial(pilot = false) {
  return db.$queryRaw<PublicSerialBatch[]>`
    SELECT id::text, kode_buku AS "kodeBuku", judul, edisi, jumlah, manfaat, dibuat
    FROM bc_book_serial.batch WHERE pilot = ${pilot} ORDER BY dibuat DESC, id DESC LIMIT 30`;
}

export async function buatBatchSerial(actor: string, input: SerialBatchInput, key: Buffer, pilot = false) {
  return db.$transaction(async (tx) => {
    const sudahAda = await tx.$queryRaw<PublicSerialBatch[]>`
      SELECT id::text, kode_buku AS "kodeBuku", judul, edisi, jumlah, manfaat, dibuat
      FROM bc_book_serial.batch WHERE actor = ${actor} AND request_id = ${input.requestId}::uuid AND pilot = ${pilot}`;
    const cocok = (row: PublicSerialBatch) => row.kodeBuku === input.kodeBuku && row.judul === input.judul &&
      row.edisi === input.edisi && row.jumlah === input.jumlah && row.manfaat === input.manfaat;
    if (sudahAda[0]) return cocok(sudahAda[0]) ? sudahAda[0] : null;
    const paket = buatPaketBatch(input, key);
    const created = await tx.$queryRaw<PublicSerialBatch[]>`
      INSERT INTO bc_book_serial.batch (id, actor, request_id, kode_buku, judul, edisi, jumlah, manfaat, encrypted_csv, pilot)
      VALUES (${paket.id}::uuid, ${actor}, ${input.requestId}::uuid, ${input.kodeBuku}, ${input.judul},
              ${input.edisi}, ${input.jumlah}, ${input.manfaat}, ${paket.encryptedCsv}, ${pilot})
      ON CONFLICT (actor, request_id) DO NOTHING
      RETURNING id::text, kode_buku AS "kodeBuku", judul, edisi, jumlah, manfaat, dibuat`;
    if (!created[0]) {
      const existing = await tx.$queryRaw<PublicSerialBatch[]>`
        SELECT id::text, kode_buku AS "kodeBuku", judul, edisi, jumlah, manfaat, dibuat
        FROM bc_book_serial.batch WHERE actor = ${actor} AND request_id = ${input.requestId}::uuid AND pilot = ${pilot}`;
      return existing[0] && cocok(existing[0]) ? existing[0] : null;
    }
    const count = await tx.$executeRaw`
      INSERT INTO bc_book_serial.code (digest, batch_id, label)
      SELECT digest, ${paket.id}::uuid, label
      FROM jsonb_to_recordset(${JSON.stringify(paket.serial)}::jsonb) AS code(label int, digest text)`;
    if (count !== input.jumlah) throw new Error("Jumlah nomor seri tidak cocok");
    return created[0];
  }, { isolationLevel: "ReadCommitted", timeout: 25_000 });
}

export async function ambilPaketSerial(id: string, pilot = false) {
  const rows = await db.$queryRaw<{ encrypted_csv: Uint8Array }[]>`
    SELECT encrypted_csv FROM bc_book_serial.batch WHERE id = ${id}::uuid AND pilot = ${pilot}`;
  return rows[0]?.encrypted_csv ?? null;
}
