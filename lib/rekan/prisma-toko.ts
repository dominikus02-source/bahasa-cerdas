import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { BarisAgen, BarisAset, IzinRekan, Jenjang, Edisi, JenisAset, StatusAgen, StatusAset } from "./tipe";
import type { TokoRekan } from "./toko";

type Db = PrismaClient | Prisma.TransactionClient;

export function tokoPrisma(db: PrismaClient): TokoRekan {
  return {
    agen: (userId) => satuAgen(db, userId),
    daftarAgen: () => banyakAgen(db),
    ajukan: (userId, nama, sekolah, email) => ajukan(db, userId, nama, sekolah, email),
    ubahStatus: (userId, status, oleh) => ubahStatus(db, userId, status, oleh),
    ubahIzin: (userId, izin, aktif) => ubahIzin(db, userId, izin, aktif),
    semuaAset: () => bacaAset(db, null),
    aset: async (kode) => (await bacaAset(db, kode))[0] ?? null,
    simpanAset: (baris) => simpan(db, baris),
  };
}

async function satuAgen(db: Db, userId: string): Promise<BarisAgen | null> {
  const baris = await db.$queryRaw<AgenSql[]>`
    SELECT a.id, a."userId", a.status, a.nama, a.sekolah, u.email
    FROM rekan_agen a
    LEFT JOIN "User" u ON u.id = a."userId"
    WHERE a."userId" = ${userId}
    LIMIT 1`;
  if (!baris[0]) return null;
  return denganIzin(db, baris[0]);
}

async function banyakAgen(db: Db): Promise<BarisAgen[]> {
  const baris = await db.$queryRaw<AgenSql[]>`
    SELECT a.id, a."userId", a.status, a.nama, a.sekolah, u.email
    FROM rekan_agen a
    LEFT JOIN "User" u ON u.id = a."userId"
    ORDER BY a."createdAt" DESC
    LIMIT 500`;
  const hasil: BarisAgen[] = [];
  for (const item of baris) hasil.push(await denganIzin(db, item));
  return hasil;
}

async function denganIzin(db: Db, baris: AgenSql): Promise<BarisAgen> {
  const izin = await db.$queryRaw<{ izin: string }[]>`
    SELECT izin FROM rekan_izin WHERE "agenId" = ${baris.id} ORDER BY izin`;
  return {
    id: baris.id,
    userId: baris.userId,
    status: baris.status as StatusAgen,
    nama: baris.nama,
    sekolah: baris.sekolah,
    email: baris.email,
    izin: izin.map((i) => i.izin as IzinRekan),
  };
}

async function ajukan(db: PrismaClient, userId: string, nama: string, sekolah: string | null, email: string | null): Promise<BarisAgen> {
  const ada = await satuAgen(db, userId);
  if (ada) return ada;
  const id = randomUUID();
  await db.$executeRaw`
    INSERT INTO rekan_agen (id, "userId", status, nama, sekolah)
    VALUES (${id}, ${userId}, 'menunggu', ${nama}, ${sekolah})`;
  const baru = await satuAgen(db, userId);
  if (!baru) throw new Error("Pengajuan rekan gagal disimpan");
  if (email && !baru.email) baru.email = email;
  return baru;
}

async function ubahStatus(db: PrismaClient, userId: string, status: StatusAgen, oleh: string): Promise<BarisAgen | null> {
  const jumlah = await db.$executeRaw`
    UPDATE rekan_agen
    SET status = ${status},
        "updatedAt" = now(),
        "disetujuiOleh" = ${oleh},
        "disetujuiPada" = CASE WHEN ${status} = 'aktif' THEN COALESCE("disetujuiPada", now()) ELSE "disetujuiPada" END,
        "dicabutPada" = CASE WHEN ${status} = 'dicabut' THEN now() ELSE NULL END
    WHERE "userId" = ${userId}`;
  if (!jumlah) return null;
  return satuAgen(db, userId);
}

async function ubahIzin(db: PrismaClient, userId: string, izin: IzinRekan, aktif: boolean): Promise<BarisAgen | null> {
  const agen = await satuAgen(db, userId);
  if (!agen) return null;
  if (aktif) {
    await db.$executeRaw`
      INSERT INTO rekan_izin (id, "agenId", izin)
      VALUES (${randomUUID()}, ${agen.id}, ${izin})
      ON CONFLICT ("agenId", izin) DO NOTHING`;
  } else {
    await db.$executeRaw`DELETE FROM rekan_izin WHERE "agenId" = ${agen.id} AND izin = ${izin}`;
  }
  return satuAgen(db, userId);
}

async function bacaAset(db: Db, kode: string | null): Promise<BarisAset[]> {
  const baris = kode
    ? await db.$queryRaw<AsetSql[]>`
        SELECT kode, judul, jenjang, kelas, edisi, varian, bab, versi, jenis, status, "sumberId", objek, jumlah, "judulBab", pasangan, "halamanBab"
        FROM rekan_aset WHERE kode = ${kode} LIMIT 1`
    : await db.$queryRaw<AsetSql[]>`
        SELECT kode, judul, jenjang, kelas, edisi, varian, bab, versi, jenis, status, "sumberId", objek, jumlah, "judulBab", pasangan, "halamanBab"
        FROM rekan_aset ORDER BY kelas, kode LIMIT 2000`;
  return baris.map(keAset);
}

async function simpan(db: PrismaClient, daftar: BarisAset[]): Promise<{ masuk: number; diperbarui: number }> {
  let masuk = 0;
  let diperbarui = 0;
  for (const item of daftar) {
    const ada = await db.$queryRaw<{ kode: string }[]>`SELECT kode FROM rekan_aset WHERE kode = ${item.kode} LIMIT 1`;
    if (ada[0]) {
      await db.$executeRaw`
        UPDATE rekan_aset SET
          judul = ${item.judul}, jenjang = ${item.jenjang}, kelas = ${item.kelas}, edisi = ${item.edisi},
          varian = ${item.varian}, bab = ${item.bab}, versi = ${item.versi}, jenis = ${item.jenis},
          status = ${item.status}, "sumberId" = ${item.sumberId}, objek = ${item.objek}, jumlah = ${item.jumlah},
          "judulBab" = ${item.judulBab}, pasangan = ${item.pasangan}, "halamanBab" = ${item.halamanBab ?? null}, "updatedAt" = now()
        WHERE kode = ${item.kode}`;
      diperbarui += 1;
    } else {
      await db.$executeRaw`
        INSERT INTO rekan_aset
          (id, kode, judul, jenjang, kelas, edisi, varian, bab, versi, jenis, status, "sumberId", objek, jumlah, "judulBab", pasangan, "halamanBab")
        VALUES
          (${randomUUID()}, ${item.kode}, ${item.judul}, ${item.jenjang}, ${item.kelas}, ${item.edisi}, ${item.varian},
           ${item.bab}, ${item.versi}, ${item.jenis}, ${item.status}, ${item.sumberId}, ${item.objek}, ${item.jumlah},
           ${item.judulBab}, ${item.pasangan}, ${item.halamanBab ?? null})`;
      masuk += 1;
    }
  }
  return { masuk, diperbarui };
}

function keAset(baris: AsetSql): BarisAset {
  return {
    kode: baris.kode,
    judul: baris.judul,
    jenjang: baris.jenjang as Jenjang,
    kelas: baris.kelas,
    edisi: baris.edisi as Edisi,
    varian: baris.varian,
    bab: baris.bab,
    versi: baris.versi,
    jenis: baris.jenis as JenisAset,
    status: baris.status as StatusAset,
    sumberId: baris.sumberId,
    objek: baris.objek,
    jumlah: baris.jumlah,
    judulBab: baris.judulBab,
    pasangan: baris.pasangan,
    halamanBab: baris.halamanBab,
  };
}

type AgenSql = { id: string; userId: string; status: string; nama: string; sekolah: string | null; email: string | null };
type AsetSql = {
  kode: string; judul: string; jenjang: string; kelas: number; edisi: string; varian: string;
  bab: number | null; versi: string; jenis: string; status: string; sumberId: string | null;
  objek: string | null; jumlah: number | null; judulBab: string | null; pasangan: string | null;
  halamanBab: number | null;
};
