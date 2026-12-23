-- Módulo Força: somente adições.
ALTER TYPE "NotificationEventType" ADD VALUE 'MEDICATION_REMINDER';
ALTER TYPE "NotificationEventType" ADD VALUE 'STRENGTH_ALERT';
ALTER TYPE "NotificationEventType" ADD VALUE 'CARE_TEAM_NOTICE';
ALTER TYPE "RoutineReminderType" ADD VALUE 'MEDICATION';
ALTER TABLE "WorkoutSession" ADD COLUMN "sessionMode" TEXT NOT NULL DEFAULT 'NORMAL';

CREATE TABLE "StrengthCareEnrollment" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "screeningJson" JSONB NOT NULL DEFAULT '{}',
    "needsClearance" BOOLEAN NOT NULL DEFAULT false,
    "hideNumbers" BOOLEAN NOT NULL DEFAULT false,
    "clearanceConfirmedAt" TIMESTAMP(3),
    "clearanceByUserId" TEXT,
    "screenedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StrengthCareEnrollment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DailyWellness" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "localDate" TEXT NOT NULL,
    "feeling" TEXT NOT NULL,
    "symptoms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "redFlags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "decision" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DailyWellness_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WeeklyStrengthCheckIn" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "weekStart" TEXT NOT NULL,
    "appetite" INTEGER NOT NULL,
    "energy" INTEGER NOT NULL,
    "daysAteAsPlanned" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WeeklyStrengthCheckIn_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MedicationTreatment" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "doseLabel" TEXT NOT NULL,
    "frequency" TEXT NOT NULL DEFAULT 'WEEKLY',
    "dayOfWeek" INTEGER,
    "reminderTime" TEXT NOT NULL DEFAULT '09:00',
    "reminderId" TEXT,
    "prescriber" TEXT,
    "nextVisitDate" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MedicationTreatment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MedicationApplication" (
    "id" TEXT NOT NULL,
    "treatmentId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "localDate" TEXT NOT NULL,
    "localTime" TEXT,
    "site" TEXT NOT NULL,
    "doseLabel" TEXT NOT NULL,
    "notes" TEXT,
    "clientMutationId" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MedicationApplication_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ChairStandTest" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "localDate" TEXT NOT NULL,
    "repetitions" INTEGER NOT NULL,
    "recordedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChairStandTest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EasyProteinItem" (
    "id" TEXT NOT NULL,
    "nutritionistId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "portion" TEXT NOT NULL,
    "proteinGrams" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EasyProteinItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PushSubscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StrengthCareEnrollment_studentId_key" ON "StrengthCareEnrollment"("studentId");
CREATE UNIQUE INDEX "DailyWellness_studentId_localDate_key" ON "DailyWellness"("studentId", "localDate");
CREATE UNIQUE INDEX "WeeklyStrengthCheckIn_studentId_weekStart_key" ON "WeeklyStrengthCheckIn"("studentId", "weekStart");
CREATE INDEX "MedicationTreatment_studentId_active_idx" ON "MedicationTreatment"("studentId", "active");
CREATE UNIQUE INDEX "MedicationApplication_clientMutationId_key" ON "MedicationApplication"("clientMutationId");
CREATE INDEX "MedicationApplication_studentId_localDate_idx" ON "MedicationApplication"("studentId", "localDate");
CREATE UNIQUE INDEX "ChairStandTest_studentId_localDate_key" ON "ChairStandTest"("studentId", "localDate");
CREATE INDEX "EasyProteinItem_studentId_idx" ON "EasyProteinItem"("studentId");
CREATE INDEX "EasyProteinItem_nutritionistId_studentId_idx" ON "EasyProteinItem"("nutritionistId", "studentId");
CREATE UNIQUE INDEX "PushSubscription_endpoint_key" ON "PushSubscription"("endpoint");
CREATE INDEX "PushSubscription_userId_idx" ON "PushSubscription"("userId");

ALTER TABLE "StrengthCareEnrollment" ADD CONSTRAINT "StrengthCareEnrollment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DailyWellness" ADD CONSTRAINT "DailyWellness_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WeeklyStrengthCheckIn" ADD CONSTRAINT "WeeklyStrengthCheckIn_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MedicationTreatment" ADD CONSTRAINT "MedicationTreatment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MedicationApplication" ADD CONSTRAINT "MedicationApplication_treatmentId_fkey" FOREIGN KEY ("treatmentId") REFERENCES "MedicationTreatment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MedicationApplication" ADD CONSTRAINT "MedicationApplication_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChairStandTest" ADD CONSTRAINT "ChairStandTest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EasyProteinItem" ADD CONSTRAINT "EasyProteinItem_nutritionistId_fkey" FOREIGN KEY ("nutritionistId") REFERENCES "NutritionistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EasyProteinItem" ADD CONSTRAINT "EasyProteinItem_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PushSubscription" ADD CONSTRAINT "PushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
