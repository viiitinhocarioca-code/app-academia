-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "HealthIntegrationProvider" ADD VALUE 'STRAVA';
ALTER TYPE "HealthIntegrationProvider" ADD VALUE 'FITBIT';

-- AlterTable
ALTER TABLE "HealthProfile" ADD COLUMN     "aiConsentAt" TIMESTAMP(3),
ADD COLUMN     "femaleHealthEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lifeStage" TEXT;

-- AlterTable
ALTER TABLE "MedicationTreatment" ADD COLUMN     "endReason" TEXT,
ADD COLUMN     "endedByUserId" TEXT;

-- CreateTable
CREATE TABLE "HealthProfessionalProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "registryType" TEXT NOT NULL,
    "registryNumber" TEXT NOT NULL,
    "registryState" TEXT,
    "specialty" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthProfessionalProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthCareLink" (
    "id" TEXT NOT NULL,
    "professionalUserId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "organizationId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'INVITED',
    "categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "invitedByUserId" TEXT NOT NULL,
    "message" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthCareLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthProFeedbackReview" (
    "id" TEXT NOT NULL,
    "professionalUserId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SEEN',
    "note" TEXT,
    "reply" TEXT,
    "repliedAt" TIMESTAMP(3),
    "taskTitle" TEXT,
    "taskDueDate" TEXT,
    "taskDone" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthProFeedbackReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthCareProgram" (
    "id" TEXT NOT NULL,
    "studentId" TEXT,
    "organizationId" TEXT,
    "ownerUserId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "durationDays" INTEGER NOT NULL,
    "startDate" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "isTemplate" BOOLEAN NOT NULL DEFAULT false,
    "responsibleUserIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "goalsJson" JSONB NOT NULL DEFAULT '[]',
    "plannedAppointments" INTEGER,
    "plannedCheckinsPerWeek" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthCareProgram_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthDataRecord" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "dataType" TEXT NOT NULL,
    "valueNumeric" DECIMAL(14,4),
    "valueText" TEXT,
    "unit" TEXT,
    "measuredAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "origin" TEXT NOT NULL DEFAULT 'DEVICE',
    "validationStatus" TEXT NOT NULL DEFAULT 'CONFIRMED',
    "usagePermissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "metadataJson" JSONB,
    "payloadHash" TEXT NOT NULL,
    "linkedEntityType" TEXT,
    "linkedEntityId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthDataRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthDeviceToken" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "label" TEXT,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthDeviceToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthAiUsage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "feature" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthAiUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformFeatureFlag" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "scopeOrgIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedByUserId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformFeatureFlag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthCycleEntry" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT,
    "flow" TEXT,
    "notes" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthCycleEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthFemaleLog" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "localDate" TEXT NOT NULL,
    "symptoms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "mood" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthFemaleLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthHabit" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'CUSTOM',
    "targetPerWeek" INTEGER NOT NULL DEFAULT 3,
    "pausedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthHabit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthHabitLog" (
    "id" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "localDate" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DONE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthHabitLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HealthProfessionalProfile_status_idx" ON "HealthProfessionalProfile"("status");

-- CreateIndex
CREATE UNIQUE INDEX "HealthProfessionalProfile_userId_kind_key" ON "HealthProfessionalProfile"("userId", "kind");

-- CreateIndex
CREATE INDEX "HealthCareLink_studentId_status_idx" ON "HealthCareLink"("studentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "HealthCareLink_professionalUserId_studentId_role_key" ON "HealthCareLink"("professionalUserId", "studentId", "role");

-- CreateIndex
CREATE INDEX "HealthProFeedbackReview_studentId_repliedAt_idx" ON "HealthProFeedbackReview"("studentId", "repliedAt");

-- CreateIndex
CREATE UNIQUE INDEX "HealthProFeedbackReview_professionalUserId_sourceType_sourc_key" ON "HealthProFeedbackReview"("professionalUserId", "sourceType", "sourceId");

-- CreateIndex
CREATE INDEX "HealthCareProgram_studentId_status_idx" ON "HealthCareProgram"("studentId", "status");

-- CreateIndex
CREATE INDEX "HealthCareProgram_organizationId_isTemplate_idx" ON "HealthCareProgram"("organizationId", "isTemplate");

-- CreateIndex
CREATE INDEX "HealthDataRecord_studentId_dataType_measuredAt_idx" ON "HealthDataRecord"("studentId", "dataType", "measuredAt");

-- CreateIndex
CREATE UNIQUE INDEX "HealthDataRecord_studentId_provider_externalId_key" ON "HealthDataRecord"("studentId", "provider", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "HealthDeviceToken_tokenHash_key" ON "HealthDeviceToken"("tokenHash");

-- CreateIndex
CREATE INDEX "HealthDeviceToken_studentId_idx" ON "HealthDeviceToken"("studentId");

-- CreateIndex
CREATE INDEX "HealthAiUsage_userId_createdAt_idx" ON "HealthAiUsage"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "HealthAiUsage_feature_createdAt_idx" ON "HealthAiUsage"("feature", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformFeatureFlag_key_key" ON "PlatformFeatureFlag"("key");

-- CreateIndex
CREATE INDEX "HealthCycleEntry_studentId_startDate_idx" ON "HealthCycleEntry"("studentId", "startDate");

-- CreateIndex
CREATE UNIQUE INDEX "HealthFemaleLog_studentId_localDate_key" ON "HealthFemaleLog"("studentId", "localDate");

-- CreateIndex
CREATE INDEX "HealthHabit_studentId_archivedAt_idx" ON "HealthHabit"("studentId", "archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "HealthHabitLog_habitId_localDate_key" ON "HealthHabitLog"("habitId", "localDate");

-- AddForeignKey
ALTER TABLE "HealthProfessionalProfile" ADD CONSTRAINT "HealthProfessionalProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthCareLink" ADD CONSTRAINT "HealthCareLink_professionalUserId_fkey" FOREIGN KEY ("professionalUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthCareLink" ADD CONSTRAINT "HealthCareLink_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthProFeedbackReview" ADD CONSTRAINT "HealthProFeedbackReview_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthCareProgram" ADD CONSTRAINT "HealthCareProgram_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthDataRecord" ADD CONSTRAINT "HealthDataRecord_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthDeviceToken" ADD CONSTRAINT "HealthDeviceToken_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthCycleEntry" ADD CONSTRAINT "HealthCycleEntry_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthFemaleLog" ADD CONSTRAINT "HealthFemaleLog_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthHabit" ADD CONSTRAINT "HealthHabit_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthHabitLog" ADD CONSTRAINT "HealthHabitLog_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "HealthHabit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

