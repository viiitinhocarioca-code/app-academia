-- Additive migration: Nutrition Meal Builder V2
-- Preserves all existing MealPlan, MealPlanMeal, MealLog, Hydration and Notification records.

DO $$ BEGIN
  CREATE TYPE "MealLogStatus" AS ENUM ('PENDING', 'BUILDING', 'PARTIAL', 'COMPLETED', 'SKIPPED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "MealLog"
  ADD COLUMN IF NOT EXISTS "status" "MealLogStatus" NOT NULL DEFAULT 'COMPLETED',
  ADD COLUMN IF NOT EXISTS "prescribedTotalsJson" JSONB,
  ADD COLUMN IF NOT EXISTS "plannedTotalsJson" JSONB,
  ADD COLUMN IF NOT EXISTS "consumedTotalsJson" JSONB,
  ADD COLUMN IF NOT EXISTS "substitutionsJson" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "changeLogJson" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "repeatedFromLogId" TEXT,
  ADD COLUMN IF NOT EXISTS "favoriteId" TEXT;

CREATE TABLE IF NOT EXISTS "StudentFavoriteMeal" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "mealPlanId" TEXT,
  "mealPlanMealId" TEXT,
  "planVersion" INTEGER,
  "slotType" "MealSlotType" NOT NULL,
  "name" TEXT NOT NULL,
  "modality" "MealPrescriptionModality" NOT NULL DEFAULT 'FIXED',
  "selectedOptionId" TEXT,
  "selectedOptionName" TEXT,
  "selectionJson" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "totalsSnapshotJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StudentFavoriteMeal_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "StudentFavoriteMeal_studentId_createdAt_idx"
  ON "StudentFavoriteMeal"("studentId", "createdAt");

CREATE INDEX IF NOT EXISTS "StudentFavoriteMeal_studentId_slotType_idx"
  ON "StudentFavoriteMeal"("studentId", "slotType");

DO $$ BEGIN
  ALTER TABLE "StudentFavoriteMeal"
    ADD CONSTRAINT "StudentFavoriteMeal_studentId_fkey"
    FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
