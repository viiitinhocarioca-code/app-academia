-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationEventType" ADD VALUE 'CONSULTING_DUE_REMINDER';
ALTER TYPE "NotificationEventType" ADD VALUE 'CONSULTING_PAYMENT_CONFIRMED';
ALTER TYPE "NotificationEventType" ADD VALUE 'CLINIC_APPOINTMENT_REMINDER';
ALTER TYPE "NotificationEventType" ADD VALUE 'EXERCISE_SUBSTITUTION_ALERT';
ALTER TYPE "NotificationEventType" ADD VALUE 'SCHEDULED_PLAN_PUBLISHED';

-- AlterEnum
ALTER TYPE "OrgMemberRole" ADD VALUE 'RECEPTIONIST';

-- AlterTable
ALTER TABLE "Exercise" ADD COLUMN     "classificationStatus" TEXT NOT NULL DEFAULT 'UNCLASSIFIED',
ADD COLUMN     "classificationValidatedAt" TIMESTAMP(3),
ADD COLUMN     "classificationValidatedBy" TEXT,
ADD COLUMN     "executionAngle" TEXT,
ADD COLUMN     "executionModality" TEXT,
ADD COLUMN     "globalReviewNote" TEXT,
ADD COLUMN     "globalSubmissionStatus" TEXT,
ADD COLUMN     "gripType" TEXT,
ADD COLUMN     "isCustom" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "jointsInvolved" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "laterality" TEXT,
ADD COLUMN     "movementPattern" TEXT,
ADD COLUMN     "muscleRegion" TEXT,
ADD COLUMN     "organizationId" TEXT,
ADD COLUMN     "relatedExerciseIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "resistanceType" TEXT,
ADD COLUMN     "stabilityProfile" TEXT,
ADD COLUMN     "technicalReferences" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "ExerciseSession" ADD COLUMN     "allowReorder" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "blockIdSnapshot" TEXT,
ADD COLUMN     "blockOrderLocked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "methodConfigSnapshot" JSONB,
ADD COLUMN     "substitutionAuthType" TEXT,
ADD COLUMN     "trainingMethodSnapshot" TEXT NOT NULL DEFAULT 'TRADITIONAL';

-- AlterTable
ALTER TABLE "NutritionistProfile" ADD COLUMN     "whatsappEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "whatsappNumber" TEXT;

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "businessDocument" TEXT,
ADD COLUMN     "clinicType" TEXT NOT NULL DEFAULT 'GYM',
ADD COLUMN     "openingHoursJson" JSONB,
ADD COLUMN     "servicesOffered" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "SetLog" ADD COLUMN     "durationSeconds" INTEGER,
ADD COLUMN     "rir" INTEGER,
ADD COLUMN     "stageLabel" TEXT,
ADD COLUMN     "subSetIndex" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN     "activeGymId" TEXT,
ADD COLUMN     "primaryGymId" TEXT,
ADD COLUMN     "travelEnvironmentType" TEXT,
ADD COLUMN     "travelModeActive" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "TrainerProfile" ADD COLUMN     "whatsappEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "whatsappNumber" TEXT;

-- AlterTable
ALTER TABLE "WorkoutExercise" ADD COLUMN     "allowReorder" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "allowSubstitution" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "alternativeConfigsJson" JSONB,
ADD COLUMN     "blockId" TEXT,
ADD COLUMN     "blockLabel" TEXT,
ADD COLUMN     "blockOrderLocked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "blockedAlternativeIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "methodConfigJson" JSONB,
ADD COLUMN     "rirTarget" INTEGER,
ADD COLUMN     "trainingMethod" TEXT NOT NULL DEFAULT 'TRADITIONAL';

-- AlterTable
ALTER TABLE "WorkoutPlan" ADD COLUMN     "approvedForScheduledPublish" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "programId" TEXT,
ADD COLUMN     "scheduledPublishAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ExerciseSubstitutionRule" (
    "id" TEXT NOT NULL,
    "sourceExerciseId" TEXT NOT NULL,
    "targetExerciseId" TEXT NOT NULL,
    "authorizationLevel" TEXT NOT NULL DEFAULT 'REQUIRES_PROFESSIONAL_APPROVAL',
    "rationale" TEXT NOT NULL,
    "preservesRegion" BOOLEAN NOT NULL DEFAULT true,
    "preservesPattern" BOOLEAN NOT NULL DEFAULT true,
    "technicalReference" TEXT,
    "validatedByUserId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExerciseSubstitutionRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubstitutionPreset" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "organizationId" TEXT,
    "name" TEXT NOT NULL,
    "sourceExerciseId" TEXT NOT NULL,
    "alternativeConfigs" JSONB NOT NULL,
    "blockedExerciseIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubstitutionPreset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExerciseSubstitutionLog" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT,
    "exerciseSessionId" TEXT,
    "studentId" TEXT NOT NULL,
    "trainerId" TEXT,
    "originalExerciseId" TEXT NOT NULL,
    "executedExerciseId" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "executedName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "authorizationType" TEXT NOT NULL DEFAULT 'TRAINER_PRESCRIBED',
    "setsCompleted" INTEGER NOT NULL DEFAULT 0,
    "repsSummary" TEXT,
    "loadUsedKg" DOUBLE PRECISION,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExerciseSubstitutionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GymFacility" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unitName" TEXT,
    "environmentType" TEXT NOT NULL DEFAULT 'CONVENTIONAL',
    "city" TEXT,
    "state" TEXT,
    "address" TEXT,
    "photoUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "organizationId" TEXT,
    "trainerId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GymFacility_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GymEquipmentItem" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "brand" TEXT,
    "modelName" TEXT,
    "category" TEXT,
    "notes" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "associatedExIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GymEquipmentItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentGymLink" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentGymLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizationPatient" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganizationPatient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MultidisciplinaryPlan" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "sharedObjective" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "targetDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MultidisciplinaryPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MultidisciplinaryTask" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "assigneeUserId" TEXT,
    "dueDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MultidisciplinaryTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClinicAppointment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "unitId" TEXT,
    "studentId" TEXT NOT NULL,
    "professionalUserId" TEXT NOT NULL,
    "appointmentType" TEXT NOT NULL DEFAULT 'CONSULTATION',
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClinicAppointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfessionalNote" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "studentId" TEXT NOT NULL,
    "authorUserId" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "visibility" TEXT NOT NULL DEFAULT 'PRIVATE',
    "title" TEXT,
    "body" TEXT NOT NULL,
    "purpose" TEXT,
    "recipientUserIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfessionalNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrossProfessionalShareGrant" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "studentId" TEXT NOT NULL,
    "grantedByUserId" TEXT NOT NULL,
    "granteeUserId" TEXT NOT NULL,
    "categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "purpose" TEXT NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrossProfessionalShareGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingProgram" (
    "id" TEXT NOT NULL,
    "authorUserId" TEXT NOT NULL,
    "organizationId" TEXT,
    "scope" TEXT NOT NULL DEFAULT 'PRIVATE',
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "goal" TEXT NOT NULL,
    "level" TEXT NOT NULL DEFAULT 'INTERMEDIATE',
    "modality" TEXT NOT NULL DEFAULT 'STRENGTH',
    "divisionType" TEXT NOT NULL DEFAULT 'ABC',
    "frequencyPerWeek" INTEGER NOT NULL DEFAULT 3,
    "estimatedMinutes" INTEGER NOT NULL DEFAULT 50,
    "plannedWeeks" INTEGER NOT NULL DEFAULT 8,
    "environmentType" TEXT NOT NULL DEFAULT 'CONVENTIONAL',
    "requiredEquipment" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "restrictionsJson" JSONB,
    "daysJson" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "validationStatus" TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
    "isFavoritedBy" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "referencesText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrainingProgram_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeriodizationPlan" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "goal" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PeriodizationPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeriodizationBlock" (
    "id" TEXT NOT NULL,
    "periodizationPlanId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "phaseType" TEXT NOT NULL DEFAULT 'DEVELOPMENT',
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "daysOfWeek" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "workoutPlanId" TEXT,
    "goal" TEXT,
    "notes" TEXT,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PeriodizationBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataImportJob" (
    "id" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileFormat" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PREVIEW',
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "validRows" INTEGER NOT NULL DEFAULT 0,
    "importedRows" INTEGER NOT NULL DEFAULT 0,
    "duplicateRows" INTEGER NOT NULL DEFAULT 0,
    "errorRows" INTEGER NOT NULL DEFAULT 0,
    "mappingJson" JSONB,
    "reportJson" JSONB,
    "createdEntityIds" JSONB,
    "committedAt" TIMESTAMP(3),
    "rolledBackAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DataImportJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataImportRow" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "rowIndex" INTEGER NOT NULL,
    "rawDataJson" JSONB NOT NULL,
    "mappedJson" JSONB,
    "status" TEXT NOT NULL DEFAULT 'VALID',
    "errorMsg" TEXT,

    CONSTRAINT "DataImportRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsultingPlan" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "modality" TEXT NOT NULL DEFAULT 'ONLINE_TRAINING',
    "amountCents" INTEGER NOT NULL,
    "billingCycle" TEXT NOT NULL DEFAULT 'MONTHLY',
    "sessionsCount" INTEGER,
    "renewalTerms" TEXT,
    "pixKey" TEXT,
    "paymentUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsultingPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsultingContract" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "professionalUserId" TEXT NOT NULL,
    "studentUserId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "amountCents" INTEGER NOT NULL,
    "dueDayOfMonth" INTEGER NOT NULL DEFAULT 5,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsultingContract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsultingInvoice" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "paidAmountCents" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'UPCOMING',
    "paymentSource" TEXT NOT NULL DEFAULT 'MANUAL',
    "paidAt" TIMESTAMP(3),
    "receiptProofUrl" TEXT,
    "proofApproved" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "reminderSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsultingInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExerciseSubstitutionRule_sourceExerciseId_authorizationLeve_idx" ON "ExerciseSubstitutionRule"("sourceExerciseId", "authorizationLevel");

-- CreateIndex
CREATE UNIQUE INDEX "ExerciseSubstitutionRule_sourceExerciseId_targetExerciseId_key" ON "ExerciseSubstitutionRule"("sourceExerciseId", "targetExerciseId");

-- CreateIndex
CREATE INDEX "SubstitutionPreset_ownerUserId_sourceExerciseId_idx" ON "SubstitutionPreset"("ownerUserId", "sourceExerciseId");

-- CreateIndex
CREATE INDEX "ExerciseSubstitutionLog_studentId_occurredAt_idx" ON "ExerciseSubstitutionLog"("studentId", "occurredAt");

-- CreateIndex
CREATE INDEX "ExerciseSubstitutionLog_trainerId_occurredAt_idx" ON "ExerciseSubstitutionLog"("trainerId", "occurredAt");

-- CreateIndex
CREATE INDEX "GymFacility_organizationId_idx" ON "GymFacility"("organizationId");

-- CreateIndex
CREATE INDEX "GymFacility_trainerId_idx" ON "GymFacility"("trainerId");

-- CreateIndex
CREATE INDEX "GymFacility_environmentType_idx" ON "GymFacility"("environmentType");

-- CreateIndex
CREATE INDEX "GymEquipmentItem_gymId_idx" ON "GymEquipmentItem"("gymId");

-- CreateIndex
CREATE UNIQUE INDEX "GymEquipmentItem_gymId_equipmentId_modelName_key" ON "GymEquipmentItem"("gymId", "equipmentId", "modelName");

-- CreateIndex
CREATE INDEX "StudentGymLink_studentId_idx" ON "StudentGymLink"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "StudentGymLink_studentId_gymId_key" ON "StudentGymLink"("studentId", "gymId");

-- CreateIndex
CREATE INDEX "OrganizationPatient_organizationId_status_idx" ON "OrganizationPatient"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationPatient_organizationId_studentId_key" ON "OrganizationPatient"("organizationId", "studentId");

-- CreateIndex
CREATE INDEX "MultidisciplinaryPlan_organizationId_studentId_idx" ON "MultidisciplinaryPlan"("organizationId", "studentId");

-- CreateIndex
CREATE INDEX "MultidisciplinaryTask_planId_status_idx" ON "MultidisciplinaryTask"("planId", "status");

-- CreateIndex
CREATE INDEX "MultidisciplinaryTask_assigneeUserId_idx" ON "MultidisciplinaryTask"("assigneeUserId");

-- CreateIndex
CREATE INDEX "ClinicAppointment_organizationId_startsAt_idx" ON "ClinicAppointment"("organizationId", "startsAt");

-- CreateIndex
CREATE INDEX "ClinicAppointment_professionalUserId_startsAt_idx" ON "ClinicAppointment"("professionalUserId", "startsAt");

-- CreateIndex
CREATE INDEX "ClinicAppointment_studentId_startsAt_idx" ON "ClinicAppointment"("studentId", "startsAt");

-- CreateIndex
CREATE INDEX "ProfessionalNote_studentId_visibility_idx" ON "ProfessionalNote"("studentId", "visibility");

-- CreateIndex
CREATE INDEX "ProfessionalNote_authorUserId_idx" ON "ProfessionalNote"("authorUserId");

-- CreateIndex
CREATE INDEX "CrossProfessionalShareGrant_studentId_granteeUserId_idx" ON "CrossProfessionalShareGrant"("studentId", "granteeUserId");

-- CreateIndex
CREATE INDEX "CrossProfessionalShareGrant_organizationId_idx" ON "CrossProfessionalShareGrant"("organizationId");

-- CreateIndex
CREATE INDEX "TrainingProgram_scope_category_idx" ON "TrainingProgram"("scope", "category");

-- CreateIndex
CREATE INDEX "TrainingProgram_authorUserId_idx" ON "TrainingProgram"("authorUserId");

-- CreateIndex
CREATE INDEX "TrainingProgram_organizationId_idx" ON "TrainingProgram"("organizationId");

-- CreateIndex
CREATE INDEX "PeriodizationPlan_studentId_startsAt_idx" ON "PeriodizationPlan"("studentId", "startsAt");

-- CreateIndex
CREATE INDEX "PeriodizationBlock_periodizationPlanId_orderIndex_idx" ON "PeriodizationBlock"("periodizationPlanId", "orderIndex");

-- CreateIndex
CREATE INDEX "DataImportJob_createdByUserId_createdAt_idx" ON "DataImportJob"("createdByUserId", "createdAt");

-- CreateIndex
CREATE INDEX "DataImportRow_jobId_status_idx" ON "DataImportRow"("jobId", "status");

-- CreateIndex
CREATE INDEX "ConsultingPlan_ownerUserId_isActive_idx" ON "ConsultingPlan"("ownerUserId", "isActive");

-- CreateIndex
CREATE INDEX "ConsultingContract_professionalUserId_status_idx" ON "ConsultingContract"("professionalUserId", "status");

-- CreateIndex
CREATE INDEX "ConsultingContract_studentUserId_idx" ON "ConsultingContract"("studentUserId");

-- CreateIndex
CREATE INDEX "ConsultingInvoice_contractId_status_idx" ON "ConsultingInvoice"("contractId", "status");

-- CreateIndex
CREATE INDEX "ConsultingInvoice_dueDate_status_idx" ON "ConsultingInvoice"("dueDate", "status");

-- CreateIndex
CREATE INDEX "Exercise_organizationId_idx" ON "Exercise"("organizationId");

-- CreateIndex
CREATE INDEX "Exercise_muscleRegion_idx" ON "Exercise"("muscleRegion");

-- CreateIndex
CREATE INDEX "Exercise_movementPattern_idx" ON "Exercise"("movementPattern");

-- CreateIndex
CREATE INDEX "Exercise_classificationStatus_idx" ON "Exercise"("classificationStatus");

-- AddForeignKey
ALTER TABLE "Exercise" ADD CONSTRAINT "Exercise_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExerciseSubstitutionRule" ADD CONSTRAINT "ExerciseSubstitutionRule_sourceExerciseId_fkey" FOREIGN KEY ("sourceExerciseId") REFERENCES "Exercise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExerciseSubstitutionRule" ADD CONSTRAINT "ExerciseSubstitutionRule_targetExerciseId_fkey" FOREIGN KEY ("targetExerciseId") REFERENCES "Exercise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubstitutionPreset" ADD CONSTRAINT "SubstitutionPreset_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExerciseSubstitutionLog" ADD CONSTRAINT "ExerciseSubstitutionLog_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExerciseSubstitutionLog" ADD CONSTRAINT "ExerciseSubstitutionLog_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymFacility" ADD CONSTRAINT "GymFacility_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymFacility" ADD CONSTRAINT "GymFacility_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "TrainerProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymFacility" ADD CONSTRAINT "GymFacility_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymEquipmentItem" ADD CONSTRAINT "GymEquipmentItem_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "GymFacility"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymEquipmentItem" ADD CONSTRAINT "GymEquipmentItem_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentGymLink" ADD CONSTRAINT "StudentGymLink_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentGymLink" ADD CONSTRAINT "StudentGymLink_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "GymFacility"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationPatient" ADD CONSTRAINT "OrganizationPatient_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationPatient" ADD CONSTRAINT "OrganizationPatient_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MultidisciplinaryPlan" ADD CONSTRAINT "MultidisciplinaryPlan_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MultidisciplinaryPlan" ADD CONSTRAINT "MultidisciplinaryPlan_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MultidisciplinaryPlan" ADD CONSTRAINT "MultidisciplinaryPlan_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MultidisciplinaryTask" ADD CONSTRAINT "MultidisciplinaryTask_planId_fkey" FOREIGN KEY ("planId") REFERENCES "MultidisciplinaryPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MultidisciplinaryTask" ADD CONSTRAINT "MultidisciplinaryTask_assigneeUserId_fkey" FOREIGN KEY ("assigneeUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicAppointment" ADD CONSTRAINT "ClinicAppointment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicAppointment" ADD CONSTRAINT "ClinicAppointment_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "OrganizationUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicAppointment" ADD CONSTRAINT "ClinicAppointment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicAppointment" ADD CONSTRAINT "ClinicAppointment_professionalUserId_fkey" FOREIGN KEY ("professionalUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfessionalNote" ADD CONSTRAINT "ProfessionalNote_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfessionalNote" ADD CONSTRAINT "ProfessionalNote_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfessionalNote" ADD CONSTRAINT "ProfessionalNote_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrossProfessionalShareGrant" ADD CONSTRAINT "CrossProfessionalShareGrant_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrossProfessionalShareGrant" ADD CONSTRAINT "CrossProfessionalShareGrant_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrossProfessionalShareGrant" ADD CONSTRAINT "CrossProfessionalShareGrant_grantedByUserId_fkey" FOREIGN KEY ("grantedByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrossProfessionalShareGrant" ADD CONSTRAINT "CrossProfessionalShareGrant_granteeUserId_fkey" FOREIGN KEY ("granteeUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingProgram" ADD CONSTRAINT "TrainingProgram_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingProgram" ADD CONSTRAINT "TrainingProgram_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodizationPlan" ADD CONSTRAINT "PeriodizationPlan_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodizationPlan" ADD CONSTRAINT "PeriodizationPlan_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodizationBlock" ADD CONSTRAINT "PeriodizationBlock_periodizationPlanId_fkey" FOREIGN KEY ("periodizationPlanId") REFERENCES "PeriodizationPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataImportJob" ADD CONSTRAINT "DataImportJob_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataImportRow" ADD CONSTRAINT "DataImportRow_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "DataImportJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultingPlan" ADD CONSTRAINT "ConsultingPlan_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultingContract" ADD CONSTRAINT "ConsultingContract_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ConsultingPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultingContract" ADD CONSTRAINT "ConsultingContract_professionalUserId_fkey" FOREIGN KEY ("professionalUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultingContract" ADD CONSTRAINT "ConsultingContract_studentUserId_fkey" FOREIGN KEY ("studentUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultingInvoice" ADD CONSTRAINT "ConsultingInvoice_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "ConsultingContract"("id") ON DELETE CASCADE ON UPDATE CASCADE;

