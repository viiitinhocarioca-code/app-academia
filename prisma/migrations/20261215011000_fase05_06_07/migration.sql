-- CreateEnum
CREATE TYPE "DifficultyRating" AS ENUM ('TOO_EASY', 'ADEQUATE', 'TOO_HARD');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SessionStatus" ADD VALUE 'PAUSED';
ALTER TYPE "SessionStatus" ADD VALUE 'PARTIALLY_COMPLETED';

-- AlterTable
ALTER TABLE "ExerciseSession" ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "instructionsSnapshot" JSONB,
ADD COLUMN     "lastLoadKgSnapshot" DOUBLE PRECISION,
ADD COLUMN     "notesSnapshot" TEXT,
ADD COLUMN     "skippedReason" TEXT;

-- AlterTable
ALTER TABLE "SetLog" ADD COLUMN     "clientMutationId" TEXT,
ADD COLUMN     "notes" TEXT;

-- AlterTable
ALTER TABLE "WorkoutFeedback" ADD COLUMN     "difficultyRating" "DifficultyRating";

-- AlterTable
ALTER TABLE "WorkoutSession" ADD COLUMN     "clientSessionUuid" TEXT,
ADD COLUMN     "currentExerciseIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "dayLabelSnapshot" TEXT,
ADD COLUMN     "lastSyncedAt" TIMESTAMP(3),
ADD COLUMN     "machineState" TEXT NOT NULL DEFAULT 'SET_IN_PROGRESS',
ADD COLUMN     "pausedAt" TIMESTAMP(3),
ADD COLUMN     "planNameSnapshot" TEXT,
ADD COLUMN     "restStateJson" JSONB;

-- CreateIndex
CREATE UNIQUE INDEX "SetLog_clientMutationId_key" ON "SetLog"("clientMutationId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutSession_clientSessionUuid_key" ON "WorkoutSession"("clientSessionUuid");
