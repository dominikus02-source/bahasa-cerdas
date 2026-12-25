CREATE TYPE "GuardianLinkRequestStatus" AS ENUM ('PENDING', 'LINKED', 'REJECTED');
CREATE TABLE "GuardianLinkRequest" (
    "id" TEXT NOT NULL,
    "studentAuthId" UUID NOT NULL,
    "guardianAuthId" UUID NOT NULL,
    "status" "GuardianLinkRequestStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    CONSTRAINT "GuardianLinkRequest_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "guardian_link_request_distinct" CHECK ("studentAuthId" <> "guardianAuthId")
);
CREATE UNIQUE INDEX "GuardianLinkRequest_studentAuthId_guardianAuthId_key" ON "GuardianLinkRequest"("studentAuthId", "guardianAuthId");
CREATE INDEX "GuardianLinkRequest_guardianAuthId_expiresAt_idx" ON "GuardianLinkRequest"("guardianAuthId", "expiresAt");
CREATE INDEX "GuardianLinkRequest_status_expiresAt_idx" ON "GuardianLinkRequest"("status", "expiresAt");
CREATE INDEX "GuardianLinkRequest_expiresAt_idx" ON "GuardianLinkRequest"("expiresAt");
ALTER TABLE "GuardianLinkRequest" ENABLE ROW LEVEL SECURITY;
-- No public policies: only the server-side owner/service DB connection accesses this table.
