-- CreateEnum
CREATE TYPE "AssessmentStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "ProgressPhotoPose" AS ENUM ('FRONT', 'SIDE', 'BACK');

-- CreateEnum
CREATE TYPE "RunningWorkoutType" AS ENUM ('CONTINUOUS', 'DISTANCE', 'DURATION', 'RECOVERY', 'LONG_RUN', 'INTERVAL', 'FARTLEK', 'PROGRESSIVE', 'TEMPO_RUN', 'WALK', 'RUN_WALK', 'TREADMILL', 'HYBRID');

-- CreateEnum
CREATE TYPE "ActivityDataSource" AS ENUM ('MANUAL_LOG', 'APP_TIMER', 'APP_GPS', 'EXTERNAL_DEVICE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationEventType" ADD VALUE 'WORKOUT_COMPLETED';
ALTER TYPE "NotificationEventType" ADD VALUE 'FEEDBACK_RECEIVED';

-- AlterTable
ALTER TABLE "ExerciseSession" ADD COLUMN     "substitutedFromExerciseId" TEXT,
ADD COLUMN     "substitutionReason" TEXT;

-- AlterTable
ALTER TABLE "RunningPrescription" ADD COLUMN     "goal" TEXT,
ADD COLUMN     "intensityLabel" TEXT,
ADD COLUMN     "paceMaxSecPerKm" INTEGER,
ADD COLUMN     "paceMinSecPerKm" INTEGER,
ADD COLUMN     "scheduledDate" TEXT,
ADD COLUMN     "stagesJson" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "targetRpe" INTEGER,
ADD COLUMN     "title" TEXT,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "workoutType" "RunningWorkoutType" NOT NULL DEFAULT 'CONTINUOUS';

-- AlterTable
ALTER TABLE "RunningSession" ADD COLUMN     "activeDurationSeconds" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "autoPausedSeconds" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "dataQualityFlag" TEXT NOT NULL DEFAULT 'COMPLETE',
ADD COLUMN     "dataSource" "ActivityDataSource" NOT NULL DEFAULT 'APP_TIMER',
ADD COLUMN     "elevationGainM" DOUBLE PRECISION,
ADD COLUMN     "externalActivityId" TEXT,
ADD COLUMN     "feedbackComment" TEXT,
ADD COLUMN     "hideStartEndOnShare" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "linkedWorkoutDayId" TEXT,
ADD COLUMN     "routePointsJson" JSONB,
ADD COLUMN     "routePrivate" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "rpe" INTEGER,
ADD COLUMN     "splitsJson" JSONB,
ADD COLUMN     "treadmillInclinePct" DOUBLE PRECISION,
ADD COLUMN     "treadmillSpeedKmH" DOUBLE PRECISION,
ADD COLUMN     "workoutType" "RunningWorkoutType" NOT NULL DEFAULT 'CONTINUOUS';

-- AlterTable
ALTER TABLE "WorkoutDay" ADD COLUMN     "cardioConfigJson" JSONB;

-- AlterTable
ALTER TABLE "WorkoutExercise" ADD COLUMN     "alternativeExerciseIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "StudentAnamnesis" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "trainerId" TEXT NOT NULL,
    "sportExperience" TEXT,
    "weeklyTrainingFreq" INTEGER,
    "primaryGoals" TEXT,
    "reportedLimitations" TEXT,
    "injuryHistory" TEXT,
    "surgeriesHistory" TEXT,
    "healthConditions" TEXT,
    "voluntaryMedications" TEXT,
    "preferences" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentAnamnesis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhysicalAssessment" (
    "id" TEXT NOT NULL,
    "trainerId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "previousVersionId" TEXT,
    "status" "AssessmentStatus" NOT NULL DEFAULT 'DRAFT',
    "assessmentDate" TEXT NOT NULL,
    "nextAssessmentDate" TEXT,
    "weightKg" DOUBLE PRECISION,
    "heightCm" DOUBLE PRECISION,
    "bmi" DOUBLE PRECISION,
    "goal" TEXT,
    "notes" TEXT,
    "measurementUnit" TEXT NOT NULL DEFAULT 'cm',
    "methodology" TEXT,
    "measurementsJson" JSONB NOT NULL DEFAULT '{}',
    "compositionJson" JSONB NOT NULL DEFAULT '{}',
    "revisionHistoryJson" JSONB NOT NULL DEFAULT '[]',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhysicalAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgressPhoto" (
    "id" TEXT NOT NULL,
    "trainerId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "assessmentId" TEXT,
    "pose" "ProgressPhotoPose" NOT NULL,
    "takenDate" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "shareWithTrainer" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProgressPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RunningWorkoutTemplate" (
    "id" TEXT NOT NULL,
    "trainerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "workoutType" "RunningWorkoutType" NOT NULL DEFAULT 'CONTINUOUS',
    "defaultEnvironment" "RunningEnvironment" NOT NULL DEFAULT 'BOTH',
    "estimatedDistanceKm" DOUBLE PRECISION,
    "estimatedDurationMin" INTEGER,
    "stagesJson" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RunningWorkoutTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StudentAnamnesis_studentId_key" ON "StudentAnamnesis"("studentId");

-- CreateIndex
CREATE INDEX "StudentAnamnesis_trainerId_studentId_idx" ON "StudentAnamnesis"("trainerId", "studentId");

-- CreateIndex
CREATE INDEX "PhysicalAssessment_trainerId_studentId_assessmentDate_idx" ON "PhysicalAssessment"("trainerId", "studentId", "assessmentDate");

-- CreateIndex
CREATE INDEX "PhysicalAssessment_studentId_status_idx" ON "PhysicalAssessment"("studentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ProgressPhoto_storageKey_key" ON "ProgressPhoto"("storageKey");

-- CreateIndex
CREATE INDEX "ProgressPhoto_studentId_takenDate_idx" ON "ProgressPhoto"("studentId", "takenDate");

-- CreateIndex
CREATE INDEX "RunningWorkoutTemplate_trainerId_idx" ON "RunningWorkoutTemplate"("trainerId");

-- AddForeignKey
ALTER TABLE "StudentAnamnesis" ADD CONSTRAINT "StudentAnamnesis_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAnamnesis" ADD CONSTRAINT "StudentAnamnesis_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhysicalAssessment" ADD CONSTRAINT "PhysicalAssessment_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhysicalAssessment" ADD CONSTRAINT "PhysicalAssessment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressPhoto" ADD CONSTRAINT "ProgressPhoto_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressPhoto" ADD CONSTRAINT "ProgressPhoto_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressPhoto" ADD CONSTRAINT "ProgressPhoto_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "PhysicalAssessment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RunningWorkoutTemplate" ADD CONSTRAINT "RunningWorkoutTemplate_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

