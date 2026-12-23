-- AlterTable
ALTER TABLE "MedicationApplication" ADD COLUMN     "divergenceNote" TEXT,
ADD COLUMN     "doseMg" DECIMAL(10,3),
ADD COLUMN     "expiresOn" TEXT,
ADD COLUMN     "inventoryLotId" TEXT,
ADD COLUMN     "lotNumber" TEXT,
ADD COLUMN     "prescriptionVersionId" TEXT,
ADD COLUMN     "siteNotes" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "volumeMl" DECIMAL(10,3);

-- AlterTable
ALTER TABLE "MedicationTreatment" ADD COLUMN     "activeIngredient" TEXT,
ADD COLUMN     "concentrationMgPerMl" DECIMAL(10,3),
ADD COLUMN     "manufacturer" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "pausedAt" TIMESTAMP(3),
ADD COLUMN     "presentation" TEXT;

-- CreateTable
CREATE TABLE "HealthProfile" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "moduleEnabled" BOOLEAN NOT NULL DEFAULT true,
    "showMedicationOnLock" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthPrescriptionVersion" (
    "id" TEXT NOT NULL,
    "treatmentId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "prescribedDoseMg" DECIMAL(10,3),
    "prescribedVolumeMl" DECIMAL(10,3),
    "scheduleType" TEXT NOT NULL DEFAULT 'WEEKLY',
    "intervalDays" INTEGER,
    "weekday" INTEGER,
    "timeOfDay" TEXT NOT NULL DEFAULT '09:00',
    "effectiveFrom" TEXT NOT NULL,
    "effectiveTo" TEXT,
    "source" TEXT NOT NULL DEFAULT 'USER_INFORMED',
    "prescriberName" TEXT,
    "documentId" TEXT,
    "notes" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthPrescriptionVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthInventoryLot" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "treatmentId" TEXT,
    "medicationName" TEXT NOT NULL,
    "presentation" TEXT,
    "stockUnit" TEXT NOT NULL DEFAULT 'caixa',
    "quantityPurchased" DECIMAL(10,2) NOT NULL,
    "boxes" INTEGER,
    "devices" INTEGER,
    "lotNumber" TEXT,
    "expiresOn" TEXT,
    "purchasedOn" TEXT,
    "pricePaid" DECIMAL(12,2),
    "store" TEXT,
    "receiptDocumentId" TEXT,
    "notes" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthInventoryLot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthInventoryMovement" (
    "id" TEXT NOT NULL,
    "lotId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL,
    "applicationId" TEXT,
    "reason" TEXT,
    "actorUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthInventoryMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthDailyCheckIn" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "localDate" TEXT NOT NULL,
    "appetite" INTEGER,
    "energy" INTEGER,
    "sleep" INTEGER,
    "wellbeing" INTEGER,
    "satiety" INTEGER,
    "trainingReadiness" INTEGER,
    "mealQuality" INTEGER,
    "bowel" INTEGER,
    "noSymptoms" BOOLEAN NOT NULL DEFAULT false,
    "symptoms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthDailyCheckIn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthSymptomRecord" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "localDate" TEXT NOT NULL,
    "symptomCode" TEXT NOT NULL,
    "customLabel" TEXT,
    "intensity" TEXT NOT NULL,
    "durationMinutes" INTEGER,
    "impactActivities" BOOLEAN NOT NULL DEFAULT false,
    "impactEating" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthSymptomRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthAppointment" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "localDate" TEXT NOT NULL,
    "localTime" TEXT,
    "professionalName" TEXT,
    "location" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthAppointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthNotificationPreference" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "enabledCategories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "leadMinutes" INTEGER NOT NULL DEFAULT 60,
    "checkInTime" TEXT NOT NULL DEFAULT '20:00',
    "lowStockThreshold" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthNotificationPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthRecordRevision" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorUserId" TEXT,
    "beforeJson" JSONB,
    "afterJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthRecordRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthConsentEvent" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "grantId" TEXT,
    "granteeUserId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "actorUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthConsentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HealthProfile_studentId_key" ON "HealthProfile"("studentId");

-- CreateIndex
CREATE INDEX "HealthPrescriptionVersion_studentId_treatmentId_idx" ON "HealthPrescriptionVersion"("studentId", "treatmentId");

-- CreateIndex
CREATE UNIQUE INDEX "HealthPrescriptionVersion_treatmentId_version_key" ON "HealthPrescriptionVersion"("treatmentId", "version");

-- CreateIndex
CREATE INDEX "HealthInventoryLot_studentId_archivedAt_idx" ON "HealthInventoryLot"("studentId", "archivedAt");

-- CreateIndex
CREATE INDEX "HealthInventoryMovement_lotId_createdAt_idx" ON "HealthInventoryMovement"("lotId", "createdAt");

-- CreateIndex
CREATE INDEX "HealthInventoryMovement_studentId_createdAt_idx" ON "HealthInventoryMovement"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "HealthDailyCheckIn_studentId_localDate_idx" ON "HealthDailyCheckIn"("studentId", "localDate");

-- CreateIndex
CREATE UNIQUE INDEX "HealthDailyCheckIn_studentId_localDate_key" ON "HealthDailyCheckIn"("studentId", "localDate");

-- CreateIndex
CREATE INDEX "HealthSymptomRecord_studentId_localDate_idx" ON "HealthSymptomRecord"("studentId", "localDate");

-- CreateIndex
CREATE INDEX "HealthAppointment_studentId_localDate_idx" ON "HealthAppointment"("studentId", "localDate");

-- CreateIndex
CREATE UNIQUE INDEX "HealthNotificationPreference_studentId_key" ON "HealthNotificationPreference"("studentId");

-- CreateIndex
CREATE INDEX "HealthRecordRevision_entityType_entityId_idx" ON "HealthRecordRevision"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "HealthRecordRevision_studentId_createdAt_idx" ON "HealthRecordRevision"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "HealthConsentEvent_studentId_createdAt_idx" ON "HealthConsentEvent"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "MedicationApplication_treatmentId_localDate_idx" ON "MedicationApplication"("treatmentId", "localDate");

-- AddForeignKey
ALTER TABLE "MedicationApplication" ADD CONSTRAINT "MedicationApplication_prescriptionVersionId_fkey" FOREIGN KEY ("prescriptionVersionId") REFERENCES "HealthPrescriptionVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicationApplication" ADD CONSTRAINT "MedicationApplication_inventoryLotId_fkey" FOREIGN KEY ("inventoryLotId") REFERENCES "HealthInventoryLot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthProfile" ADD CONSTRAINT "HealthProfile_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthPrescriptionVersion" ADD CONSTRAINT "HealthPrescriptionVersion_treatmentId_fkey" FOREIGN KEY ("treatmentId") REFERENCES "MedicationTreatment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthPrescriptionVersion" ADD CONSTRAINT "HealthPrescriptionVersion_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthInventoryLot" ADD CONSTRAINT "HealthInventoryLot_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthInventoryLot" ADD CONSTRAINT "HealthInventoryLot_treatmentId_fkey" FOREIGN KEY ("treatmentId") REFERENCES "MedicationTreatment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthInventoryMovement" ADD CONSTRAINT "HealthInventoryMovement_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "HealthInventoryLot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthInventoryMovement" ADD CONSTRAINT "HealthInventoryMovement_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthInventoryMovement" ADD CONSTRAINT "HealthInventoryMovement_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "MedicationApplication"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthDailyCheckIn" ADD CONSTRAINT "HealthDailyCheckIn_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthSymptomRecord" ADD CONSTRAINT "HealthSymptomRecord_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthAppointment" ADD CONSTRAINT "HealthAppointment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthNotificationPreference" ADD CONSTRAINT "HealthNotificationPreference_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthRecordRevision" ADD CONSTRAINT "HealthRecordRevision_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthConsentEvent" ADD CONSTRAINT "HealthConsentEvent_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
