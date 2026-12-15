-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- AlterTable
ALTER TABLE "Exercise" ADD COLUMN     "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "bodyPart" TEXT,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "externalId" TEXT,
ADD COLUMN     "externalLicense" TEXT,
ADD COLUMN     "externalSource" TEXT,
ADD COLUMN     "instructionStepsEn" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "instructionStepsPt" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "instructionsEn" TEXT,
ADD COLUMN     "secondaryMuscles" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "targetMuscle" TEXT,
ADD COLUMN     "translationReviewed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "translationReviewedAt" TIMESTAMP(3),
ADD COLUMN     "translationReviewedBy" TEXT;

-- AlterTable
ALTER TABLE "ExerciseMedia" ADD COLUMN     "attribution" TEXT,
ADD COLUMN     "externalMediaRef" TEXT,
ADD COLUMN     "fileSizeBytes" INTEGER,
ADD COLUMN     "format" TEXT,
ADD COLUMN     "height" INTEGER,
ADD COLUMN     "isDistributable" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mimeType" TEXT,
ADD COLUMN     "sourceLicense" TEXT,
ADD COLUMN     "sourceName" TEXT,
ADD COLUMN     "width" INTEGER;

-- AlterTable
ALTER TABLE "WorkoutPlan" ADD COLUMN     "previousVersionId" TEXT,
ADD COLUMN     "publishedAt" TIMESTAMP(3),
ADD COLUMN     "status" "PlanStatus" NOT NULL DEFAULT 'PUBLISHED';

-- CreateTable
CREATE TABLE "ImportRun" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "totalRecords" INTEGER NOT NULL DEFAULT 0,
    "importedCount" INTEGER NOT NULL DEFAULT 0,
    "updatedCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "failuresJson" JSONB NOT NULL DEFAULT '[]',
    "licenseSummary" TEXT NOT NULL,

    CONSTRAINT "ImportRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Exercise_namePt_idx" ON "Exercise"("namePt");

-- CreateIndex
CREATE INDEX "Exercise_nameEn_idx" ON "Exercise"("nameEn");

-- CreateIndex
CREATE UNIQUE INDEX "Exercise_externalSource_externalId_key" ON "Exercise"("externalSource", "externalId");

-- CreateIndex
CREATE INDEX "ExerciseMedia_exerciseId_isDistributable_idx" ON "ExerciseMedia"("exerciseId", "isDistributable");

-- CreateIndex
CREATE INDEX "WorkoutPlan_trainerId_status_idx" ON "WorkoutPlan"("trainerId", "status");

