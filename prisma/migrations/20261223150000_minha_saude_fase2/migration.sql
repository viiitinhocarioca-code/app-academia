-- CreateTable
CREATE TABLE "HealthMealDifficulty" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "localDate" TEXT NOT NULL,
    "mealPlanId" TEXT,
    "mealPlanMealId" TEXT,
    "mealLogId" TEXT,
    "mealTitle" TEXT NOT NULL,
    "reasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthMealDifficulty_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HealthMealDifficulty_studentId_localDate_idx" ON "HealthMealDifficulty"("studentId", "localDate");

-- AddForeignKey
ALTER TABLE "HealthMealDifficulty" ADD CONSTRAINT "HealthMealDifficulty_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

