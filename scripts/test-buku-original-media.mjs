import { PrismaClient } from "@prisma/client";
import ts from "typescript";
import { originalMediaFixture } from "./test-buku-original-media-fixture.mjs";
// Isolated CI database only: never contact production or a non-loopback DSN.
if(process.env.DATABASE_URL!=="postgresql://bc_ci:bc_ci@127.0.0.1:5432/bc_original_media_ci"||process.env.DATABASE_URL_POOLED)
  throw Error("Run only against disposable bc_original_media_ci.");
const db=new PrismaClient({datasources:{db:{url:process.env.DATABASE_URL}}});
try{
  await originalMediaFixture(db,ts);
  // Give a disposable ordinary role table access temporarily to prove RLS denies read/write.
  await db.$executeRawUnsafe("CREATE ROLE bc_original_media_reader NOLOGIN");
  await db.$executeRawUnsafe("GRANT USAGE ON SCHEMA bc_book_media TO bc_original_media_reader");
  await db.$executeRawUnsafe("GRANT SELECT, INSERT ON bc_book_media.asset TO bc_original_media_reader");
  await db.$transaction(async tx=>{
    await tx.$executeRawUnsafe("SET LOCAL ROLE bc_original_media_reader");
    const x=await tx.$queryRawUnsafe("SELECT count(*)::integer AS n FROM bc_book_media.asset");
    if(x[0].n!==0)throw Error("RLS exposed private media catalog");
  });
  let denied=false;
  try{
    await db.$transaction(async tx=>{
      await tx.$executeRawUnsafe("SET LOCAL ROLE bc_original_media_reader");
      await tx.$executeRawUnsafe("INSERT INTO bc_book_media.asset (id,kode,edisi,media_kind,mime,size_bytes,sha256,uploaded_by) VALUES('00000000-0000-4000-8000-000000000001','BC-SMP7-FANTASI-MODEL','U','audio','audio/mpeg',1,repeat('a',64),'fixture-reader')");
    });
  }catch(error){denied=/row.level.security/i.test(String(error))}
  if(!denied)throw Error("RLS allowed catalog insert");
  console.log("PASS real PostgreSQL ordinary role cannot read/write media catalog");
}finally{await db.$disconnect()}
