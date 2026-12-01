-- Webinar berbayar: acara + pendaftaran (lunas → hadir → evaluasi → sertifikat).
-- Additive. Tidak mengubah tabel pembayaran yang sudah ada selain FK ke Transaksi.

CREATE TABLE "WebinarEvent" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "feeAmount" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "registrationOpensAt" TIMESTAMP(3) NOT NULL,
    "registrationClosesAt" TIMESTAMP(3) NOT NULL,
    "capacity" INTEGER,
    "eventLink" TEXT,
    "attendanceCode" TEXT,
    "premiumDays" INTEGER NOT NULL DEFAULT 30,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebinarEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WebinarEvent_slug_key" ON "WebinarEvent"("slug");

CREATE TABLE "WebinarRegistration" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "namaLengkap" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "whatsapp" TEXT NOT NULL,
    "peran" TEXT NOT NULL,
    "jenjang" TEXT NOT NULL,
    "instansi" TEXT NOT NULL,
    "kabupatenKota" TEXT NOT NULL,
    "provinsi" TEXT NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
    "orderId" TEXT NOT NULL,
    "transaksiId" TEXT,
    "snapToken" TEXT,
    "snapRedirectUrl" TEXT,
    "paidAt" TIMESTAMP(3),
    "premiumUntilGranted" TIMESTAMP(3),
    "confirmationEmailStatus" TEXT NOT NULL DEFAULT 'NONE',
    "confirmationEmailSentAt" TIMESTAMP(3),
    "reminderEmailStatus" TEXT NOT NULL DEFAULT 'NONE',
    "reminderEmailSentAt" TIMESTAMP(3),
    "whatsappStatus" TEXT NOT NULL DEFAULT 'NONE',
    "attendanceStatus" TEXT NOT NULL DEFAULT 'BELUM',
    "attendedAt" TIMESTAMP(3),
    "evaluationSubmittedAt" TIMESTAMP(3),
    "evaluationJson" JSONB,
    "certificateNumber" TEXT,
    "certificateIssuedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebinarRegistration_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WebinarRegistration_orderId_key" ON "WebinarRegistration"("orderId");
CREATE UNIQUE INDEX "WebinarRegistration_transaksiId_key" ON "WebinarRegistration"("transaksiId");
CREATE UNIQUE INDEX "WebinarRegistration_certificateNumber_key" ON "WebinarRegistration"("certificateNumber");
CREATE UNIQUE INDEX "WebinarRegistration_eventId_userId_key" ON "WebinarRegistration"("eventId", "userId");
CREATE UNIQUE INDEX "WebinarRegistration_eventId_email_key" ON "WebinarRegistration"("eventId", "email");
CREATE INDEX "WebinarRegistration_eventId_status_idx" ON "WebinarRegistration"("eventId", "status");
CREATE INDEX "WebinarRegistration_eventId_provinsi_idx" ON "WebinarRegistration"("eventId", "provinsi");
CREATE INDEX "WebinarRegistration_eventId_jenjang_idx" ON "WebinarRegistration"("eventId", "jenjang");

ALTER TABLE "WebinarRegistration" ADD CONSTRAINT "WebinarRegistration_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "WebinarEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WebinarRegistration" ADD CONSTRAINT "WebinarRegistration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WebinarRegistration" ADD CONSTRAINT "WebinarRegistration_transaksiId_fkey" FOREIGN KEY ("transaksiId") REFERENCES "Transaksi"("id") ON DELETE SET NULL ON UPDATE CASCADE;
