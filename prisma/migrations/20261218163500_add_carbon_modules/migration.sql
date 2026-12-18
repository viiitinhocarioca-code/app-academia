-- CreateEnum
CREATE TYPE "RunningEnvironment" AS ENUM ('STREET', 'TREADMILL', 'BOTH');

-- CreateEnum
CREATE TYPE "RunningSessionStatus" AS ENUM ('IN_PROGRESS', 'PAUSED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RoutineItemType" AS ENUM ('PHYSICAL_ASSESSMENT', 'REASSESSMENT', 'CONSULTATION', 'HABIT', 'NUTRITION_PLACEHOLDER', 'SLEEP_PLACEHOLDER');

-- CreateEnum
CREATE TYPE "RoutineItemStatus" AS ENUM ('PENDING', 'COMPLETED', 'MISSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "NotificationEventType" AS ENUM ('WORKOUT_PUBLISHED', 'WORKOUT_UPDATED', 'RUNNING_SCHEDULED', 'RUNNING_GOAL_COMPLETED', 'HYDRATION_REMINDER', 'ASSESSMENT_AVAILABLE', 'REASSESSMENT_UPCOMING', 'STUDENT_INACTIVE', 'PLAN_EXPIRING');

-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN     "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "lastAccessAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "HydrationGoal" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "dailyTargetMl" INTEGER NOT NULL DEFAULT 2500,
    "reminderEnabled" BOOLEAN NOT NULL DEFAULT true,
    "reminderIntervalMin" INTEGER NOT NULL DEFAULT 120,
    "quietStartHour" INTEGER NOT NULL DEFAULT 22,
    "quietEndHour" INTEGER NOT NULL DEFAULT 7,
    "containersJson" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HydrationGoal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HydrationLog" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "volumeMl" INTEGER NOT NULL,
    "containerLabel" TEXT NOT NULL,
    "localDate" TEXT NOT NULL,
    "loggedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "clientMutationId" TEXT,
    "notes" TEXT,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "HydrationLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RunningPrescription" (
    "id" TEXT NOT NULL,
    "trainerId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "dailyGoalKm" DOUBLE PRECISION NOT NULL,
    "weeklyGoalKm" DOUBLE PRECISION NOT NULL,
    "runDaysOfWeek" INTEGER[] DEFAULT ARRAY[1, 3, 5]::INTEGER[],
    "restDaysOfWeek" INTEGER[] DEFAULT ARRAY[0, 2, 4, 6]::INTEGER[],
    "allowedEnvironment" "RunningEnvironment" NOT NULL DEFAULT 'BOTH',
    "expectedDurationMin" INTEGER,
    "targetPaceSecPerKm" INTEGER,
    "allowMultipleSessions" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RunningPrescription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RunningSession" (
    "id" TEXT NOT NULL,
    "trainerId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "prescriptionId" TEXT,
    "localDate" TEXT NOT NULL,
    "environment" "RunningEnvironment" NOT NULL,
    "status" "RunningSessionStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "distanceKm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "durationSeconds" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pausedAt" TIMESTAMP(3),
    "accumulatedPauseSec" INTEGER NOT NULL DEFAULT 0,
    "finishedAt" TIMESTAMP(3),
    "notes" TEXT,
    "clientSessionUuid" TEXT,
    "telemetryContractJson" JSONB,

    CONSTRAINT "RunningSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoutineScheduledItem" (
    "id" TEXT NOT NULL,
    "trainerId" TEXT,
    "studentId" TEXT NOT NULL,
    "type" "RoutineItemType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "scheduledDate" TEXT NOT NULL,
    "scheduledTime" TEXT,
    "status" "RoutineItemStatus" NOT NULL DEFAULT 'PENDING',
    "completedAt" TIMESTAMP(3),
    "metadataJson" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoutineScheduledItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainerRetentionConfig" (
    "id" TEXT NOT NULL,
    "trainerId" TEXT NOT NULL,
    "daysWithoutAccessAlert" INTEGER NOT NULL DEFAULT 5,
    "daysWithoutWorkoutAlert" INTEGER NOT NULL DEFAULT 4,
    "lowFrequencyMinPerWeek" INTEGER NOT NULL DEFAULT 2,
    "planExpiringDaysAhead" INTEGER NOT NULL DEFAULT 7,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrainerRetentionConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RetentionFollowUp" (
    "id" TEXT NOT NULL,
    "trainerId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "outcome" TEXT,
    "nextActionDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RetentionFollowUp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "trainerId" TEXT,
    "type" "NotificationEventType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "linkUrl" TEXT,
    "dedupeKey" TEXT,
    "readAt" TIMESTAMP(3),
    "metadataJson" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationPreference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "inAppEnabled" BOOLEAN NOT NULL DEFAULT true,
    "pushEnabled" BOOLEAN NOT NULL DEFAULT false,
    "hydrationReminderEnabled" BOOLEAN NOT NULL DEFAULT true,
    "hydrationFrequencyMin" INTEGER NOT NULL DEFAULT 120,
    "quietHoursEnabled" BOOLEAN NOT NULL DEFAULT true,
    "quietStartTime" TEXT NOT NULL DEFAULT '22:00',
    "quietEndTime" TEXT NOT NULL DEFAULT '07:00',
    "mutedTypes" "NotificationEventType"[] DEFAULT ARRAY[]::"NotificationEventType"[],
    "pushSubscriptionJson" JSONB,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationPreference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HydrationGoal_studentId_key" ON "HydrationGoal"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "HydrationLog_clientMutationId_key" ON "HydrationLog"("clientMutationId");

-- CreateIndex
CREATE INDEX "HydrationLog_studentId_localDate_idx" ON "HydrationLog"("studentId", "localDate");

-- CreateIndex
CREATE INDEX "HydrationLog_studentId_loggedAt_idx" ON "HydrationLog"("studentId", "loggedAt");

-- CreateIndex
CREATE INDEX "RunningPrescription_trainerId_studentId_isActive_idx" ON "RunningPrescription"("trainerId", "studentId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "RunningSession_clientSessionUuid_key" ON "RunningSession"("clientSessionUuid");

-- CreateIndex
CREATE INDEX "RunningSession_studentId_localDate_idx" ON "RunningSession"("studentId", "localDate");

-- CreateIndex
CREATE INDEX "RunningSession_trainerId_studentId_startedAt_idx" ON "RunningSession"("trainerId", "studentId", "startedAt");

-- CreateIndex
CREATE INDEX "RoutineScheduledItem_studentId_scheduledDate_idx" ON "RoutineScheduledItem"("studentId", "scheduledDate");

-- CreateIndex
CREATE INDEX "RoutineScheduledItem_trainerId_studentId_type_idx" ON "RoutineScheduledItem"("trainerId", "studentId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "TrainerRetentionConfig_trainerId_key" ON "TrainerRetentionConfig"("trainerId");

-- CreateIndex
CREATE INDEX "RetentionFollowUp_trainerId_studentId_createdAt_idx" ON "RetentionFollowUp"("trainerId", "studentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_dedupeKey_key" ON "Notification"("dedupeKey");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_createdAt_idx" ON "Notification"("userId", "readAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationPreference_userId_key" ON "NotificationPreference"("userId");

-- AddForeignKey
ALTER TABLE "HydrationGoal" ADD CONSTRAINT "HydrationGoal_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HydrationLog" ADD CONSTRAINT "HydrationLog_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RunningPrescription" ADD CONSTRAINT "RunningPrescription_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RunningPrescription" ADD CONSTRAINT "RunningPrescription_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RunningSession" ADD CONSTRAINT "RunningSession_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RunningSession" ADD CONSTRAINT "RunningSession_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RunningSession" ADD CONSTRAINT "RunningSession_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "RunningPrescription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutineScheduledItem" ADD CONSTRAINT "RoutineScheduledItem_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutineScheduledItem" ADD CONSTRAINT "RoutineScheduledItem_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainerRetentionConfig" ADD CONSTRAINT "TrainerRetentionConfig_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetentionFollowUp" ADD CONSTRAINT "RetentionFollowUp_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetentionFollowUp" ADD CONSTRAINT "RetentionFollowUp_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationPreference" ADD CONSTRAINT "NotificationPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

