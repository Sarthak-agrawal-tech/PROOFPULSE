CREATE TABLE "InvestigationAnalyticsEvent" (
    "id" TEXT NOT NULL,
    "investigationId" TEXT NOT NULL,
    "eventType" VARCHAR(16) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvestigationAnalyticsEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "InvestigationAnalyticsEvent_investigationId_eventType_createdAt_idx"
ON "InvestigationAnalyticsEvent"("investigationId", "eventType", "createdAt");

ALTER TABLE "InvestigationAnalyticsEvent"
ADD CONSTRAINT "InvestigationAnalyticsEvent_investigationId_fkey"
FOREIGN KEY ("investigationId") REFERENCES "Investigation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
