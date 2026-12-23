-- Running Pro Platform: Additive, non-destructive schema evolution

-- Expand RunningWorkoutType enum
ALTER TYPE "RunningWorkoutType" ADD VALUE IF NOT EXISTS 'EASY_RUN';
ALTER TYPE "RunningWorkoutType" ADD VALUE IF NOT EXISTS 'SPRINTS';
ALTER TYPE "RunningWorkoutType" ADD VALUE IF NOT EXISTS 'HILL_TRAINING';
ALTER TYPE "RunningWorkoutType" ADD VALUE IF NOT EXISTS 'RACE_SIMULATION';
ALTER TYPE "RunningWorkoutType" ADD VALUE IF NOT EXISTS 'CUSTOM';

-- Expand ActivityDataSource enum
ALTER TYPE "ActivityDataSource" ADD VALUE IF NOT EXISTS 'STRAVA';
ALTER TYPE "ActivityDataSource" ADD VALUE IF NOT EXISTS 'APPLE_WATCH';
ALTER TYPE "ActivityDataSource" ADD VALUE IF NOT EXISTS 'APPLE_HEALTH';
ALTER TYPE "ActivityDataSource" ADD VALUE IF NOT EXISTS 'GARMIN';
ALTER TYPE "ActivityDataSource" ADD VALUE IF NOT EXISTS 'GALAXY_WATCH';
ALTER TYPE "ActivityDataSource" ADD VALUE IF NOT EXISTS 'WEAR_OS';
ALTER TYPE "ActivityDataSource" ADD VALUE IF NOT EXISTS 'HEALTH_CONNECT';

-- New enums
DO $$ BEGIN
  CREATE TYPE "RunningDifficultyLevel" AS ENUM ('VERY_EASY', 'EASY', 'MODERATE', 'HARD', 'VERY_HARD');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "RunningScheduledStatus" AS ENUM ('SCHEDULED', 'LOCKED', 'COMPLETED', 'PARTIAL', 'MISSED', 'REST', 'RESCHEDULED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "RunningAlertType" AS ENUM ('VERY_HARD_RUN', 'REPEATED_HIGH_DIFFICULTY', 'PARTIAL_RUN', 'DISTANCE_DEVIATION', 'PACE_OUT_OF_RANGE', 'CONTACT_REQUESTED', 'DISCOMFORT_REPORTED', 'LOW_FREQUENCY', 'NO_ACTIVITY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "RunningImportStatus" AS ENUM ('LOCAL', 'IMPORTED', 'RECONCILED', 'DUPLICATE_IGNORED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Additive columns on RunningPrescription
ALTER TABLE "RunningPrescription"
  ADD COLUMN IF NOT EXISTS "kmTargetsJson" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "cycleName" TEXT,
  ADD COLUMN IF NOT EXISTS "cycleStartDate" TEXT,
  ADD COLUMN IF NOT EXISTS "cycleEndDate" TEXT,
  ADD COLUMN IF NOT EXISTS "rescheduleAllowed" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "releaseDaysAhead" INTEGER NOT NULL DEFAULT 0;

-- New tables
CREATE TABLE IF NOT EXISTS "RunningGroup" (
  "id" TEXT NOT NULL,
  "trainerId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "targetLevel" TEXT,
  "defaultWeeklyKm" DOUBLE PRECISION,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RunningGroup_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RunningGroupMember" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RunningGroupMember_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RunningScheduledWorkout" (
  "id" TEXT NOT NULL,
  "trainerId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "groupId" TEXT,
  "prescriptionId" TEXT,
  "templateId" TEXT,
  "cycleName" TEXT,
  "title" TEXT NOT NULL,
  "goal" TEXT,
  "scheduledDate" TEXT NOT NULL,
  "releaseAt" TIMESTAMP(3),
  "lockedUntilDate" TEXT,
  "rescheduleAllowed" BOOLEAN NOT NULL DEFAULT true,
  "rescheduledFromDate" TEXT,
  "workoutType" "RunningWorkoutType" NOT NULL DEFAULT 'CONTINUOUS',
  "allowedEnvironment" "RunningEnvironment" NOT NULL DEFAULT 'BOTH',
  "targetDistanceKm" DOUBLE PRECISION,
  "estimatedDurationSec" INTEGER,
  "targetPaceSecPerKm" INTEGER,
  "paceMinSecPerKm" INTEGER,
  "paceMaxSecPerKm" INTEGER,
  "intensityLabel" TEXT,
  "targetRpe" INTEGER,
  "stagesJson" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "kmTargetsJson" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "notes" TEXT,
  "status" "RunningScheduledStatus" NOT NULL DEFAULT 'SCHEDULED',
  "isRestDay" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RunningScheduledWorkout_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RunningRaceGoal" (
  "id" TEXT NOT NULL,
  "trainerId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "raceName" TEXT NOT NULL,
  "raceDate" TEXT NOT NULL,
  "distanceKm" DOUBLE PRECISION NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'CUSTOM',
  "objective" TEXT,
  "targetTimeSeconds" INTEGER,
  "paceStrategyJson" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "prepStartDate" TEXT,
  "notes" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "approvedByTrainer" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RunningRaceGoal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RunningSessionFeedback" (
  "id" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "trainerId" TEXT NOT NULL,
  "difficultyLevel" "RunningDifficultyLevel" NOT NULL,
  "rpe" INTEGER,
  "completedAsPlanned" BOOLEAN,
  "neededExtraWalk" BOOLEAN,
  "paceDifficulty" BOOLEAN,
  "feltDiscomfort" BOOLEAN,
  "wantsTrainerContact" BOOLEAN,
  "comment" TEXT,
  "trainerReply" TEXT,
  "trainerRepliedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RunningSessionFeedback_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RunningAlert" (
  "id" TEXT NOT NULL,
  "trainerId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "sessionId" TEXT,
  "feedbackId" TEXT,
  "alertType" "RunningAlertType" NOT NULL,
  "severity" TEXT NOT NULL DEFAULT 'WARNING',
  "reason" TEXT NOT NULL,
  "resolvedAt" TIMESTAMP(3),
  "resolvedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RunningAlert_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RunningExternalSyncAudit" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "externalActivityId" TEXT NOT NULL,
  "matchedSessionId" TEXT,
  "action" TEXT NOT NULL,
  "payloadSummaryJson" JSONB,
  "isTestFixture" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RunningExternalSyncAudit_pkey" PRIMARY KEY ("id")
);

-- Additive columns on RunningSession
ALTER TABLE "RunningSession"
  ADD COLUMN IF NOT EXISTS "scheduledWorkoutId" TEXT,
  ADD COLUMN IF NOT EXISTS "movingDurationSeconds" INTEGER,
  ADD COLUMN IF NOT EXISTS "pausedDurationSeconds" INTEGER,
  ADD COLUMN IF NOT EXISTS "stageTimesJson" JSONB,
  ADD COLUMN IF NOT EXISTS "plannedVsActualJson" JSONB,
  ADD COLUMN IF NOT EXISTS "physiologicalJson" JSONB,
  ADD COLUMN IF NOT EXISTS "biomechanicsJson" JSONB,
  ADD COLUMN IF NOT EXISTS "routeMetaJson" JSONB,
  ADD COLUMN IF NOT EXISTS "dataReliabilityFlag" TEXT NOT NULL DEFAULT 'VERIFIED',
  ADD COLUMN IF NOT EXISTS "anomalyReason" TEXT,
  ADD COLUMN IF NOT EXISTS "correctedByUserId" TEXT,
  ADD COLUMN IF NOT EXISTS "correctedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "externalProvider" TEXT,
  ADD COLUMN IF NOT EXISTS "externalDeviceName" TEXT,
  ADD COLUMN IF NOT EXISTS "syncedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "importStatus" "RunningImportStatus" NOT NULL DEFAULT 'LOCAL',
  ADD COLUMN IF NOT EXISTS "isEstimatedMetricsJson" JSONB,
  ADD COLUMN IF NOT EXISTS "shareWithNutritionist" BOOLEAN NOT NULL DEFAULT true;

-- Indexes
CREATE INDEX IF NOT EXISTS "RunningGroup_trainerId_idx" ON "RunningGroup"("trainerId");
CREATE UNIQUE INDEX IF NOT EXISTS "RunningGroupMember_groupId_studentId_key" ON "RunningGroupMember"("groupId", "studentId");
CREATE INDEX IF NOT EXISTS "RunningGroupMember_studentId_idx" ON "RunningGroupMember"("studentId");
CREATE INDEX IF NOT EXISTS "RunningScheduledWorkout_studentId_scheduledDate_idx" ON "RunningScheduledWorkout"("studentId", "scheduledDate");
CREATE INDEX IF NOT EXISTS "RunningScheduledWorkout_trainerId_scheduledDate_idx" ON "RunningScheduledWorkout"("trainerId", "scheduledDate");
CREATE INDEX IF NOT EXISTS "RunningScheduledWorkout_trainerId_cycleName_idx" ON "RunningScheduledWorkout"("trainerId", "cycleName");
CREATE INDEX IF NOT EXISTS "RunningRaceGoal_studentId_raceDate_idx" ON "RunningRaceGoal"("studentId", "raceDate");
CREATE INDEX IF NOT EXISTS "RunningRaceGoal_trainerId_raceDate_idx" ON "RunningRaceGoal"("trainerId", "raceDate");
CREATE UNIQUE INDEX IF NOT EXISTS "RunningSessionFeedback_sessionId_key" ON "RunningSessionFeedback"("sessionId");
CREATE INDEX IF NOT EXISTS "RunningSessionFeedback_trainerId_createdAt_idx" ON "RunningSessionFeedback"("trainerId", "createdAt");
CREATE INDEX IF NOT EXISTS "RunningSessionFeedback_studentId_createdAt_idx" ON "RunningSessionFeedback"("studentId", "createdAt");
CREATE INDEX IF NOT EXISTS "RunningAlert_trainerId_resolvedAt_createdAt_idx" ON "RunningAlert"("trainerId", "resolvedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "RunningAlert_studentId_createdAt_idx" ON "RunningAlert"("studentId", "createdAt");
CREATE INDEX IF NOT EXISTS "RunningExternalSyncAudit_studentId_provider_externalActivityId_idx" ON "RunningExternalSyncAudit"("studentId", "provider", "externalActivityId");
CREATE INDEX IF NOT EXISTS "RunningSession_studentId_externalProvider_externalActivityId_idx" ON "RunningSession"("studentId", "externalProvider", "externalActivityId");
CREATE INDEX IF NOT EXISTS "RunningSession_scheduledWorkoutId_idx" ON "RunningSession"("scheduledWorkoutId");

-- Foreign Keys (idempotent guards)
DO $$ BEGIN
  ALTER TABLE "RunningGroup" ADD CONSTRAINT "RunningGroup_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningGroupMember" ADD CONSTRAINT "RunningGroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "RunningGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningGroupMember" ADD CONSTRAINT "RunningGroupMember_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningScheduledWorkout" ADD CONSTRAINT "RunningScheduledWorkout_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningScheduledWorkout" ADD CONSTRAINT "RunningScheduledWorkout_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningScheduledWorkout" ADD CONSTRAINT "RunningScheduledWorkout_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "RunningGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningScheduledWorkout" ADD CONSTRAINT "RunningScheduledWorkout_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "RunningPrescription"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningRaceGoal" ADD CONSTRAINT "RunningRaceGoal_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningRaceGoal" ADD CONSTRAINT "RunningRaceGoal_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningSessionFeedback" ADD CONSTRAINT "RunningSessionFeedback_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "RunningSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningSessionFeedback" ADD CONSTRAINT "RunningSessionFeedback_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningSessionFeedback" ADD CONSTRAINT "RunningSessionFeedback_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningAlert" ADD CONSTRAINT "RunningAlert_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningAlert" ADD CONSTRAINT "RunningAlert_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningAlert" ADD CONSTRAINT "RunningAlert_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "RunningSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningAlert" ADD CONSTRAINT "RunningAlert_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "RunningSessionFeedback"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningExternalSyncAudit" ADD CONSTRAINT "RunningExternalSyncAudit_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "RunningSession" ADD CONSTRAINT "RunningSession_scheduledWorkoutId_fkey" FOREIGN KEY ("scheduledWorkoutId") REFERENCES "RunningScheduledWorkout"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
