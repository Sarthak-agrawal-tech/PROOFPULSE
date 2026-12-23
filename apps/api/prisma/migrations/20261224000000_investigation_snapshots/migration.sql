CREATE TABLE "InvestigationSnapshot" (
    "id" TEXT NOT NULL,
    "investigationId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "contentSha256" CHAR(64) NOT NULL,
    "content" JSONB NOT NULL,
    "irysTransactionId" VARCHAR(128),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvestigationSnapshot_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InvestigationSnapshot_irysTransactionId_key" ON "InvestigationSnapshot"("irysTransactionId");
CREATE UNIQUE INDEX "InvestigationSnapshot_investigationId_version_key" ON "InvestigationSnapshot"("investigationId", "version");
CREATE INDEX "InvestigationSnapshot_contentSha256_idx" ON "InvestigationSnapshot"("contentSha256");

ALTER TABLE "InvestigationSnapshot" ADD CONSTRAINT "InvestigationSnapshot_investigationId_fkey"
FOREIGN KEY ("investigationId") REFERENCES "Investigation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
