-- Settings an administrator may change, with another administrator's
-- approval. One row (id 1), created here with the defaults.
ALTER TYPE "ApprovalActionType" ADD VALUE 'SETTINGS_CHANGE';

CREATE TABLE "SystemSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "minimumApprovals" INTEGER NOT NULL DEFAULT 2,
    "closingReminderHours" INTEGER NOT NULL DEFAULT 24,
    "memberAssistantEnabled" BOOLEAN NOT NULL DEFAULT true,
    "staffCopilotEnabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedById" TEXT,
    CONSTRAINT "SystemSettings_pkey" PRIMARY KEY ("id")
);
INSERT INTO "SystemSettings" ("id") VALUES (1);

-- When members who had not voted were reminded that voting closes soon.
ALTER TABLE "Election" ADD COLUMN "closingReminderSentAt" TIMESTAMP(3);