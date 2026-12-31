-- Absensi JUMPA: koreksi status guru + jejak audit. Aditif, aman diulang.
CREATE TABLE IF NOT EXISTS "JumpaAttendanceOverride" (
  "id" TEXT NOT NULL,
  "roomId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "note" TEXT,
  "changedById" TEXT NOT NULL,
  "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "JumpaAttendanceOverride_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "JumpaAttendanceOverride_roomId_userId_key"
  ON "JumpaAttendanceOverride"("roomId", "userId");
CREATE INDEX IF NOT EXISTS "JumpaAttendanceOverride_userId_idx"
  ON "JumpaAttendanceOverride"("userId");

CREATE TABLE IF NOT EXISTS "JumpaAttendanceAudit" (
  "id" TEXT NOT NULL,
  "roomId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "fromStatus" TEXT NOT NULL,
  "toStatus" TEXT NOT NULL,
  "changedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "JumpaAttendanceAudit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "JumpaAttendanceAudit_roomId_createdAt_idx"
  ON "JumpaAttendanceAudit"("roomId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "JumpaAttendanceOverride"
    ADD CONSTRAINT "JumpaAttendanceOverride_roomId_fkey"
    FOREIGN KEY ("roomId") REFERENCES "JumpaRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "JumpaAttendanceAudit"
    ADD CONSTRAINT "JumpaAttendanceAudit_roomId_fkey"
    FOREIGN KEY ("roomId") REFERENCES "JumpaRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "JumpaAttendanceOverride" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "JumpaAttendanceAudit" ENABLE ROW LEVEL SECURITY;
