-- CreateEnum
CREATE TYPE "ScheduledNotificationStatus" AS ENUM ('PENDING', 'SENT', 'CANCELLED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "ChallengeScope" AS ENUM ('INDIVIDUAL', 'COLLECTIVE_FUTURE');

-- CreateEnum
CREATE TYPE "ChallengePeriod" AS ENUM ('WEEKLY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "ChallengeMetricType" AS ENUM ('WORKOUTS', 'RUNNING_KM', 'HYDRATION_DAYS', 'ROUTINE_DAYS');

-- CreateEnum
CREATE TYPE "ChallengeStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "RetentionClassification" AS ENUM ('GREEN', 'YELLOW', 'RED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationEventType" ADD VALUE 'WORKOUT_SCHEDULED';
ALTER TYPE "NotificationEventType" ADD VALUE 'CONSULTATION_SCHEDULED';
ALTER TYPE "NotificationEventType" ADD VALUE 'DAILY_GOAL_COMPLETED';
ALTER TYPE "NotificationEventType" ADD VALUE 'ACHIEVEMENT_UNLOCKED';
ALTER TYPE "NotificationEventType" ADD VALUE 'STUDENT_RETURNED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "RoutineItemStatus" ADD VALUE 'IN_PROGRESS';
ALTER TYPE "RoutineItemStatus" ADD VALUE 'PARTIALLY_COMPLETED';
ALTER TYPE "RoutineItemStatus" ADD VALUE 'RESCHEDULED';

-- AlterTable
ALTER TABLE "HydrationGoal" ADD COLUMN     "reminderDaysOfWeek" INTEGER[] DEFAULT ARRAY[0, 1, 2, 3, 4, 5, 6]::INTEGER[],
ADD COLUMN     "reminderEndTime" TEXT NOT NULL DEFAULT '21:00',
ADD COLUMN     "reminderStartTime" TEXT NOT NULL DEFAULT '08:00',
ADD COLUMN     "suspendWhenGoalMet" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "RetentionFollowUp" ADD COLUMN     "alertCategory" TEXT,
ADD COLUMN     "internalNotes" TEXT,
ADD COLUMN     "resolvedAt" TIMESTAMP(3),
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'OPEN';

-- AlterTable
ALTER TABLE "TrainerRetentionConfig" ADD COLUMN     "assessmentOverdueDays" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "inactivityReturnDays" INTEGER NOT NULL DEFAULT 7,
ADD COLUMN     "ruleAssessmentOverdueEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "ruleConsultationMissedEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "ruleGoalMissedEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "ruleLowFrequencyEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "ruleNoAccessEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "ruleNoWorkoutEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "rulePlanExpiringEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "ruleReturnedEnabled" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "DailyCheckIn" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "localDate" TEXT NOT NULL,
    "mood" INTEGER NOT NULL,
    "energyLevel" INTEGER NOT NULL,
    "sleepQuality" INTEGER NOT NULL,
    "sleepHours" DOUBLE PRECISION,
    "fatigueLevel" INTEGER NOT NULL,
    "muscleRecovery" INTEGER NOT NULL,
    "motivationLevel" INTEGER NOT NULL,
    "notes" TEXT,
    "shareWithTrainer" BOOLEAN NOT NULL DEFAULT true,
    "clientMutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyCheckIn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScheduledNotification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "trainerId" TEXT,
    "type" "NotificationEventType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "linkUrl" TEXT,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "status" "ScheduledNotificationStatus" NOT NULL DEFAULT 'PENDING',
    "dedupeKey" TEXT,
    "metadataJson" JSONB NOT NULL DEFAULT '{}',
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScheduledNotification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RetentionAlertResolution" (
    "id" TEXT NOT NULL,
    "trainerId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "note" TEXT,
    "resolvedByUserId" TEXT,
    "resolvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RetentionAlertResolution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GamificationConfig" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "xpPerWorkout" INTEGER NOT NULL DEFAULT 100,
    "xpPerRun" INTEGER NOT NULL DEFAULT 90,
    "xpPerHydrationGoal" INTEGER NOT NULL DEFAULT 40,
    "xpPerRoutineComplete" INTEGER NOT NULL DEFAULT 50,
    "xpPerCheckIn" INTEGER NOT NULL DEFAULT 25,
    "xpPerAssessment" INTEGER NOT NULL DEFAULT 80,
    "xpPerLevelBase" INTEGER NOT NULL DEFAULT 250,
    "maxDailyWorkoutXpEvents" INTEGER NOT NULL DEFAULT 2,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GamificationConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentAchievement" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "tier" TEXT NOT NULL,
    "xpAwarded" INTEGER NOT NULL,
    "unlockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadataJson" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "StudentAchievement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "XpTransaction" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT,
    "xpAmount" INTEGER NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "XpTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentChallenge" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "trainerId" TEXT,
    "scope" "ChallengeScope" NOT NULL DEFAULT 'INDIVIDUAL',
    "period" "ChallengePeriod" NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "metricType" "ChallengeMetricType" NOT NULL,
    "targetValue" DOUBLE PRECISION NOT NULL,
    "currentValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "status" "ChallengeStatus" NOT NULL DEFAULT 'ACTIVE',
    "xpReward" INTEGER NOT NULL DEFAULT 120,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DailyCheckIn_clientMutationId_key" ON "DailyCheckIn"("clientMutationId");

-- CreateIndex
CREATE INDEX "DailyCheckIn_studentId_localDate_idx" ON "DailyCheckIn"("studentId", "localDate");

-- CreateIndex
CREATE UNIQUE INDEX "DailyCheckIn_studentId_localDate_key" ON "DailyCheckIn"("studentId", "localDate");

-- CreateIndex
CREATE UNIQUE INDEX "ScheduledNotification_dedupeKey_key" ON "ScheduledNotification"("dedupeKey");

-- CreateIndex
CREATE INDEX "ScheduledNotification_userId_status_scheduledFor_idx" ON "ScheduledNotification"("userId", "status", "scheduledFor");

-- CreateIndex
CREATE INDEX "RetentionAlertResolution_trainerId_studentId_idx" ON "RetentionAlertResolution"("trainerId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "RetentionAlertResolution_trainerId_studentId_eventKey_key" ON "RetentionAlertResolution"("trainerId", "studentId", "eventKey");

-- CreateIndex
CREATE UNIQUE INDEX "GamificationConfig_key_key" ON "GamificationConfig"("key");

-- CreateIndex
CREATE INDEX "StudentAchievement_studentId_unlockedAt_idx" ON "StudentAchievement"("studentId", "unlockedAt");

-- CreateIndex
CREATE UNIQUE INDEX "StudentAchievement_studentId_code_key" ON "StudentAchievement"("studentId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "XpTransaction_dedupeKey_key" ON "XpTransaction"("dedupeKey");

-- CreateIndex
CREATE INDEX "XpTransaction_studentId_createdAt_idx" ON "XpTransaction"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "StudentChallenge_studentId_status_endDate_idx" ON "StudentChallenge"("studentId", "status", "endDate");

-- CreateIndex
CREATE UNIQUE INDEX "StudentChallenge_studentId_code_startDate_key" ON "StudentChallenge"("studentId", "code", "startDate");

-- AddForeignKey
ALTER TABLE "DailyCheckIn" ADD CONSTRAINT "DailyCheckIn_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledNotification" ADD CONSTRAINT "ScheduledNotification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledNotification" ADD CONSTRAINT "ScheduledNotification_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetentionAlertResolution" ADD CONSTRAINT "RetentionAlertResolution_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetentionAlertResolution" ADD CONSTRAINT "RetentionAlertResolution_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAchievement" ADD CONSTRAINT "StudentAchievement_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XpTransaction" ADD CONSTRAINT "XpTransaction_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentChallenge" ADD CONSTRAINT "StudentChallenge_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentChallenge" ADD CONSTRAINT "StudentChallenge_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
